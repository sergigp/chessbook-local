import { validator } from './validator';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { Epd } from '@chessbook/domain/chess/epd';
import { Line } from '@chessbook/domain/chess/line';
import { toEpd } from '@chessbook/domain/chess/position';
import { Side } from '@chessbook/domain/chess/side';
import { Uci } from '@chessbook/domain/chess/uci';
import { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import type {
  GapNotFound,
  IllegalLine,
  MoveNotFound,
  RepertoireNotFound,
  UndoUnavailable,
} from '../../domain/repertoire/errors';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import type { RemoveMoveResponse } from '@chessbook/domain/repertoire/remove-move-response';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { RepertoireMoveResponse } from '@chessbook/domain/repertoire/repertoire-move-response';
import type { RepertoireResponse } from '@chessbook/domain/repertoire/repertoire-response';
import type { RemoveMoveResult } from '../../domain/repertoire/remove-move-result';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { CoverageThreshold } from '@chessbook/domain/settings/coverage-threshold';
import type { Autofiller } from '../../domain/services/autofiller';
import { DEFAULT_GAP_LIMIT, type CoverageCalculator } from '../../domain/services/coverage-calculator';
import type { MoveEditor } from '../../domain/services/move-editor';
import type { RepertoireManager, RepertoirePatch } from '../../domain/services/repertoire-manager';
import type { RepertoireOverviewer } from '../../domain/services/repertoire-overviewer';
import type { TreeBuilder } from '../../domain/services/tree-builder';
import type { Trimmer } from '../../domain/services/trimmer';

export interface RepertoiresRouterDeps {
  readonly manager: RepertoireManager;
  readonly overviewer: RepertoireOverviewer;
  readonly moveEditor: MoveEditor;
  readonly coverage: CoverageCalculator;
  readonly autofiller: Autofiller;
  readonly trimmer: Trimmer;
  readonly treeBuilder: TreeBuilder;
}

const IdParam = z.object({ id: RepertoireId });
const CreateRequest = z.object({ name: RepertoireName, side: Side });
const UpdateRequest = z.object({
  name: RepertoireName.optional(),
  coverageThreshold: CoverageThreshold.nullable().optional(),
});
const AddLineRequest = z.object({ line: Line });
/** Positions are keyed by normalised EPD; an illegal one is kept as sent and simply matches nothing. */
const PositionEpd = Epd.transform((epd) => toEpd(epd) ?? epd);
const MoveRequest = z.object({ epd: PositionEpd, uci: Uci });
const RestoreRequest = z.object({ token: z.string().min(1).max(200) });
const DisableRequest = MoveRequest.extend({ disabled: z.boolean() });
const NoteRequest = MoveRequest.extend({ text: NoteText });
const GapsQuery = z.object({ limit: z.coerce.number().int().min(1).max(500).default(DEFAULT_GAP_LIMIT) });
const AutofillRequest = z.object({
  weights: AutofillWeights,
  gapEpd: PositionEpd.optional(),
  maxLookups: z.number().int().min(1).max(1000).optional(),
});
const TrimRequest = z.object({ dryRun: z.boolean() });

type RepertoireError = RepertoireNotFound | IllegalLine | MoveNotFound | GapNotFound | UndoUnavailable;

export function repertoiresRouter(deps: RepertoiresRouterDeps) {
  return new Hono()
    .get('/', async (c) => c.json(await deps.overviewer.summaries(), 200))
    .post('/', validator('json', CreateRequest), async (c) => {
      const { name, side } = c.req.valid('json');
      return c.json(toRepertoireResponse(await deps.manager.create(name, side)), 201);
    })
    .patch('/:id', validator('param', IdParam), validator('json', UpdateRequest), async (c) => {
      const result = await deps.manager.update(c.req.valid('param').id, toRepertoirePatch(c.req.valid('json')));
      return result.isErr() ? failure(c, result.error) : c.json(toRepertoireResponse(result.value), 200);
    })
    .delete('/:id', validator('param', IdParam), async (c) => {
      const result = await deps.manager.delete(c.req.valid('param').id);
      return result.isErr() ? failure(c, result.error) : c.body(null, 204);
    })
    .get('/:id/overview', validator('param', IdParam), async (c) => {
      const result = await deps.overviewer.overview(c.req.valid('param').id);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .post('/:id/moves', validator('param', IdParam), validator('json', AddLineRequest), async (c) => {
      const result = await deps.moveEditor.addLine(c.req.valid('param').id, c.req.valid('json').line);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .delete('/:id/moves', validator('param', IdParam), validator('json', MoveRequest), async (c) => {
      const { epd, uci } = c.req.valid('json');
      const result = await deps.moveEditor.removeMove(c.req.valid('param').id, epd, uci);
      return result.isErr() ? failure(c, result.error) : c.json(toRemoveMoveResponse(result.value), 200);
    })
    .post('/:id/moves/restore', validator('param', IdParam), validator('json', RestoreRequest), async (c) => {
      const result = await deps.moveEditor.restoreMove(c.req.valid('param').id, c.req.valid('json').token);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .patch('/:id/moves', validator('param', IdParam), validator('json', DisableRequest), async (c) => {
      const { epd, uci, disabled } = c.req.valid('json');
      const result = await deps.moveEditor.setDisabled(c.req.valid('param').id, epd, uci, disabled);
      return result.isErr() ? failure(c, result.error) : c.json(toRepertoireMoveResponse(result.value), 200);
    })
    .put('/:id/notes', validator('param', IdParam), validator('json', NoteRequest), async (c) => {
      const { epd, uci, text } = c.req.valid('json');
      const result = await deps.moveEditor.saveNote(c.req.valid('param').id, epd, uci, text);
      return result.isErr() ? failure(c, result.error) : c.body(null, 204);
    })
    .get('/:id/gaps', validator('param', IdParam), validator('query', GapsQuery), async (c) => {
      const result = await deps.coverage.gaps(c.req.valid('param').id, c.req.valid('query').limit);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .post('/:id/autofill', validator('param', IdParam), validator('json', AutofillRequest), async (c) => {
      const result = await deps.autofiller.autofill(c.req.valid('param').id, c.req.valid('json'));
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .delete('/:id/autofill', validator('param', IdParam), async (c) => {
      const result = await deps.autofiller.removeAutofilled(c.req.valid('param').id);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .post('/:id/trim', validator('param', IdParam), validator('json', TrimRequest), async (c) => {
      const result = await deps.trimmer.trim(c.req.valid('param').id, c.req.valid('json').dryRun);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    })
    .get('/:id/tree', validator('param', IdParam), async (c) => {
      const result = await deps.treeBuilder.tree(c.req.valid('param').id);
      return result.isErr() ? failure(c, result.error) : c.json(result.value, 200);
    });
}

function toRepertoireResponse({ id, name, side, coverageThreshold }: Repertoire): RepertoireResponse {
  return { id, name, side, coverageThreshold };
}

function toRepertoireMoveResponse(move: RepertoireMove): RepertoireMoveResponse {
  const { epd, uci, san, epdAfter, mine, source, disabled } = move;
  return { epd, uci, san, epdAfter, mine, source, disabled };
}

function toRemoveMoveResponse({ added, removed, undoToken }: RemoveMoveResult): RemoveMoveResponse {
  return { added, removed, undoToken };
}

function failure(c: Context, error: RepertoireError) {
  switch (error._tag) {
    case 'RepertoireNotFound':
    case 'MoveNotFound':
    case 'GapNotFound':
      return c.json({ error: error.message }, 404);
    case 'IllegalLine':
      return c.json({ error: error.message }, 400);
    case 'UndoUnavailable':
      return c.json({ error: error.message }, 409);
    default: {
      const never: never = error;
      return never;
    }
  }
}

/** A `null` coverage threshold resets the repertoire to the global setting; an absent one keeps it. */
function toRepertoirePatch({ name, coverageThreshold }: z.infer<typeof UpdateRequest>): RepertoirePatch {
  if (coverageThreshold === undefined) return { name };
  return {
    name,
    coverageThreshold: coverageThreshold === null ? { kind: 'clear' } : { kind: 'set', value: coverageThreshold },
  };
}
