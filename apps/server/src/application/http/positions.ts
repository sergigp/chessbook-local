import { validator } from './validator';
import { matchError } from 'better-result';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { Epd } from '@chessbook/domain/chess/epd';
import { LineParam } from '@chessbook/domain/chess/line';
import { Side } from '@chessbook/domain/chess/side';
import { Uci } from '@chessbook/domain/chess/uci';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type {
  IllegalMove,
  IllegalPosition,
  ModelGameNotFound,
  ModelGameUnavailable,
} from '../../domain/explorer/errors';
import type { IllegalLine, RepertoireNotFound } from '../../domain/repertoire/errors';
import type { PlansResponse } from '@chessbook/domain/explorer/plans-response';
import type { PositionEvaluationResponse } from '@chessbook/domain/explorer/position-evaluation-response';
import type { EvaluationFinder, PositionEvaluation } from '../../domain/services/evaluation-finder';
import type { EvaluationRecorder } from '../../domain/services/evaluation-recorder';
import type { ModelGameFinder } from '../../domain/services/model-game-finder';
import type { PlanFinder, PlansAnswer } from '../../domain/services/plan-finder';
import type { PositionReporter } from '../../domain/services/position-reporter';

export interface PositionsRouterDeps {
  readonly reporter: PositionReporter;
  readonly evaluations: EvaluationFinder;
  readonly evaluationRecorder: EvaluationRecorder;
  readonly plans: PlanFinder;
  readonly modelGames: ModelGameFinder;
}

const LineQuery = z.object({ line: LineParam.optional() });
const ReportQuery = LineQuery.extend({ repertoireId: RepertoireId });
const PlansQuery = LineQuery.extend({ side: Side });
const ModelGameParams = z.object({ id: z.string().regex(/^[A-Za-z0-9]{8}$/, 'Invalid game id') });
const BrowserEvaluationRequest = z
  .object({
    epd: Epd,
    cp: z.number().int().optional(),
    mate: z.number().int().optional(),
    depth: z.number().int().min(1).max(245),
    bestUci: Uci.optional(),
  })
  .refine((value) => (value.cp === undefined) !== (value.mate === undefined), 'Exactly one of cp or mate');

export function positionsRouter(deps: PositionsRouterDeps) {
  return new Hono()
    .get('/report', validator('query', ReportQuery), async (c) => {
      const { repertoireId, line } = c.req.valid('query');
      const result = await deps.reporter.report(repertoireId, line ?? []);
      if (result.isErr()) return reportFailure(c, result.error);
      return c.json(result.value, 200);
    })
    .get('/evaluation', validator('query', LineQuery), async (c) => {
      const result = await deps.evaluations.find(c.req.valid('query').line ?? []);
      if (result.isErr()) return lineFailure(c, result.error);
      return c.json(toPositionEvaluationResponse(result.value), 200);
    })
    .post('/evaluation', validator('json', BrowserEvaluationRequest), async (c) => {
      const { epd, ...evaluation } = c.req.valid('json');
      const result = await deps.evaluationRecorder.record(epd, evaluation);
      if (result.isErr()) return evaluationFailure(c, result.error);
      return c.json(result.value, 200);
    })
    .get('/plans', validator('query', PlansQuery), async (c) => {
      const { line, side } = c.req.valid('query');
      const result = await deps.plans.find(line ?? [], side);
      if (result.isErr()) return lineFailure(c, result.error);
      return c.json(toPlansResponse(result.value), 200);
    })
    .get('/model-games', validator('query', LineQuery), async (c) => {
      const result = await deps.modelGames.list(c.req.valid('query').line ?? []);
      if (result.isErr()) return lineFailure(c, result.error);
      return c.json(result.value, 200);
    })
    .get('/model-games/:id', validator('param', ModelGameParams), async (c) => {
      const result = await deps.modelGames.find(c.req.valid('param').id);
      if (result.isErr()) return modelGameFailure(c, result.error);
      return c.json(result.value, 200);
    });
}

function toPositionEvaluationResponse({ evaluation, pending }: PositionEvaluation): PositionEvaluationResponse {
  return { evaluation, pending };
}

function toPlansResponse({ plans, pending }: PlansAnswer): PlansResponse {
  return { plans, pending };
}

function reportFailure(c: Context, error: RepertoireNotFound | IllegalLine) {
  return matchError(error, {
    RepertoireNotFound: ({ message }) => c.json({ error: message }, 404),
    IllegalLine: ({ message }) => c.json({ error: message }, 400),
  });
}

function lineFailure(c: Context, error: IllegalLine) {
  return matchError(error, { IllegalLine: ({ message }) => c.json({ error: message }, 400) });
}

function evaluationFailure(c: Context, error: IllegalPosition | IllegalMove) {
  return matchError(error, {
    IllegalPosition: ({ message }) => c.json({ error: message }, 400),
    IllegalMove: ({ message }) => c.json({ error: message }, 400),
  });
}

function modelGameFailure(c: Context, error: ModelGameNotFound | ModelGameUnavailable) {
  return matchError(error, {
    ModelGameNotFound: ({ message }) => c.json({ error: message }, 404),
    ModelGameUnavailable: ({ message }) => c.json({ error: message }, 503),
  });
}
