import { vi } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { epdAfterLine, playSan, playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import type { Settings } from '@chessbook/domain/settings/settings';
import type { SettingsPatch } from '@chessbook/domain/settings/settings-patch';
import { recordedEvaluator, recordedExplorerClient } from '@chessbook/server/testing/recorded-explorer';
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

export interface InProcessApiOptions extends TestAppOptions {
  /** explorer and evaluator answer from the recorded Lichess fixtures (unless `explorer`/`evaluator` are given) */
  readonly recorded?: boolean;
  /**
   * strict mode: the only endpoints the test may call, as `'METHOD /path'` (`:param` segments match anything). Any
   * other request is answered with a 501 and fails the test after it ends. Routes given to `failRoute`,
   * `overrideRoute` or `delayRoute` count as declared.
   */
  readonly endpoints?: readonly string[];
}

export interface InProcessApi {
  /** the real server app and its fakes (explorer, evaluator, openingBook, studies, gameSources, clock, db) */
  readonly server: TestApp;
  /** every request the screen sent, in order (seed calls are not recorded) */
  readonly requests: RecordedRequest[];
  /** requests with this method whose path matches `pattern` (`:param` segments match anything) */
  requestsTo(method: string, pattern: string): RecordedRequest[];
  /**
   * answer `method pattern` with `status` and `body` (default `{ error: 'Server error' }`) from now on, or only the
   * next `times` requests (then the real server answers again)
   */
  failRoute(method: string, pattern: string, status: number, body?: unknown, options?: { times?: number }): void;
  /** answer `method pattern` with `handler` from now on: for responses the real server can't produce */
  overrideRoute(method: string, pattern: string, handler: RouteHandler): void;
  /** hold `method pattern` responses until the returned `release()`, then let the real server answer them */
  delayRoute(method: string, pattern: string): () => void;
  /** the real server's answer to `request`: for `overrideRoute` handlers that tweak it */
  forward(request: RecordedRequest): Promise<Response>;
  /** seed helpers: go through the real API, throw on non-2xx */
  readonly seed: {
    repertoire(side: Side, name?: string): Promise<CreatedRepertoire>;
    /** `moves` as SAN or UCI, space or comma separated, move numbers allowed: `'1.e4 e5 2.Nf3'`, `'e2e4,e7e5'` */
    line(repertoireId: string, moves: string): Promise<void>;
    settings(patch: SettingsPatch): Promise<Settings>;
    /** stores an engine evaluation (White's view) of the position after `moves` (same notation as `line`) */
    evaluation(moves: string, score: { cp: number } | { mate: number }, bestUci?: string): Promise<void>;
    /** `POST /api/games/sync`: pulls the games of the `gameSources` fakes */
    syncGames(): Promise<void>;
  };
  /** read-back helpers for assertions: go through the real API, not recorded */
  readonly read: {
    settings(): Promise<Settings>;
    repertoires(): Promise<RepertoireSummary[]>;
    /** the repertoire's PGN export */
    exportPgn(repertoireId: string): Promise<string>;
  };
}

let inFlight = 0;
let undeclared: string[] = [];

/** requests the screen sent to the current `inProcessApi()` that have not been answered yet */
export function requestsInFlight(): number {
  return inFlight;
}

/** Throws if the last `inProcessApi({ endpoints })` saw a request to an undeclared endpoint; run after each test. */
export function assertOnlyDeclaredRequests(): void {
  const seen = undeclared;
  undeclared = [];
  if (seen.length > 0) throw new Error(`requests to undeclared endpoints: ${[...new Set(seen)].join(', ')}`);
}

/**
 * Stubs global `fetch` so the web app talks to the real server app (`createTestApp`: real SQLite, fake external
 * services) in-process. Unstubbed after each test by `test-support/setup.ts`. Call before rendering.
 *
 * @example
 * const api = await inProcessApi();
 * const white = await api.seed.repertoire('white', 'My white');
 * await api.seed.line(white.id, '1.e4 e5 2.Nf3');
 * api.failRoute('GET', '/api/repertoires/:id/tree', 500, undefined, { times: 1 });
 * const release = api.delayRoute('GET', '/api/positions/report'); // loading state, then `release()`
 * renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });
 * expect(api.requestsTo('POST', '/api/repertoires/:id/moves').map((r) => r.body)).toEqual([...]);
 * expect((await api.read.settings()).sound).toBe(false);
 *
 * `inProcessApi({ recorded: true })` serves explorer data and evaluations recorded from Lichess.
 */
export async function inProcessApi(options: InProcessApiOptions = {}): Promise<InProcessApi> {
  const { recorded: useRecorded, endpoints, ...appOptions } = options;
  const declared = endpoints?.map(parseEndpoint);
  const server = await createTestApp(
    useRecorded ? { explorer: recordedExplorerClient(), evaluator: recordedEvaluator(), ...appOptions } : appOptions,
  );
  const requests: RecordedRequest[] = [];
  const overrides: { method: string; pattern: string; handler: RouteHandler; remaining?: number }[] = [];
  const call = (method: string, path: string, body?: unknown) => callServer(server, method, path, body);
  const read = async (path: string) => (await server.app.request(path)).json();
  const forward = async (request: RecordedRequest) =>
    server.app.request(`${request.path}${request.query ? `?${request.query}` : ''}`, {
      method: request.method,
      headers: { 'content-type': 'application/json' },
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
    });
  const override = (method: string, pattern: string, handler: RouteHandler, remaining?: number) => {
    overrides.push({ method: method.toUpperCase(), pattern, handler, remaining });
  };

  inFlight = 0;
  undeclared = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    inFlight++;
    try {
      const request = toRequest(input, init);
      const recorded = await record(request);
      requests.push(recorded);
      const entry = overrides.findLast(
        (candidate) =>
          candidate.method === recorded.method &&
          matches(candidate.pattern, recorded.path) &&
          (candidate.remaining === undefined || candidate.remaining > 0),
      );
      if (!entry && declared && !declared.some((endpoint) => isEndpoint(endpoint, recorded))) {
        undeclared.push(`${recorded.method} ${recorded.path}`);
        return Response.json({ error: `undeclared endpoint ${recorded.method} ${recorded.path}` }, { status: 501 });
      }
      if (!entry) return await server.app.request(request);
      if (entry.remaining !== undefined) entry.remaining--;
      return await entry.handler(recorded);
    } finally {
      inFlight--;
    }
  });

  return {
    server,
    requests,
    requestsTo: (method, pattern) =>
      requests.filter((request) => request.method === method.toUpperCase() && matches(pattern, request.path)),
    failRoute: (method, pattern, status, body = { error: 'Server error' }, { times } = {}) =>
      override(method, pattern, () => Response.json(body, { status }), times),
    overrideRoute: (method, pattern, handler) => override(method, pattern, handler),
    delayRoute: (method, pattern) => {
      let release: () => void = () => undefined;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      override(method, pattern, async (request) => {
        await released;
        return forward(request);
      });
      return release;
    },
    forward,
    seed: {
      repertoire: async (side, name = side === 'white' ? 'White repertoire' : 'Black repertoire') =>
        (await call('POST', '/api/repertoires', { name, side })) as CreatedRepertoire,
      line: async (repertoireId, moves) => {
        await call('POST', `/api/repertoires/${repertoireId}/moves`, { line: parseMoves(moves) });
      },
      settings: async (patch) => (await call('PATCH', '/api/settings', patch)) as Settings,
      evaluation: async (moves, score, bestUci) => {
        const epd = epdAfterLine(parseMoves(moves));
        await call('POST', '/api/positions/evaluation', { epd, ...score, depth: 245, bestUci });
      },
      syncGames: async () => {
        await call('POST', '/api/games/sync');
      },
    },
    read: {
      settings: async () => (await read('/api/settings')) as Settings,
      repertoires: async () => (await read('/api/repertoires')) as RepertoireSummary[],
      exportPgn: async (repertoireId) => (await server.app.request(`/api/repertoires/${repertoireId}/export`)).text(),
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

function parseEndpoint(endpoint: string): { method: string; pattern: string } {
  const [method, pattern, ...rest] = endpoint.trim().split(/\s+/);
  if (!method || !pattern || rest.length > 0) throw new Error(`endpoint must be 'METHOD /path', got '${endpoint}'`);
  return { method: method.toUpperCase(), pattern };
}

function isEndpoint(endpoint: { method: string; pattern: string }, request: RecordedRequest): boolean {
  return endpoint.method === request.method && matches(endpoint.pattern, request.path);
}

function matches(pattern: string, path: string): boolean {
  const expected = pattern.split('/');
  const actual = path.split('/');
  return (
    expected.length === actual.length &&
    expected.every((segment, index) => segment.startsWith(':') || segment === actual[index])
  );
}
