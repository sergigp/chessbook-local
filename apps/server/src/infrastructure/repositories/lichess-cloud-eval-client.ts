import { z } from 'zod';
import { epdToFen, type Epd } from '@chessbook/domain/chess/epd';
import { playUci, toStandardUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { CloudEvaluations } from '../../domain/explorer/cloud-evaluations';
import { bearer, rateLimitedGet, type Fetch } from '../shared/rate-limited-fetch';
import type { RateLimiter } from '../shared/rate-limiter';

/** Lichess cloud evaluations (multi-PV). */
export interface CloudEvalClient {
  /** Undefined when the cloud does not know the position; throws when Lichess fails or cannot be reached. */
  evaluate(epd: Epd): Promise<CloudEvaluations | undefined>;
}

export interface LichessCloudEvalClientDeps {
  readonly rateLimiter: RateLimiter;
  readonly token?: string | undefined;
  readonly fetch?: Fetch | undefined;
  readonly baseUrl?: string | undefined;
}

export const LICHESS_URL = 'https://lichess.org';

const MULTI_PV = 5;

export function createLichessCloudEvalClient(deps: LichessCloudEvalClientDeps): CloudEvalClient {
  const fetch = deps.fetch ?? globalThis.fetch;
  const baseUrl = deps.baseUrl ?? LICHESS_URL;
  return {
    evaluate: async (epd) => {
      const url = `${baseUrl}/api/cloud-eval?fen=${encodeURIComponent(epdToFen(epd))}&multiPv=${MULTI_PV}`;
      const response = await rateLimitedGet(deps.rateLimiter, fetch, url, bearer(deps.token)).catch(
        (error: unknown) => {
          throw new Error(`lichess cloud eval unavailable: ${error instanceof Error ? error.message : String(error)}`);
        },
      );
      if (response.ok) return parseCloudEval(epd, await response.json());
      await response.body?.cancel();
      if (response.status === 404) return undefined;
      throw new Error(`lichess cloud eval answered ${response.status}`);
    },
  };
}

const CloudPv = z.object({ moves: z.string(), cp: z.number().int().optional(), mate: z.number().int().optional() });
const CloudEvalResponse = z.object({ depth: z.number().int(), pvs: z.array(CloudPv).min(1) });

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
