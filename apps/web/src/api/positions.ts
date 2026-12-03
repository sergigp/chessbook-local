import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { ModelGame } from '@chessbook/domain/explorer/model-game';
import { Plan } from '@chessbook/domain/explorer/plan';
import { PositionReport } from '@chessbook/domain/explorer/position-report';
import { z } from 'zod';
import { lineKey } from '../lib/line-param';
import { client, parsed } from './http';

// TODO(server-dto): replace with the domain's plans response schema
const PlansAnswer = z.object({ plans: Plan.array(), pending: z.boolean() });
export type PlansAnswer = z.infer<typeof PlansAnswer>;

/** A browser Stockfish result; `cp` or `mate` is the score. */
export interface BrowserEvaluation {
  readonly epd: string;
  readonly depth: number;
  readonly score: { readonly cp: number } | { readonly mate: number };
  readonly bestUci?: string | undefined;
}

export function getPositionReport(repertoireId: string, line: readonly Uci[]): Promise<PositionReport> {
  return parsed(client.api.positions.report.$get({ query: { repertoireId, line: lineKey(line) } }), PositionReport);
}

export function getPlans(line: readonly Uci[], side: Side): Promise<PlansAnswer> {
  return parsed(client.api.positions.plans.$get({ query: { line: lineKey(line), side } }), PlansAnswer);
}

/** Sends a deeper browser evaluation to the server cache. */
export function recordEvaluation({ epd, depth, score, bestUci }: BrowserEvaluation): Promise<Evaluation> {
  return parsed(
    client.api.positions.evaluation.$post({ json: { epd, depth, ...score, ...(bestUci ? { bestUci } : {}) } }),
    Evaluation,
  );
}

export function getModelGames(line: readonly Uci[]): Promise<ModelGame[]> {
  return parsed(client.api.positions['model-games'].$get({ query: { line: lineKey(line) } }), ModelGame.array());
}

export function getModelGame(id: string): Promise<ModelGame> {
  return parsed(client.api.positions['model-games'][':id'].$get({ param: { id } }), ModelGame);
}
