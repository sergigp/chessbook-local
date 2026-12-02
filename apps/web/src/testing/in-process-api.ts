import { vi } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { epdAfterLine, playSan, playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Settings, SettingsPatch } from '@chessbook/domain/settings/settings';
import { createTestApp, type TestApp, type TestAppOptions } from '@chessbook/server/testing/test-app';

export interface RecordedRequest {
  readonly method: string;
  /** e.g. `/api/repertoires/id-1/moves` */
  readonly path: string;
  /** query string without `?`, '' when none */
  readonly query: string;
  /** parsed JSON body, undefined when none */
  readonly body: unknown;
}

/** Answers one matched request instead of the server. */
export type RouteHandler = (request: RecordedRequest) => Response | Promise<Response>;

export interface CreatedRepertoire {
  readonly id: string;
  readonly name: string;
  readonly side: Side;
}

export interface InProcessApi {
  /** the real server app and its fakes (explorer, evaluator, openingBook, studies, gameSources, clock, db) */
  readonly server: TestApp;
  /** every request the screen sent, in order (seed calls are not recorded) */
  readonly requests: RecordedRequest[];
  /** requests with this method whose path matches `pattern` (`:param` segments match anything) */
  requestsTo(method: string, pattern: string): RecordedRequest[];
  /** answer `method pattern` with `status` and `body` (default `{ error: 'Server error' }`) from now on */
  failRoute(method: string, pattern: string, status: number, body?: unknown): void;
  /** answer `method pattern` with `handler` from now on: for responses the real server can't produce */
  overrideRoute(method: string, pattern: string, handler: RouteHandler): void;
  /** seed helpers: go through the real API, throw on non-2xx */
  readonly seed: {
    repertoire(side: Side, name?: string): Promise<CreatedRepertoire>;
    /** `moves` as SAN or UCI, space or comma separated, move numbers allowed: `'1.e4 e5 2.Nf3'`, `'e2e4,e7e5'` */
    line(repertoireId: string, moves: string): Promise<void>;
    settings(patch: SettingsPatch): Promise<Settings>;
  };
}

/**
 * Stubs global `fetch` so the web app talks to the real server app (`createTestApp`: real SQLite, fake external
 * services) in-process. Unstubbed after each test by `test-setup.ts`. Call before rendering.
 *
 * @example
 * const api = await inProcessApi();
 * const white = await api.seed.repertoire('white', 'My white');
 * await api.seed.line(white.id, '1.e4 e5 2.Nf3');
 * api.failRoute('GET', '/api/repertoires/:id/tree', 500);
 * renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: '/repertoires/:id/browse' });
 * expect(api.requestsTo('POST', '/api/repertoires/:id/moves').map((r) => r.body)).toEqual([...]);
 */
export async function inProcessApi(options: TestAppOptions = {}): Promise<InProcessApi> {
  const server = await createTestApp(options);
  const requests: RecordedRequest[] = [];
  const overrides: { method: string; pattern: string; handler: RouteHandler }[] = [];
  const call = (method: string, path: string, body?: unknown) => callServer(server, method, path, body);

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = toRequest(input, init);
    const recorded = await record(request);
    requests.push(recorded);
    const override = overrides.findLast(
      (entry) => entry.method === recorded.method && matches(entry.pattern, recorded.path),
    );
    return override ? override.handler(recorded) : server.app.request(request);
  });

  return {
    server,
    requests,
    requestsTo: (method, pattern) =>
      requests.filter((request) => request.method === method.toUpperCase() && matches(pattern, request.path)),
    failRoute: (method, pattern, status, body = { error: 'Server error' }) => {
      overrides.push({ method: method.toUpperCase(), pattern, handler: () => Response.json(body, { status }) });
    },
    overrideRoute: (method, pattern, handler) => {
      overrides.push({ method: method.toUpperCase(), pattern, handler });
    },
    seed: {
      repertoire: async (side, name = side === 'white' ? 'White repertoire' : 'Black repertoire') =>
        (await call('POST', '/api/repertoires', { name, side })) as CreatedRepertoire,
      line: async (repertoireId, moves) => {
        await call('POST', `/api/repertoires/${repertoireId}/moves`, { line: parseMoves(moves) });
      },
      settings: async (patch) => (await call('PATCH', '/api/settings', patch)) as Settings,
    },
  };
}

/** UCI line of `moves` (SAN or UCI tokens, move numbers ignored) played from the start position. */
export function parseMoves(moves: string): Line {
  const tokens = moves
    .split(/[\s,]+/)
    .map((token) => token.replace(/^\d+\.+/, ''))
    .filter((token) => token !== '');
  const start = epdAfterLine([]);
  if (!start) throw new Error('invalid start position');
  return tokens.reduce<{ epd: Epd; line: Line }>(
    ({ epd, line }, token) => {
      const played = UCI.test(token) ? playUci(epd, token) : playSan(epd, token);
      if (!played) throw new Error(`illegal move ${token} after ${line.join(',') || 'start'}`);
      return { epd: played.epdAfter, line: [...line, played.uci] };
    },
    { epd: start, line: [] },
  ).line;
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

async function callServer(server: TestApp, method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await server.app.request(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json: unknown = await response.json();
  if (!response.ok) throw new Error(`seed ${method} ${path} failed (${response.status}): ${JSON.stringify(json)}`);
  return json;
}

/** jsdom's AbortSignal is not the one Node's Request accepts, so the signal is dropped. */
function toRequest(input: RequestInfo | URL, init?: RequestInit): Request {
  if (input instanceof Request) return input;
  const { signal: _signal, ...rest } = init ?? {};
  return new Request(new URL(String(input), 'http://localhost'), rest);
}

async function record(request: Request): Promise<RecordedRequest> {
  const url = new URL(request.url);
  const text = await request.clone().text();
  return {
    method: request.method,
    path: url.pathname,
    query: url.search.replace(/^\?/, ''),
    body: text === '' ? undefined : parseJson(text),
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function matches(pattern: string, path: string): boolean {
  const expected = pattern.split('/');
  const actual = path.split('/');
  return (
    expected.length === actual.length &&
    expected.every((segment, index) => segment.startsWith(':') || segment === actual[index])
  );
}
