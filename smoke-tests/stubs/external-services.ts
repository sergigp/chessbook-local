import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

/**
 * One local HTTP server standing in for every external service the chessbook server calls, each under its own
 * prefix (the server's base URL env vars point at them, see `serviceEnv`):
 *
 * - `/explorer`: Lichess opening explorer (`/lichess`, `/masters`, `/masters/pgn/:id`)
 * - `/lichess`: lichess.org (`/api/cloud-eval`, `/api/study/:id[/:chapter].pgn`, `/api/games/user/:name`,
 *   `/api/user/:name`)
 * - `/chesscom`: Chess.com public API (`/pub/player/:name/games/archives`, `.../games/:yyyy/:mm`, `.../stats`)
 *
 * Positions come from the server's recorded explorer fixtures (real Lichess answers); a position nobody recorded
 * answers like Lichess does for an unknown position (no games, no cloud eval). Players, games and studies come from
 * `fixtures/`. Any other route answers 500 and is recorded in `unexpected`, so a test that makes the server reach
 * somewhere unplanned fails instead of silently going to the internet.
 */
export interface ExternalServices {
  readonly url: string;
  /** Every request, as `METHOD /path?query`, in order. */
  readonly requests: readonly string[];
  /** Requests no route answered. */
  readonly unexpected: readonly string[];
  /** Answer `method path` (exact pathname, prefix included) with `handler` instead, until `resetOverrides`. */
  override(method: string, pathname: string, handler: Handler): void;
  resetOverrides(): void;
  /** The env vars that point the chessbook server at this stub. */
  serviceEnv(): Record<string, string>;
  close(): Promise<void>;
}

export interface StubResponse {
  readonly status: number;
  readonly body: string;
  readonly contentType?: string;
}

export type Handler = (url: URL) => StubResponse;

const FIXTURES = join(import.meta.dirname, 'fixtures');
const SERVER_FIXTURES = join(
  import.meta.dirname,
  '../../apps/server/src/infrastructure/repositories/__fixtures__/explorer',
);

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const fixture = (name: string): string => readFileSync(join(FIXTURES, name), 'utf8');
const fixtureOrUndefined = (name: string): string | undefined => {
  try {
    return fixture(name);
  } catch {
    return undefined;
  }
};

/**
 * One player, "hero", exists on Lichess and Chess.com. Any username starting with "hero" (e.g. `hero-x1y2`) is that
 * player under another name, its fixtures with "hero" renamed, so every test can sync games of its own.
 */
const isHero = (username: string): boolean => /^hero(?:[-_]\w+)?$/i.test(username);
const playerFixture = (username: string, name: string): string | undefined => {
  if (!isHero(username)) return undefined;
  return fixtureOrUndefined(name)?.replace(/\bhero\b/g, username);
};

const json = (value: unknown, status = 200): StubResponse => ({
  status,
  body: JSON.stringify(value),
  contentType: 'application/json',
});
const text = (body: string, contentType: string, status = 200): StubResponse => ({ status, body, contentType });
const notFound = (message = 'Not found'): StubResponse => json({ error: message }, 404);

/** A FEN's first four fields: the key the recorded fixtures use. */
const epdOf = (fen: string | null): string => (fen ?? '').split(' ').slice(0, 4).join(' ');

const EMPTY_POSITION = { white: 0, draws: 0, black: 0, moves: [], topGames: [], opening: null };

interface Route {
  readonly pattern: RegExp;
  readonly handle: (url: URL, match: RegExpExecArray, base: string) => StubResponse;
}

