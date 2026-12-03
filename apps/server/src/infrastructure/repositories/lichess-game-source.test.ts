import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createLichessGameSource } from './lichess-game-source';

interface Recorded {
  readonly url: string;
  readonly headers: IncomingHttpHeaders;
}

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

describe('lichess game source', () => {
  it('should parse finished standard games from the ndjson export', async () => {
    const body = [standardGame, variantGame, fromPositionGame, drawGame].map((game) => JSON.stringify(game)).join('\n');
    const { baseUrl, requests } = await fakeLichess(() => ({ status: 200, body: `${body}\n` }));
    const source = createLichessGameSource({ baseUrl, token: 'secret' });

    const games = await source.recentGames('Me', { max: 100 });

    expect(games).toEqual([
      {
        id: 'lichess:abcd1234',
        source: 'lichess',
        url: 'https://lichess.org/abcd1234',
        playedAt: '2026-11-29T10:05:00.000Z',
        white: 'Me',
        black: 'Rival',
        whiteRating: 1500,
        blackRating: 1480,
        result: '0-1',
        timeClass: 'blitz',
        pgn: standardGame.pgn,
      },
      {
        id: 'lichess:draw0001',
        source: 'lichess',
        url: 'https://lichess.org/draw0001',
        playedAt: '2026-11-28T10:00:00.000Z',
        white: 'Rival',
        black: 'Me',
        whiteRating: undefined,
        blackRating: 1500,
        result: '1/2-1/2',
        timeClass: 'rapid',
        pgn: drawGame.pgn,
      },
    ]);
    expect(
      requests.map(({ url, headers }) => ({ url, accept: headers.accept, authorization: headers.authorization })),
    ).toEqual([
      {
        url: '/api/games/user/Me?max=100&pgnInJson=true&opening=false&clocks=false&evals=false',
        accept: 'application/x-ndjson',
        authorization: 'Bearer secret',
      },
    ]);
  });

  it('should request games created up to 30 days before the given date, oldest first', async () => {
    const { baseUrl, requests } = await fakeLichess(() => ({ status: 200, body: JSON.stringify(standardGame) }));
    const source = createLichessGameSource({ baseUrl });

    const games = await source.recentGames('Me', { since: new Date('2026-11-29T10:05:00.000Z'), max: 5 });

    expect(games).toEqual([]);
    expect(requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      [
        '/api/games/user/Me?max=5&pgnInJson=true&opening=false&clocks=false&evals=false&since=1793354700000&sort=dateAsc',
        undefined,
      ],
    ]);
  });

  it('should keep a game created before the given date but finished after it', async () => {
    const correspondence = lichessGame('corr0001', '2026-11-10T10:00:00.000Z', '2026-11-25T10:00:00.000Z');
    const stored = lichessGame('stored01', '2026-11-20T09:00:00.000Z', '2026-11-20T10:00:00.000Z');
    const { baseUrl } = await fakeLichess(lichessExport([correspondence, stored]));
    const source = createLichessGameSource({ baseUrl });

    const games = await source.recentGames('Me', {
      since: new Date('2026-11-20T10:00:00.000Z'),
      max: 5,
      isStored: async (id) => id === 'lichess:stored01',
    });

    expect(games.map((game) => [game.id, game.playedAt])).toEqual([['lichess:corr0001', '2026-11-25T10:00:00.000Z']]);
  });

  it('should page past stored games so they do not fill the cap', async () => {
    const stored = ['s1', 's2', 's3'].map((id, index) =>
      lichessGame(id, `2026-11-1${index}T10:00:00.000Z`, `2026-11-1${index}T10:10:00.000Z`),
    );
    const fresh = ['n1', 'n2', 'n3'].map((id, index) =>
      lichessGame(id, `2026-11-2${index}T10:00:00.000Z`, `2026-11-2${index}T10:10:00.000Z`),
    );
    const { baseUrl, requests } = await fakeLichess(lichessExport([...stored, ...fresh]));
    const source = createLichessGameSource({ baseUrl });

    const games = await source.recentGames('Me', {
      since: new Date('2026-11-12T10:10:00.000Z'),
      max: 2,
      isStored: async (id) => stored.some((game) => `lichess:${game.id}` === id),
    });

    expect(games.map((game) => game.id)).toEqual(['lichess:n1', 'lichess:n2']);
    expect(requests.map((request) => new URL(request.url, 'http://x').searchParams.get('since'))).toEqual([
      String(Date.parse('2026-10-13T10:10:00.000Z')),
      String(Date.parse('2026-11-11T10:00:00.000Z')),
      String(Date.parse('2026-11-12T10:00:00.000Z')),
      String(Date.parse('2026-11-20T10:00:00.000Z')),
    ]);
  });

  it('should skip a game in a shape it does not read', async () => {
    const body = [JSON.stringify({ id: 'odd00001', variant: 'standard' }), JSON.stringify(drawGame)].join('\n');
    const { baseUrl } = await fakeLichess(() => ({ status: 200, body }));
    const source = createLichessGameSource({ baseUrl });

    const games = await source.recentGames('Me', { max: 100 });

    expect(games.map((game) => game.id)).toEqual(['lichess:draw0001']);
  });

  it('should skip aborted and never started games', async () => {
    const aborted = { ...drawGame, id: 'abort001', status: 'aborted', pgn: '1. e4 *\n' };
    const noStart = { ...drawGame, id: 'nostart1', status: 'noStart', pgn: '*\n' };
    const body = [aborted, noStart].map((game) => JSON.stringify(game)).join('\n');
    const { baseUrl } = await fakeLichess(() => ({ status: 200, body }));
    const source = createLichessGameSource({ baseUrl });

    expect(await source.recentGames('Me', { max: 100 })).toEqual([]);
  });

  it('should fail to fetch games of an unknown player', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 404, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    await expect(source.recentGames('ghost', { max: 5 })).rejects.toThrow('Lichess player ghost not found');
  });

  it('should fail to fetch games when lichess errors', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 429, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    await expect(source.recentGames('me', { max: 5 })).rejects.toThrow('Lichess responded 429');
  });

  it('should read ratings from the user profile', async () => {
    const profile = { perfs: { blitz: { rating: 1550 }, rapid: { rating: 1620 }, puzzle: { rating: 2000 } } };
    const { baseUrl, requests } = await fakeLichess(() => ({ status: 200, body: JSON.stringify(profile) }));
    const source = createLichessGameSource({ baseUrl });

    expect(await source.ratings('me')).toEqual({ bullet: undefined, blitz: 1550, rapid: 1620, classical: undefined });
    expect(requests.map((request) => request.url)).toEqual(['/api/user/me']);
  });

  it('should return no ratings for an unknown player', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 404, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    expect(await source.ratings('ghost')).toEqual(undefined);
  });

  it('should fail to read ratings when lichess errors', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 500, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    await expect(source.ratings('me')).rejects.toThrow('Lichess responded 500');
  });

  it('should name players without an account anonymous', async () => {
    const anonymous = {
      ...standardGame,
      players: { white: { user: { name: 'Me' }, rating: 1500 }, black: { rating: 1480 } },
    };
    const { baseUrl } = await fakeLichess(() => ({ status: 200, body: JSON.stringify(anonymous) }));
    const source = createLichessGameSource({ baseUrl });

    const games = await source.recentGames('Me', { max: 100 });

    expect(games.map(({ white, black }) => ({ white, black }))).toEqual([{ white: 'Me', black: 'Anonymous' }]);
  });
});

