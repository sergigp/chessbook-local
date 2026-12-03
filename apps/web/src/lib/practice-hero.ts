import { formatDueIn } from './due-in';
import { plural } from './plural';

/** What the home screen's practice hero says. */
export interface PracticeHeroCopy {
  readonly headline: string;
  readonly detail: string;
}

/** Moves due first, then an empty repertoire, then when the next review is due. */
export function practiceHeroCopy(
  due: number,
  savedTotal: number,
  nextDueAt: string | undefined,
  now: Date,
): PracticeHeroCopy {
  if (due > 0) {
    return {
      headline: `${plural(due, 'move')} to practice`,
      detail: 'Keep your repertoire fresh: play each move from memory before it fades.',
    };
  }
  if (savedTotal === 0) {
    return {
      headline: 'Build your first lines',
      detail: 'Add moves to a repertoire and they will show up here for practice.',
    };
  }
  const nextDue = formatDueIn(nextDueAt, now);
  return { headline: 'All caught up', detail: nextDue ? `Next review due ${nextDue}.` : 'Nothing is due right now.' };
}