function routes(): Route[] {
  const lichess = readJson<{ positions: Record<string, unknown> }>(join(SERVER_FIXTURES, 'lichess.json')).positions;
  const masters = readJson<Record<string, unknown>>(join(SERVER_FIXTURES, 'masters.json'));
  const cloudEvals = readJson<Record<string, unknown>>(join(SERVER_FIXTURES, 'cloud-eval.json'));
  const masterPgns = readJson<Record<string, string>>(join(SERVER_FIXTURES, 'masters-pgn.json'));
  return [
    {
      pattern: /^\/explorer\/lichess$/,
      handle: (url) => json(lichess[epdOf(url.searchParams.get('fen'))] ?? EMPTY_POSITION),
    },
    {
      pattern: /^\/explorer\/masters$/,
      handle: (url) => json(masters[epdOf(url.searchParams.get('fen'))] ?? EMPTY_POSITION),
    },
    {
      pattern: /^\/explorer\/masters\/pgn\/(\w+)$/,
      handle: (_url, match) => {
        const pgn = masterPgns[match[1]!];
        return pgn ? text(pgn, 'application/x-chess-pgn') : notFound();
      },
    },
    {
      pattern: /^\/lichess\/api\/cloud-eval$/,
      handle: (url) =>
        cloudEvals[epdOf(url.searchParams.get('fen'))] !== undefined
          ? json(cloudEvals[epdOf(url.searchParams.get('fen'))])
          : notFound('No cloud evaluation available for that position'),
    },
    {
      pattern: /^\/lichess\/api\/study\/(\w+)(?:\/\w+)?\.pgn$/,
      handle: (_url, match) => {
        const pgn = fixtureOrUndefined(`study-${match[1]}.pgn`);
        return pgn ? text(pgn, 'application/x-chess-pgn') : notFound();
      },
    },
    {
      pattern: /^\/lichess\/api\/games\/user\/([\w-]+)$/,
      handle: (url, match) => {
        const games = playerFixture(match[1]!, 'lichess-games.ndjson');
        if (games === undefined) return notFound();
        const since = Number(url.searchParams.get('since') ?? 0);
        const max = Number(url.searchParams.get('max') ?? Infinity);
        const lines = games
          .split('\n')
          .filter((line) => line.trim() !== '')
          .filter((line) => (JSON.parse(line) as { createdAt: number }).createdAt >= since);
        if (url.searchParams.get('sort') === 'dateAsc') lines.reverse();
        return text(lines.slice(0, max).join('\n') + '\n', 'application/x-ndjson');
      },
    },
    {
      pattern: /^\/lichess\/api\/user\/([\w-]+)$/,
      handle: (_url, match) => {
        const user = playerFixture(match[1]!, 'lichess-user.json');
        return user ? text(user, 'application/json') : notFound();
      },
    },
    {
      pattern: /^\/chesscom\/pub\/player\/([\w-]+)\/games\/archives$/,
      handle: (_url, match, base) =>
        isHero(match[1]!)
          ? json({ archives: [`${base}/chesscom/pub/player/${match[1]}/games/2026/11`] })
          : notFound(`User "${match[1]}" not found.`),
    },
    {
      pattern: /^\/chesscom\/pub\/player\/([\w-]+)\/games\/(\d{4})\/(\d{2})$/,
      handle: (_url, match) => {
        const archive = playerFixture(match[1]!, `chesscom-archive-${match[2]}-${match[3]}.json`);
        return archive ? text(archive, 'application/json') : json({ games: [] });
      },
    },
    {
      pattern: /^\/chesscom\/pub\/player\/([\w-]+)\/stats$/,
      handle: (_url, match) => {
        const stats = playerFixture(match[1]!, 'chesscom-stats.json');
        return stats ? text(stats, 'application/json') : notFound();
      },
    },
  ];
}

export async function startExternalServices(
  options: { port?: number; log?: (line: string) => void } = {},
): Promise<ExternalServices> {
  const log = options.log ?? ((line: string) => console.error(line));
  const table = routes();
  const overrides = new Map<string, Handler>();
  const requests: string[] = [];
  const unexpected: string[] = [];
  let base = '';

  const answer = (request: IncomingMessage, response: ServerResponse) => {
    const url = new URL(request.url ?? '/', base);
    const label = `${request.method} ${url.pathname}${url.search}`;
    requests.push(label);
    const send = ({ status, body, contentType }: StubResponse) => {
      response.writeHead(status, { 'content-type': contentType ?? 'text/plain' });
      response.end(body);
    };
    try {
      const override = overrides.get(`${request.method} ${url.pathname}`);
      if (override) return send(override(url));
      if (request.method === 'GET') {
        for (const route of table) {
          const match = route.pattern.exec(url.pathname);
          if (match) return send(route.handle(url, match, base));
        }
      }
      unexpected.push(label);
      log(`[external stub] unexpected request ${label}`);
      send(text(`external stub: no route for ${label}`, 'text/plain', 500));
    } catch (error) {
      unexpected.push(label);
      log(`[external stub] ${label} failed: ${String(error)}`);
      send(text(`external stub: ${String(error)}`, 'text/plain', 500));
    }
  };

  const server = createServer(answer);
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url: base,
    requests,
    unexpected,
    override: (method, pathname, handler) => overrides.set(`${method} ${pathname}`, handler),
    resetOverrides: () => overrides.clear(),
    serviceEnv: () => ({
      LICHESS_EXPLORER_URL: `${base}/explorer`,
      LICHESS_API_URL: `${base}/lichess`,
      CHESSCOM_API_URL: `${base}/chesscom`,
    }),
    close: () =>
      new Promise((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
