import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { Epd } from '@chessbook/domain/chess/epd';
import { LineParam } from '@chessbook/domain/chess/line';
import { Side } from '@chessbook/domain/chess/side';
import { Uci } from '@chessbook/domain/chess/uci';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { EvaluationFinder } from '../../domain/services/evaluation-finder';
import type { EvaluationRecorder } from '../../domain/services/evaluation-recorder';
import type { ModelGameFinder } from '../../domain/services/model-game-finder';
import type { PlanFinder } from '../../domain/services/plan-finder';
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
    .get('/report', zValidator('query', ReportQuery), async (c) => {
      const { repertoireId, line } = c.req.valid('query');
      const result = await deps.reporter.report(repertoireId, line ?? []);
      if (result.isOk()) return c.json(result.value, 200);
      const error = result.error;
      switch (error._tag) {
        case 'RepertoireNotFound':
          return c.json({ error: error.message }, 404);
        case 'IllegalLine':
          return c.json({ error: error.message }, 400);
        default: {
          const never: never = error;
          return never;
        }
      }
    })
    .get('/evaluation', zValidator('query', LineQuery), async (c) => {
      const result = await deps.evaluations.find(c.req.valid('query').line ?? []);
      if (result.isErr()) return c.json({ error: result.error.message }, 400);
      return c.json({ evaluation: result.value.evaluation ?? null, pending: result.value.pending }, 200);
    })
    .post('/evaluation', zValidator('json', BrowserEvaluationRequest), async (c) => {
      const { epd, ...evaluation } = c.req.valid('json');
      const result = await deps.evaluationRecorder.record(epd, evaluation);
      if (result.isErr()) return c.json({ error: result.error.message }, 400);
      return c.json(result.value, 200);
    })
    .get('/plans', zValidator('query', PlansQuery), async (c) => {
      const { line, side } = c.req.valid('query');
      const result = await deps.plans.find(line ?? [], side);
      if (result.isErr()) return c.json({ error: result.error.message }, 400);
      return c.json(result.value, 200);
    })
    .get('/model-games', zValidator('query', LineQuery), async (c) => {
      const result = await deps.modelGames.list(c.req.valid('query').line ?? []);
      if (result.isErr()) return c.json({ error: result.error.message }, 400);
      return c.json(result.value, 200);
    })
    .get('/model-games/:id', zValidator('param', ModelGameParams), async (c) => {
      const result = await deps.modelGames.find(c.req.valid('param').id);
      if (result.isOk()) return c.json(result.value, 200);
      const error = result.error;
      switch (error._tag) {
        case 'ModelGameNotFound':
          return c.json({ error: error.message }, 404);
        case 'ModelGameUnavailable':
          return c.json({ error: error.message }, 503);
        default: {
          const never: never = error;
          return never;
        }
      }
    });
}
