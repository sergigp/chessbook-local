import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { isDue, retrievability, type SrsCard } from '../practice/srs-card';
import { moveKey } from './repertoire-analysis';

export interface RepertoireProgress {
  /** 0..1 */
  readonly mastery: number;
  /** enabled own moves */
  readonly savedCount: number;
  readonly autofilledCount: number;
  readonly dueCount: number;
  readonly nextDueAt?: string | undefined;
}

/**
 * Mastery = Σ incidence × retrievability / Σ incidence over enabled own moves (unweighted mean when no incidence is
 * known). Due = enabled own moves with no card or a due card; next due = earliest future due date.
 */
export function repertoireProgress(
  moves: readonly RepertoireMove[],
  cards: readonly SrsCard[],
  moveIncidence: Readonly<Record<string, number>>,
  now: Date,
): RepertoireProgress {
  const cardOf = new Map(cards.map((card) => [card.moveId, card]));
  const own = moves.filter((move) => move.mine && !move.disabled);
  const weighted = own.map((move) => ({
    weight: moveIncidence[moveKey(move.epd, move.uci)] ?? 0,
    recall: retrievability(cardOf.get(move.id), now),
  }));
  const futureDue = own
    .map((move) => cardOf.get(move.id)?.dueAt)
    .filter((dueAt) => dueAt !== undefined && new Date(dueAt) > now)
    .toSorted();
  return {
    mastery: mastery(weighted),
    savedCount: own.length,
    autofilledCount: moves.filter((move) => move.source === 'autofill').length,
    dueCount: own.filter((move) => isDue(cardOf.get(move.id), now)).length,
    nextDueAt: futureDue[0],
  };
}

function mastery(moves: readonly { weight: number; recall: number }[]): number {
  if (moves.length === 0) return 0;
  const totalWeight = moves.reduce((sum, move) => sum + move.weight, 0);
  if (totalWeight === 0) return moves.reduce((sum, move) => sum + move.recall, 0) / moves.length;
  return moves.reduce((sum, move) => sum + move.weight * move.recall, 0) / totalWeight;
}
