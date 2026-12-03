import { describe, expect, it } from 'vitest';
import { practiceHeroCopy } from './practice-hero';

describe('practiceHeroCopy', () => {
  const now = new Date('2026-11-30T10:00:00.000Z');

  it('should ask to practice the due moves', () => {
    expect(practiceHeroCopy(3, 10, undefined, now)).toEqual({
      headline: '3 moves to practice',
      detail: 'Keep your repertoire fresh: play each move from memory before it fades.',
    });
  });

  it('should ask to build lines if the repertoires are empty', () => {
    expect(practiceHeroCopy(0, 0, undefined, now)).toEqual({
      headline: 'Build your first lines',
      detail: 'Add moves to a repertoire and they will show up here for practice.',
    });
  });

  it('should tell when the next review is due if all is caught up', () => {
    expect([practiceHeroCopy(0, 10, '2026-12-02T10:00:00.000Z', now), practiceHeroCopy(0, 10, undefined, now)]).toEqual(
      [
        { headline: 'All caught up', detail: 'Next review due in 2 days.' },
        { headline: 'All caught up', detail: 'Nothing is due right now.' },
      ],
    );
  });
});
