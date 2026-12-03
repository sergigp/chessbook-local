import { playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import type { SavedMove } from '@chessbook/domain/explorer/saved-move';

/** Refetch interval while explorer stats, evaluations or plans are still streaming in. */
export const PENDING_POLL_MS = 1500;

/** Stop polling a position after this many refetches (an eval the cloud never has). */
export const MAX_PENDING_POLLS = 40;

/** An edit of a saved move at one position. */
export type MoveAction =
  | { readonly kind: 'remove'; readonly epd: string; readonly uci: string }
  | { readonly kind: 'disable'; readonly epd: string; readonly uci: string; readonly disabled: boolean }
  | { readonly kind: 'note'; readonly epd: string; readonly uci: string; readonly text: string };

/** True while the server is still filling the report in (stats, position eval or candidate evals). */
export function isStreaming(report: PositionReport): boolean {
  return (
    report.pending || report.evaluationPending || report.candidates.some((candidate) => candidate.evaluationPending)
  );
}

/** Polls every {@link PENDING_POLL_MS} while the answer is still pending, at most {@link MAX_PENDING_POLLS} times. */
export function pendingPollDelay(pending: boolean, polls: number): number | false {
  return pending && polls < MAX_PENDING_POLLS ? PENDING_POLL_MS : false;
}

/** The report after a saved-move action (optimistic update). */
export function withMoveAction(report: PositionReport, action: MoveAction): PositionReport {
  switch (action.kind) {
    case 'remove':
      return {
        ...report,
        savedMoves: report.savedMoves.filter((move) => move.uci !== action.uci),
        candidates: report.candidates.map((candidate) =>
          candidate.uci === action.uci ? { ...candidate, inRepertoire: false } : candidate,
        ),
      };
    case 'disable':
      return { ...report, savedMoves: patchMove(report.savedMoves, action.uci, { disabled: action.disabled }) };
    case 'note':
      return { ...report, savedMoves: patchMove(report.savedMoves, action.uci, { note: action.text || undefined }) };
    default: {
      const never: never = action;
      return never;
    }
  }
}

/** The report with the last move of `line` marked as saved (optimistic update). */
export function withSavedMove(report: PositionReport, line: readonly Uci[]): PositionReport {
  const uci = line.at(-1);
  const played = playLine([...line])?.at(-1);
  if (!uci || !played || report.savedMoves.some((move) => move.uci === uci)) return report;
  const saved: SavedMove = {
    uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: report.myTurn,
    source: 'manual',
    disabled: false,
  };
  return {
    ...report,
    savedMoves: [...report.savedMoves, saved],
    candidates: report.candidates.map((candidate) =>
      candidate.uci === uci ? { ...candidate, inRepertoire: true } : candidate,
    ),
  };
}

function patchMove(moves: readonly SavedMove[], uci: string, patch: Partial<SavedMove>): SavedMove[] {
  return moves.map((move) => (move.uci === uci ? { ...move, ...patch } : move));
}
