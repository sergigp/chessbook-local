import type { Epd } from '@chessbook/domain/chess/epd';
import type { Side } from '@chessbook/domain/chess/side';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { LineEnd } from '@chessbook/domain/explorer/line-end';

export interface LineEndSection {
  /** 'Your strengths' | 'Your weaknesses' | 'Their strengths' | 'Their weaknesses' */
  readonly title: string;
  readonly items: readonly string[];
}

export interface LineEndAdvice {
  /** `You're winning (+1.8): this line can end here` */
  readonly title: string;
  /** SAN of the evaluation's best move at the position */
  readonly bestMove?: string | undefined;
  readonly material: string;
  /** non-empty sections only, in the order above */
  readonly sections: readonly LineEndSection[];
}

/** The evaluation from `side`'s point of view: `+1.8`, `-0.4`, `#3` (mate for `side`), `#-2` (mate against it). */
export function formatAdvantage(evaluation: Evaluation, side: Side): string {
  return '';
}

/** Advice at the winning position itself; undefined when the line end carries no assessment. */
export function lineEndAdvice(lineEnd: LineEnd, side: Side, epd: Epd): LineEndAdvice | undefined {
  return undefined;
}

/** `This line ended after 3.Nxe5 (+1.8). Moves from here are optional.` (`at the start position` for ply 0). */
export function lineEndedNote(lineEnd: LineEnd, side: Side, sans: readonly string[]): string {
  return '';
}
