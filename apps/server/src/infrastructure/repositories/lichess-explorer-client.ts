import { z } from 'zod';
import { epdToFen, type Epd } from '@chessbook/domain/chess/epd';
import { toStandardUci } from '@chessbook/domain/chess/position';
import { San } from '@chessbook/domain/chess/san';
import type { ExplorerMove, ExplorerPosition, ExplorerTopGame } from '../../domain/explorer/explorer-position';
import type { RatingBand } from '../../domain/explorer/rating-band';
import { systemClock, type Clock } from '../shared/clock';
import type { Database } from '../shared/database';
import { bearer, rateLimitedGet, type Fetch } from '../shared/rate-limited-fetch';
import type { RateLimiter } from '../shared/rate-limiter';
import type { MasterGamePgn } from '../../domain/explorer/master-game-pgn';

export interface ExplorerRequest {
  readonly source: 'lichess' | 'masters';
  readonly epd: Epd;
  /** required for source 'lichess' */
  readonly band?: RatingBand | undefined;
}

export interface ExplorerLookupOptions {
  /** never hit the network; undefined when not cached */
  readonly cacheOnly?: boolean | undefined;
}

/**
 * Lichess opening explorer, cache-first (SQLite `explorer_cache`, kept forever), rate limited (1 in flight,
 * ≥300 ms apart, 60 s pause on 429). Returns undefined when data is unavailable (offline, cache-only miss). A failed
 * fetch is not retried for `EXPLORER_RETRY_AFTER_MS`: lookups answer undefined and prefetches skip it meanwhile.
 */
export interface ExplorerClient {
  lichess(epd: Epd, band: RatingBand, options?: ExplorerLookupOptions): Promise<ExplorerPosition | undefined>;
  masters(epd: Epd, options?: ExplorerLookupOptions): Promise<ExplorerPosition | undefined>;
  /** PGN of a masters game (cached forever); undefined when unavailable (offline, error status, cache-only miss). */
  masterGamePgn(id: string, options?: ExplorerLookupOptions): Promise<MasterGamePgn | undefined>;
  /** Enqueue background fetches (deduplicated, skipped when cached or recently failed). Returns immediately. */
  prefetch(requests: readonly ExplorerRequest[]): void;
  /** A fetch for this request is queued or in flight. */
  isPending(request: ExplorerRequest): boolean;
  /** Background fetches still queued or in flight. */
  pendingCount(): number;
}

export interface LichessExplorerClientDeps {
  readonly db: Database;
  readonly rateLimiter: RateLimiter;
  readonly token?: string | undefined;
  readonly fetch?: Fetch | undefined;
  readonly baseUrl?: string | undefined;
  readonly clock?: Clock | undefined;
  readonly log?: ((message: string) => void) | undefined;
}

export const LICHESS_EXPLORER_URL = 'https://explorer.lichess.ovh';

/** How long a resource whose fetch failed (offline, error status) is not asked from Lichess again. */
export const EXPLORER_RETRY_AFTER_MS = 60_000;

const MOVES = 30;
const MASTER_TOP_GAMES = 15;

/** One cacheable explorer resource: a position (lichess band / masters) or a masters game PGN. */
interface Resource {
  readonly source: 'lichess' | 'masters' | 'masters-pgn';
  /** EPD, or the game id for PGNs */
  readonly key: string;
  readonly band: string;
  readonly path: string;
}

