import { z } from 'zod';
import { Line } from '../chess/line';
import { Side } from '../chess/side';
import { RepertoireId } from '../repertoire/repertoire-id';
import { AnswerResult } from './practice-result';
import { PracticeMode } from './practice-mode';
import { SessionSummary } from './session-summary';

/**
 * Current state of a practice session. The board shows `line`; when status is 'prompt' the user must play the
 * repertoire move for `side`. The expected move is never included (see Hint level 2).
 * If the new `line` extends the previous one the client animates the extra moves, otherwise it jumps.
 */
export const PracticeStep = z.object({
  sessionId: z.string(),
  status: z.enum(['prompt', 'done']),
  mode: PracticeMode,
  repertoireId: RepertoireId.optional(),
  side: Side,
  line: Line,
  openingName: z.string().optional(),
  dueRemaining: z.number().int(),
  correct: z.number().int(),
  wrong: z.number().int(),
  lastResult: AnswerResult.optional(),
  /** move the user just played when lastResult = wrong (client shows then undoes it) */
  wrongUci: z.string().optional(),
  hintLevel: z.number().int().min(0).max(2),
  summary: SessionSummary.optional(),
});
export type PracticeStep = z.infer<typeof PracticeStep>;
