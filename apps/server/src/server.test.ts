import { onTestFinished, describe, expect, it, vi } from 'vitest';
import { Username } from '@chessbook/domain/settings/username';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, type Settings } from '@chessbook/domain/settings/settings';
import chesscomStats from './infrastructure/repositories/__fixtures__/chesscom-stats.json';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { openDatabase } from './infrastructure/shared/database';
import { startFakeHttpServer, type FakeResponse } from './infrastructure/testing/fake-http-server';
import { buildServer, type Server } from './server';
import { parseServerConfig, type ServerEnv } from './server-config';

const TOKEN = 'test-token';
const STUDY_PGN = '[Event "Study: Chapter 1"]\n\n1. e4 e5 2. Nf3 *\n';
const EMPTY_EXPLORER_POSITION = { white: 0, draws: 0, black: 0, moves: [], topGames: [] };
const MASTER_PGN = '[White "Carlsen, Magnus"]\n[Black "Caruana, Fabiano"]\n[Result "1-0"]\n\n1. e4 e5 1-0\n';

describe('server', () => {
  it('should seed the configured usernames', async () => {
    const { server } = await boot({ env: { CHESSCOM_USERNAME: 'hero', LICHESS_USERNAME: '  villain  ' } });

    const response = await server.app.request('/api/settings');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { ...DEFAULT_SETTINGS, chesscomUsername: 'hero', lichessUsername: 'villain' },
    });
  });

  it('should ignore an invalid configured username with a warning', async () => {
    const { server, warnings } = await boot({ env: { CHESSCOM_USERNAME: 'hero', LICHESS_USERNAME: 'my name' } });

    const response = await server.app.request('/api/settings');

    expect({ warnings, body: await response.json() }).toEqual({
      warnings: ['ignoring LICHESS_USERNAME: not a valid username'],
      body: { ...DEFAULT_SETTINGS, chesscomUsername: 'hero' },
    });
  });

  it('should keep a stored username over the configured one', async () => {
    const { server } = await boot({
      env: { LICHESS_USERNAME: 'alice' },
      stored: { ...DEFAULT_SETTINGS, lichessUsername: Username.parse('bob') },
    });

    const response = await server.app.request('/api/settings');

    expect(await response.json()).toEqual({ ...DEFAULT_SETTINGS, lichessUsername: 'bob' });
  });

  it('should skip seeding usernames after onboarding', async () => {
    const { server } = await boot({
      env: { LICHESS_USERNAME: 'alice' },
      stored: { ...DEFAULT_SETTINGS, onboarded: true },
    });

    const response = await server.app.request('/api/settings');

    expect(await response.json()).toEqual({ ...DEFAULT_SETTINGS, onboarded: true });
  });

  it('should list the default repertoires', async () => {
    const { server } = await boot();

    const response = await server.app.request('/api/repertoires');

    expect(response.status).toBe(200);
    const summaries = (await response.json()) as { name: string; side: string }[];
    expect(
      summaries.map(({ name, side }) => ({ name, side })).toSorted((a, b) => a.side.localeCompare(b.side)),
    ).toEqual([
      { name: 'Black openings', side: 'black' },
      { name: 'White openings', side: 'white' },
    ]);
  });

  it('should fetch model games from the configured explorer', async () => {
    const { server, explorer } = await boot();

    const response = await server.app.request('/api/positions/model-games/abcd1234');

    expect(response.status).toBe(200);
    expect(explorer.requests.map(({ url, headers }) => ({ url, authorization: headers.authorization }))).toContainEqual(
      { url: '/masters/pgn/abcd1234', authorization: `Bearer ${TOKEN}` },
    );
  });

  it('should ask the configured Lichess for cloud evaluations', async () => {
    const { server, lichess } = await boot();

    const response = await server.app.request('/api/positions/evaluation');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { pending: true },
    });
    await vi.waitFor(() => expect(lichess.requests.map(({ url }) => url.split('?')[0])).toContain('/api/cloud-eval'));
  });

  it('should open the practice overview', async () => {
    const { server } = await boot();

    const response = await server.app.request('/api/practice/overview');

    expect(response.status).toBe(200);
  });

  it('should import a study from the configured Lichess', async () => {
    const { server, lichess } = await boot();
    const [repertoire] = (await (await server.app.request('/api/repertoires')).json()) as { id: string }[];

    const response = await server.app.request(`/api/repertoires/${repertoire?.id}/import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ studyUrl: 'https://lichess.org/study/abcd1234' }),
    });

    expect(response.status).toBe(200);
    // listing the repertoires also queues background cloud evaluations of the positions they reach
    const studyRequests = lichess.requests.filter(({ url }) => url.startsWith('/api/study/'));
    expect(studyRequests.map(({ url, headers }) => ({ url, authorization: headers.authorization }))).toEqual([
      { url: '/api/study/abcd1234.pgn', authorization: `Bearer ${TOKEN}` },
    ]);
  });

  it('should detect ratings from the configured Chess.com', async () => {
    const { server, chesscom } = await boot({ env: { CHESSCOM_USERNAME: 'hero' } });

    const response = await server.app.request('/api/games/ratings?source=chesscom');

    expect(response.status).toBe(200);
    expect(chesscom.requests.map(({ url }) => url)).toEqual(['/pub/player/hero/stats']);
  });

  it('should serve the built web app', async () => {
    const webDist = await temporaryDirectory();
    await writeFile(join(webDist, 'index.html'), '<!doctype html><title>chessbook</title>');
    const { server } = await boot({ env: { WEB_DIST_DIR: webDist } });

    const page = await server.app.request('/repertoires/abc');
    const missingApi = await server.app.request('/api/missing');

    expect({ status: page.status, body: await page.text() }).toEqual({
      status: 200,
      body: '<!doctype html><title>chessbook</title>',
    });
    expect({ status: missingApi.status, body: await missingApi.json() }).toEqual({
      status: 404,
      body: { error: 'Not found' },
    });
  });

  it('should serve only the API if the web app is not built', async () => {
    const { server } = await boot({ env: { WEB_DIST_DIR: join(await temporaryDirectory(), 'dist') } });

    const response = await server.app.request('/repertoires/abc');

    expect(response.status).toBe(404);
  });
});

/**
 * Composes the server over a temp database (holding the `stored` settings, if any) with every external service pointed
 * at its own local fake.
 */
async function boot({ env = {}, stored }: { env?: ServerEnv; stored?: Settings } = {}) {
  const explorer = await fakeService((url) =>
    url.startsWith('/masters/pgn/') ? { body: MASTER_PGN } : { body: EMPTY_EXPLORER_POSITION },
  );
  const lichess = await fakeService((url) =>
    url.startsWith('/api/study/') ? { body: STUDY_PGN } : { status: 404, body: { error: 'not found' } },
  );
  const chesscom = await fakeService((url) =>
    url.endsWith('/stats') ? { body: chesscomStats } : { status: 404, body: { error: 'not found' } },
  );
  const directory = await temporaryDirectory();
  const databasePath = join(directory, 'chessbook.sqlite');
  if (stored) await storeSettings(databasePath, stored);
  const config = parseServerConfig({
    DATABASE_PATH: databasePath,
    WEB_DIST_DIR: join(directory, 'no-web'),
    LICHESS_TOKEN: TOKEN,
    LICHESS_EXPLORER_URL: explorer.baseUrl,
    LICHESS_API_URL: lichess.baseUrl,
    CHESSCOM_API_URL: chesscom.baseUrl,
    ...env,
  });
  const warnings: string[] = [];
  const server: Server = await buildServer(config, { warn: (message) => warnings.push(message) });
  onTestFinished(() => server.close());
  return { server, warnings, explorer, lichess, chesscom };
}

async function storeSettings(databasePath: string, settings: Settings): Promise<void> {
  const db = await openDatabase(databasePath);
  await createSqliteSettingsRepository(db).save(settings);
  await db.destroy();
}

async function fakeService(respond: (url: string) => FakeResponse) {
  const fake = await startFakeHttpServer(respond);
  onTestFinished(() => fake.close());
  return fake;
}

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'chessbook-server-'));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  return directory;
}
