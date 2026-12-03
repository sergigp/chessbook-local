import { formatSanLine, moveLabel } from './move-notation';
import { formatIncidence } from './percent';

/** The builder panel's title: what to decide at this position, for my turn or the opponent's. */
export function builderTitle(myTurn: boolean, lastSan: string | undefined, lastIndex: number): string {
  if (myTurn) return lastSan ? `Choose a response to ${moveLabel(lastIndex, lastSan)}` : 'Choose your first move';
  return lastSan
    ? `What will your opponent play after ${moveLabel(lastIndex, lastSan)}?`
    : 'Which first move do you want to prepare against?';
}

/** The builder panel's subtitle: how often I reach the position, else its opening, else its moves. */
export function builderSubtitle(
  incidence: number | undefined,
  openingName: string | undefined,
  sans: readonly string[],
): string {
  if (incidence !== undefined) return `You reach this position in ${formatIncidence(incidence)} of games`;
  return openingName ?? formatSanLine(sans);
}
