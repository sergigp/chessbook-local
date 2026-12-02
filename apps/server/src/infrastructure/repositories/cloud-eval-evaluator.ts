import { z } from 'zod';
import { epdToFen, type Epd } from '@chessbook/domain/chess/epd';
import { playUci, toStandardUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { systemClock, type Clock } from '../shared/clock';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';
import { bearer, rateLimitedGet, type Fetch } from '../shared/rate-limited-fetch';
import type { RateLimiter } from '../shared/rate-limiter';
import type { ExplorerLookupOptions } from './lichess-explorer-client';
import type { LocalEngine } from './uci-local-engine';

/**
 * Engine evaluations, cache-first (`eval_cache`). Lichess cloud-eval API, fallback local UCI binary when
 * STOCKFISH_PATH is set. Undefined when unknown.
 *
 * A cloud answer is multi-PV: besides the position it also caches the evaluation of the position after each PV's first
 * move, so one request evaluates the main candidate moves too.
 */
export interface Evaluator {
  evaluate(epd: Epd, options?: ExplorerLookupOptions): Promise<Evaluation | undefined>;
  /** Stores an evaluation, replacing the cached one. */
  save(epd: Epd, evaluation: Evaluation): Promise<void>;
  /** Low-priority background evaluations (deduplicated, skipped when cached or recently unknown). */
  prefetch(epds: readonly Epd[]): void;
  /** An evaluation of this position is queued or in flight. */
  isPending(epd: Epd): boolean;
  pendingCount(): number;
}

export interface CloudEvalEvaluatorDeps {
  readonly db: Database;
  readonly rateLimiter: RateLimiter;
  readonly token?: string | undefined;
  readonly fetch?: Fetch | undefined;
  readonly baseUrl?: string | undefined;
  readonly clock?: Clock | undefined;
  readonly localEngine?: LocalEngine | undefined;
  readonly log?: ((message: string) => void) | undefined;
}

export const LICHESS_URL = 'https://lichess.org';

const MULTI_PV = 5;
/** Positions the cloud does not know are not asked again for a while. */
export const UNKNOWN_EVALUATION_TTL_MS = 30 * 60_000;

export function createCloudEvalEvaluator(deps: CloudEvalEvaluatorDeps): Evaluator {
  const fetch = deps.fetch ?? globalThis.fetch;
  const baseUrl = deps.baseUrl ?? LICHESS_URL;
  const clock = deps.clock ?? systemClock;
  const log = deps.log ?? ((message: string) => console.warn(message));
  const unknownUntil = new Map<string, number>();
  const inflight = new Map<string, Promise<Evaluation | undefined>>();
  const queue: Epd[] = [];
  const queued = new Set<string>();
  let warned = false;
  let draining = false;

  const read = async (epd: Epd): Promise<Evaluation | undefined> => {
    const row = await deps.db.selectFrom('eval_cache').selectAll().where('epd', '=', epd).executeTakeFirst();
    return row && toEvaluation(row);
  };

  const write = async (epd: Epd, evaluation: Evaluation): Promise<void> => {
    const row = toRow(epd, evaluation, clock.now());
    await deps.db
      .insertInto('eval_cache')
      .values(row)
      .onConflict((c) => c.column('epd').doUpdateSet(row))
      .execute();
  };

  /** Answers the evaluation cached afterwards: the given one, or a deeper one already there. */
  const writeIfDeeper = async (epd: Epd, evaluation: Evaluation): Promise<Evaluation> => {
    const current = await read(epd);
    if (current && current.depth >= evaluation.depth) return current;
    await write(epd, evaluation);
    return evaluation;
  };

  const warn = (message: string) => {
    if (!warned) log(message);
    warned = true;
  };

  const cloud = async (epd: Epd): Promise<Evaluation | undefined> => {
    try {
      const url = `${baseUrl}/api/cloud-eval?fen=${encodeURIComponent(epdToFen(epd))}&multiPv=${MULTI_PV}`;
      const response = await rateLimitedGet(deps.rateLimiter, fetch, url, bearer(deps.token));
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status !== 404) warn(`lichess cloud eval answered ${response.status}`);
        return undefined;
      }
      const evaluations = parseCloudEval(epd, await response.json());
      for (const [child, evaluation] of evaluations.children) await writeIfDeeper(child, evaluation);
      warned = false;
      return evaluations.position;
    } catch (error) {
      warn(`lichess cloud eval unavailable: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  };

  const compute = async (epd: Epd): Promise<Evaluation | undefined> => {
    if ((unknownUntil.get(epd) ?? 0) > clock.now().getTime()) return undefined;
    const evaluation = (await cloud(epd)) ?? (await deps.localEngine?.evaluate(epd));
    // A deeper evaluation (e.g. from the browser) may have been saved while this one was in flight.
    if (evaluation) return writeIfDeeper(epd, evaluation);
    unknownUntil.set(epd, clock.now().getTime() + UNKNOWN_EVALUATION_TTL_MS);
    return undefined;
  };

  const computeOnce = (epd: Epd): Promise<Evaluation | undefined> => {
    const existing = inflight.get(epd);
    if (existing) return existing;
    const promise = compute(epd).finally(() => inflight.delete(epd));
    inflight.set(epd, promise);
    return promise;
  };

  const drain = async (): Promise<void> => {
    if (draining) return;
    draining = true;
    try {
      for (let epd = queue.shift(); epd; epd = queue.shift()) {
        try {
          if (!(await read(epd))) await computeOnce(epd);
        } catch (error) {
          warn(`evaluation prefetch failed: ${String(error)}`);
        } finally {
          queued.delete(epd);
        }
      }
    } finally {
      draining = false;
    }
  };

  return {
    evaluate: async (epd, options) => {
      const cached = await read(epd);
      if (cached || options?.cacheOnly) return cached;
      return computeOnce(epd);
    },
    save: write,
    prefetch: (epds) => {
      const now = clock.now().getTime();
      epds
        .filter((epd) => !queued.has(epd) && !inflight.has(epd) && (unknownUntil.get(epd) ?? 0) <= now)
        .forEach((epd) => {
          queued.add(epd);
          queue.push(epd);
        });
      drain().catch((error: unknown) => warn(`evaluation prefetch failed: ${String(error)}`));
    },
    isPending: (epd) => queued.has(epd) || inflight.has(epd),
    pendingCount: () => new Set([...queued, ...inflight.keys()]).size,
  };
}

const CloudPv = z.object({ moves: z.string(), cp: z.number().int().optional(), mate: z.number().int().optional() });
const CloudEvalResponse = z.object({ depth: z.number().int(), pvs: z.array(CloudPv).min(1) });

interface CloudEvaluations {
  readonly position: Evaluation;
  readonly children: ReadonlyMap<Epd, Evaluation>;
}

/** Cloud eval JSON → the position's evaluation and the evaluations after each PV's first move. */
export function parseCloudEval(epd: Epd, raw: unknown): CloudEvaluations {
  const response = CloudEvalResponse.parse(raw);
  const [best, ...rest] = response.pvs.map((pv) => ({ ...pv, ucis: pv.moves.split(' ') }));
  if (!best) throw new Error('cloud eval without pvs');
  const position: Evaluation = {
    cp: best.cp,
    mate: best.mate,
    depth: response.depth,
    bestUci: best.ucis[0] ? toStandardUci(epd, best.ucis[0]) : undefined,
    source: 'cloud',
  };
  const children = [best, ...rest].flatMap((pv) => {
    const played = pv.ucis[0] ? playUci(epd, pv.ucis[0]) : undefined;
    if (!played) return [];
    const evaluation: Evaluation = {
      cp: pv.cp,
      mate: pv.mate === undefined ? undefined : mateAfterMove(pv.mate, played.side),
      depth: Math.max(0, response.depth - 1),
      bestUci: pv.ucis[1] ? toStandardUci(played.epdAfter, pv.ucis[1]) : undefined,
      source: 'cloud',
    };
    return evaluation.mate === 0 ? [] : [[played.epdAfter, evaluation] as const];
  });
  return { position, children: new Map(children) };
}

/** Mate in N (moves of the mating side, White POV sign) one ply later. */
function mateAfterMove(mate: number, mover: Side): number {
  const matingSide: Side = mate > 0 ? 'white' : 'black';
  if (matingSide !== mover) return mate;
  return mate > 0 ? mate - 1 : mate + 1;
}

function toEvaluation(row: DatabaseSchema['eval_cache']): Evaluation {
  return {
    cp: row.cp ?? undefined,
    mate: row.mate ?? undefined,
    depth: row.depth,
    bestUci: (row.best_uci ?? undefined) as Evaluation['bestUci'],
    source: row.source as Evaluation['source'],
  };
}

function toRow(epd: Epd, evaluation: Evaluation, now: Date): DatabaseSchema['eval_cache'] {
  return {
    epd,
    cp: evaluation.cp ?? null,
    mate: evaluation.mate ?? null,
    depth: evaluation.depth,
    best_uci: evaluation.bestUci ?? null,
    source: evaluation.source,
    computed_at: now.toISOString(),
  };
}
