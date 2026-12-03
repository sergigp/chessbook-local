import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import fc from 'fast-check';
import { cardMastery, isDue, newSrsCard, retrievability, reviewSrsCard, type SrsCard } from './srs-card';
import type { SrsGrade } from './srs-grade';

const START = new Date('2026-01-01T09:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RUNS = { numRuns: 200 };

describe('srs card properties', () => {
  it('should never schedule a review before the time it was graded', () => {
    fc.assert(
      fc.property(reviewedCard(), grade(), delay(), ({ card, at }, graded, wait) => {
        const now = new Date(at.getTime() + wait);

        const next = reviewSrsCard(card, graded, now);

        expect(Date.parse(next.dueAt)).toBeGreaterThanOrEqual(now.getTime());
        expect(next.scheduledDays).toBeGreaterThanOrEqual(0);
        expect(next.lastReviewAt).toEqual(now.toISOString());
      }),
      RUNS,
    );
  });

  it('should never schedule a better grade earlier than a worse one', () => {
    fc.assert(
      fc.property(reviewedCard(), delay(), ({ card, at }, wait) => {
        const now = new Date(at.getTime() + wait);

        const [again, hard, good] = (['again', 'hard', 'good'] as const).map((graded) =>
          Date.parse(reviewSrsCard(card, graded, now).dueAt),
        );

        expect(hard).toBeGreaterThanOrEqual(again!);
        expect(good).toBeGreaterThanOrEqual(hard!);
      }),
      RUNS,
    );
  });

  it('should never schedule earlier when the same review happens later', () => {
    fc.assert(
      fc.property(reviewedCard(), grade(), delay(), delay(), ({ card, at }, graded, first, extra) => {
        const sooner = new Date(at.getTime() + first);
        const later = new Date(sooner.getTime() + extra);

        const dueSooner = Date.parse(reviewSrsCard(card, graded, sooner).dueAt);
        const dueLater = Date.parse(reviewSrsCard(card, graded, later).dueAt);

        expect(dueLater).toBeGreaterThanOrEqual(dueSooner);
      }),
      RUNS,
    );
  });

  it('should count every review and every lapse of a learned card', () => {
    fc.assert(
      fc.property(reviewedCard(), grade(), delay(), ({ card, at }, graded, wait) => {
        const next = reviewSrsCard(card, graded, new Date(at.getTime() + wait));

        const lapsed = graded === 'again' && card.state === REVIEW_STATE;
        expect({ reps: next.reps, lapses: next.lapses }).toEqual({
          reps: card.reps + 1,
          lapses: card.lapses + (lapsed ? 1 : 0),
        });
      }),
      RUNS,
    );
  });

  it('should keep memory state finite, positive and within bounds', () => {
    fc.assert(
      fc.property(reviewedCard(), delay(), ({ card, at }, wait) => {
        const now = new Date(at.getTime() + wait);

        expect(Number.isFinite(card.stability) && card.stability > 0).toBe(true);
        expect(card.difficulty).toBeGreaterThanOrEqual(1);
        expect(card.difficulty).toBeLessThanOrEqual(10);
        expect(retrievability(card, now)).toBeGreaterThanOrEqual(0);
        expect(retrievability(card, now)).toBeLessThanOrEqual(1);
        expect(cardMastery(card, now)).toBeGreaterThanOrEqual(0);
        expect(cardMastery(card, now)).toBeLessThanOrEqual(1);
      }),
      RUNS,
    );
  });

  it('should be due exactly from its due date on', () => {
    fc.assert(
      fc.property(reviewedCard(), fc.integer({ min: 1, max: 365 * DAY_MS }), ({ card }, offset) => {
        const due = new Date(card.dueAt);

        expect({
          before: isDue(card, new Date(due.getTime() - offset)),
          at: isDue(card, due),
          after: isDue(card, new Date(due.getTime() + offset)),
        }).toEqual({ before: false, at: true, after: true });
      }),
      RUNS,
    );
  });

  it('should treat a missing card as due and not yet learned', () => {
    fc.assert(
      fc.property(delay(), (wait) => {
        const now = new Date(START.getTime() + wait);

        expect({
          due: isDue(undefined, now),
          mastery: cardMastery(undefined, now),
          recall: retrievability(undefined, now),
        }).toEqual({
          due: true,
          mastery: 0,
          recall: 0,
        });
      }),
    );
  });
});

/** ts-fsrs State.Review */
const REVIEW_STATE = 2;

function grade(): fc.Arbitrary<SrsGrade> {
  return fc.constantFrom<SrsGrade>('again', 'hard', 'good');
}

/** From no wait at all to a year. */
function delay(): fc.Arbitrary<number> {
  return fc.integer({ min: 0, max: 365 * DAY_MS });
}

/** A card after a random history of graded reviews, and when its last review happened. */
function reviewedCard(): fc.Arbitrary<{ card: SrsCard; at: Date }> {
  return fc.array(fc.tuple(grade(), delay()), { minLength: 1, maxLength: 8 }).map((history) =>
    history.reduce(
      ({ card, at }, [graded, wait]) => {
        const now = new Date(at.getTime() + wait);
        return { card: reviewSrsCard(card, graded, now), at: now };
      },
      { card: newSrsCard(RepertoireMoveId.parse('move-1'), START), at: START },
    ),
  );
}
