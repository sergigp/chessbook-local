import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';

/** A multi-PV cloud answer: the position's evaluation and the evaluations after each PV's first move. */
export interface CloudEvaluations {
  readonly position: Evaluation;
  readonly children: ReadonlyMap<Epd, Evaluation>;
}