const standardGame = {
  id: 'abcd1234',
  variant: 'standard',
  speed: 'blitz',
  status: 'resign',
  createdAt: Date.parse('2026-11-29T10:00:00.000Z'),
  lastMoveAt: Date.parse('2026-11-29T10:05:00.000Z'),
  winner: 'black',
  players: { white: { user: { name: 'Me' }, rating: 1500 }, black: { user: { name: 'Rival' }, rating: 1480 } },
  pgn: '[Event "Rated blitz game"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 0-1\n',
};

const variantGame = { ...standardGame, id: 'zh000001', variant: 'crazyhouse' };

const fromPositionGame = {
  ...standardGame,
  id: 'fp000001',
  variant: 'fromPosition',
  initialFen: '8/8/8/8/8/8/8/K6k w - - 0 1',
};

const drawGame = {
  id: 'draw0001',
  variant: 'standard',
  speed: 'rapid',
  status: 'draw',
  createdAt: Date.parse('2026-11-28T10:00:00.000Z'),
  players: { white: { user: { name: 'Rival' } }, black: { user: { name: 'Me' }, rating: 1500 } },
  pgn: '1. d4 d5 1/2-1/2\n',
};

function lichessGame(id: string, createdAt: string, lastMoveAt: string): typeof standardGame {
  return { ...standardGame, id, createdAt: Date.parse(createdAt), lastMoveAt: Date.parse(lastMoveAt) };
}

/** Answers like the Lichess export: games created at or after `since`, oldest first, at most `max`. */
function lichessExport(games: readonly (typeof standardGame)[]): (url: string) => { status: number; body: string } {
  return (url) => {
    const params = new URL(url, 'http://lichess.test').searchParams;
    const since = Number(params.get('since') ?? 0);
    const page = games
      .filter((game) => game.createdAt >= since)
      .toSorted((a, b) => a.createdAt - b.createdAt)
      .slice(0, Number(params.get('max')));
    return { status: 200, body: page.map((game) => JSON.stringify(game)).join('\n') };
  };
}

async function fakeLichess(
  respond: (url: string) => { status: number; body: string },
): Promise<{ baseUrl: string; requests: Recorded[] }> {
  const requests: Recorded[] = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url ?? '', headers: request.headers });
    const { status, body } = respond(request.url ?? '');
    response.writeHead(status, { 'content-type': 'application/x-ndjson' });
    response.end(body);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests };
}
