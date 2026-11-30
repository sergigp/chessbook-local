import { zValidator } from '@hono/zod-validator';
import { Uci } from '@chessbook/domain/chess/uci';
import type { SessionFinished, SessionNotFound } from '@chessbook/domain/practice/errors';
import { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { PracticeAnswerer } from '../../domain/services/practice-answerer';
import type { PracticeHinter } from '../../domain/services/practice-hinter';
import type { PracticeOverviewReader } from '../../domain/services/practice-overview-reader';
import type { PracticeResetter } from '../../domain/services/practice-resetter';
import type { PracticeSessionReader } from '../../domain/services/practice-session-reader';
import type { PracticeSessionStarter } from '../../domain/services/practice-session-starter';

export interface PracticeRouterDeps {
  readonly starter: PracticeSessionStarter;
  readonly answerer: PracticeAnswerer;
  readonly hinter: PracticeHinter;
  readonly reader: PracticeSessionReader;
  readonly overview: PracticeOverviewReader;
  readonly resetter: PracticeResetter;
}

const StartSessionRequest = z.object({
  repertoireId: RepertoireId.optional(),
  mode: PracticeMode.optional(),
  all: z.boolean().optional(),
});

const AnswerRequest = z.object({ uci: Uci });

export function practiceRouter(deps: PracticeRouterDeps) {
  return new Hono()
    .post('/sessions', zValidator('json', StartSessionRequest), async (c) => {
      const result = await deps.starter.start(c.req.valid('json'));
      if (result.isErr()) return errorResponse(c, result.error);
      return c.json(result.value, 201);
    })
    .get('/sessions/:id', async (c) => {
      const result = await deps.reader.current(c.req.param('id'));
      if (result.isErr()) return errorResponse(c, result.error);
      return c.json(result.value, 200);
    })
    .post('/sessions/:id/answers', zValidator('json', AnswerRequest), async (c) => {
      const result = await deps.answerer.answer(c.req.param('id'), c.req.valid('json').uci);
      if (result.isErr()) return errorResponse(c, result.error);
      return c.json(result.value, 200);
    })
    .post('/sessions/:id/hint', async (c) => {
      const result = await deps.hinter.hint(c.req.param('id'));
      if (result.isErr()) return errorResponse(c, result.error);
      return c.json(result.value, 200);
    })
    .get('/overview', async (c) => c.json(await deps.overview.overview(), 200))
    .post('/reset', async (c) => {
      await deps.resetter.reset();
      return c.body(null, 204);
    });
}

function errorResponse(c: Context, error: SessionNotFound | SessionFinished | RepertoireNotFound) {
  switch (error._tag) {
    case 'SessionNotFound':
    case 'RepertoireNotFound':
      return c.json({ error: error.message }, 404);
    case 'SessionFinished':
      return c.json({ error: error.message }, 409);
    default: {
      const never: never = error;
      return never;
    }
  }
}
