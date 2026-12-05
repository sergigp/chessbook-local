import type { Epd } from '@chessbook/domain/chess/epd';
import { playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { LineEnd } from '@chessbook/domain/explorer/line-end';
import type { SideAssessment } from '@chessbook/domain/explorer/position-assessment';
import { moveLabel } from './move-notation';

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
  const sign = side === 'white' ? 1 : -1;
  if (evaluation.mate !== undefined) return `#${sign * evaluation.mate}`;
  const pawns = (sign * (evaluation.cp ?? 0)) / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/** Advice at the winning position itself; undefined when the line end carries no assessment. */
export function lineEndAdvice(lineEnd: LineEnd, side: Side, epd: Epd): LineEndAdvice | undefined {
  const { assessment, evaluation } = lineEnd;
  if (!assessment) return undefined;
  return {
    title: `You're winning (${formatAdvantage(evaluation, side)}): this line can end here`,
    bestMove: evaluation.bestUci && playUci(epd, evaluation.bestUci)?.san,
    material: assessment.material,
    sections: [...sideSections('Your', assessment.mine), ...sideSections('Their', assessment.theirs)].filter(
      (section) => section.items.length > 0,
    ),
  };
}

/** `This line ended after 3.Nxe5 (+1.8). Moves from here are optional.` (`at the start position` for ply 0). */
export function lineEndedNote(lineEnd: LineEnd, side: Side, sans: readonly string[]): string {
  const last = lineEnd.ply > 0 ? sans[lineEnd.ply - 1] : undefined;
  const where = last === undefined ? 'at the start position' : `after ${moveLabel(lineEnd.ply - 1, last)}`;
  return `This line ended ${where} (${formatAdvantage(lineEnd.evaluation, side)}). Moves from here are optional.`;
}

function sideSections(owner: 'Your' | 'Their', assessment: SideAssessment): LineEndSection[] {
  return [
    { title: `${owner} strengths`, items: assessment.strengths },
    { title: `${owner} weaknesses`, items: assessment.weaknesses },
  ];
}