export function createLichessExplorerClient(deps: LichessExplorerClientDeps): ExplorerClient {
  const fetch = deps.fetch ?? globalThis.fetch;
  const baseUrl = deps.baseUrl ?? LICHESS_EXPLORER_URL;
  const clock = deps.clock ?? systemClock;
  const warnOnce = onceUntilReset(deps.log ?? ((message) => console.warn(message)));
  const inflight = new Map<string, Promise<unknown>>();
  const queue: Resource[] = [];
  const queued = new Set<string>();
  const failedUntil = new Map<string, number>();
  const recentlyFailed = (key: string): boolean => {
    const until = failedUntil.get(key);
    if (until === undefined) return false;
    if (until > clock.now().getTime()) return true;
    failedUntil.delete(key);
    return false;
  };
  let draining = false;

  const readCache = async (resource: Resource): Promise<unknown> => {
    const row = await deps.db
      .selectFrom('explorer_cache')
      .select('json')
      .where('source', '=', resource.source)
      .where('epd', '=', resource.key)
      .where('band', '=', resource.band)
      .executeTakeFirst();
    return row && (JSON.parse(row.json) as unknown);
  };

  const writeCache = async (resource: Resource, value: unknown): Promise<void> => {
    const row = { json: JSON.stringify(value), fetched_at: clock.now().toISOString() };
    await deps.db
      .insertInto('explorer_cache')
      .values({ source: resource.source, epd: resource.key, band: resource.band, ...row })
      .onConflict((c) => c.columns(['source', 'epd', 'band']).doUpdateSet(row))
      .execute();
  };

  const download = async (resource: Resource): Promise<unknown> => {
    try {
      const response = await rateLimitedGet(deps.rateLimiter, fetch, `${baseUrl}${resource.path}`, bearer(deps.token));
      if (response.status === 404 && resource.source === 'masters-pgn') {
        await response.body?.cancel();
        return null;
      }
      if (!response.ok) {
        await response.body?.cancel();
        warnOnce.warn(
          `lichess explorer answered ${response.status}${response.status === 401 ? ' (check LICHESS_TOKEN)' : ''}`,
        );
        return undefined;
      }
      const value: unknown = resource.source === 'masters-pgn' ? await response.text() : await response.json();
      await writeCache(resource, value);
      warnOnce.reset();
      return value;
    } catch (error) {
      warnOnce.warn(`lichess explorer unavailable: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  };

  const fetchOnce = (resource: Resource): Promise<unknown> => {
    const key = cacheKey(resource);
    const existing = inflight.get(key);
    if (existing) return existing;
    if (recentlyFailed(key)) return Promise.resolve(undefined);
    const promise = download(resource)
      .then((value) => {
        if (value === undefined) failedUntil.set(key, clock.now().getTime() + EXPLORER_RETRY_AFTER_MS);
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  };

  const load = async (resource: Resource, options: ExplorerLookupOptions | undefined): Promise<unknown> => {
    const cached = await readCache(resource);
    if (cached !== undefined || options?.cacheOnly) return cached;
    return fetchOnce(resource);
  };

  const drain = async (): Promise<void> => {
    if (draining) return;
    draining = true;
    try {
      for (let resource = queue.shift(); resource; resource = queue.shift()) {
        try {
          if ((await readCache(resource)) === undefined) await fetchOnce(resource);
        } catch (error) {
          warnOnce.warn(`explorer prefetch failed: ${String(error)}`);
        } finally {
          queued.delete(cacheKey(resource));
        }
      }
    } finally {
      draining = false;
    }
  };

  const position = async (resource: Resource, epd: Epd, options?: ExplorerLookupOptions) => {
    const raw = await load(resource, options);
    return raw === undefined ? undefined : parseExplorerResponse(epd, raw);
  };

  return {
    lichess: (epd, band, options) => position(positionResource({ source: 'lichess', epd, band }), epd, options),
    masters: (epd, options) => position(positionResource({ source: 'masters', epd }), epd, options),
    masterGamePgn: async (id, options) => {
      const raw = await load({ source: 'masters-pgn', key: id, band: '', path: `/masters/pgn/${id}` }, options);
      if (raw === null) return { kind: 'unknown' };
      return typeof raw === 'string' ? { kind: 'found', pgn: raw } : undefined;
    },
    prefetch: (requests) => {
      requests.map(positionResource).forEach((resource) => {
        const key = cacheKey(resource);
        if (queued.has(key) || inflight.has(key) || recentlyFailed(key)) return;
        queued.add(key);
        queue.push(resource);
      });
      drain().catch((error: unknown) => warnOnce.warn(`explorer prefetch failed: ${String(error)}`));
    },
    isPending: (request) => {
      const key = cacheKey(positionResource(request));
      return queued.has(key) || inflight.has(key);
    },
    pendingCount: () => new Set([...queued, ...inflight.keys()]).size,
  };
}

/** Explorer JSON (lichess or masters) → ExplorerPosition, castling converted to standard UCI. */
export function parseExplorerResponse(epd: Epd, raw: unknown): ExplorerPosition {
  const response = RawExplorerResponse.parse(raw);
  return {
    results: { white: response.white, draws: response.draws, black: response.black },
    moves: response.moves.flatMap((move) => toExplorerMove(epd, move)),
    openingName: response.opening?.name,
    eco: response.opening?.eco,
    topGames: (response.topGames ?? []).flatMap((game) => toTopGame(epd, game)),
  };
}

const RawOpening = z.object({ eco: z.string(), name: z.string() }).nullish();
const RawPlayer = z.object({ name: z.string(), rating: z.number().nullish() });
const RawMove = z.object({
  uci: z.string(),
  san: San,
  white: z.number(),
  draws: z.number(),
  black: z.number(),
  opening: RawOpening,
});
const RawGame = z.object({
  id: z.string(),
  uci: z.string().nullish(),
  winner: z.enum(['white', 'black']).nullish(),
  white: RawPlayer,
  black: RawPlayer,
  year: z.number().nullish(),
});
const RawExplorerResponse = z.object({
  white: z.number(),
  draws: z.number(),
  black: z.number(),
  moves: z.array(RawMove),
  topGames: z.array(RawGame).nullish(),
  opening: RawOpening,
});

function toExplorerMove(epd: Epd, move: z.infer<typeof RawMove>): ExplorerMove[] {
  const uci = toStandardUci(epd, move.uci);
  if (!uci) return [];
  return [
    {
      uci,
      san: move.san,
      results: { white: move.white, draws: move.draws, black: move.black },
      openingName: move.opening?.name,
      eco: move.opening?.eco,
    },
  ];
}

function toTopGame(epd: Epd, game: z.infer<typeof RawGame>): ExplorerTopGame[] {
  const uci = game.uci ? toStandardUci(epd, game.uci) : undefined;
  if (!uci) return [];
  return [
    {
      id: game.id,
      uci,
      white: game.white.name,
      black: game.black.name,
      whiteRating: game.white.rating ?? undefined,
      blackRating: game.black.rating ?? undefined,
      year: game.year ?? undefined,
      winner: game.winner ?? undefined,
    },
  ];
}

function positionResource(request: ExplorerRequest): Resource {
  const fen = encodeURIComponent(epdToFen(request.epd));
  if (request.source === 'masters') {
    return {
      source: 'masters',
      key: request.epd,
      band: '',
      path: `/masters?fen=${fen}&moves=${MOVES}&topGames=${MASTER_TOP_GAMES}`,
    };
  }
  if (!request.band) throw new Error('lichess explorer request without a rating band');
  const { ratings, speeds, key } = request.band;
  return {
    source: 'lichess',
    key: request.epd,
    band: key,
    path: `/lichess?variant=standard&fen=${fen}&speeds=${speeds.join(',')}&ratings=${ratings.join(',')}&moves=${MOVES}&topGames=0&recentGames=0`,
  };
}

function cacheKey(resource: Resource): string {
  return `${resource.source}|${resource.key}|${resource.band}`;
}

/** Logs a message once until `reset` (next success), so an offline period logs a single line. */
function onceUntilReset(log: (message: string) => void): { warn(message: string): void; reset(): void } {
  let warned = false;
  return {
    warn: (message) => {
      if (warned) return;
      warned = true;
      log(message);
    },
    reset: () => {
      warned = false;
    },
  };
}
