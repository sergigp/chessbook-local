import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { cardMastery, isDue, newSrsCard, retrievability, reviewSrsCard, type SrsCard } from './srs-card';

const NOW = new Date('2026-11-30T18:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

describe('isDue', () => {
  it.each<[string, SrsCard | undefined, boolean]>([
    ['a move without a card', undefined, true],
    [
      'a card due earlier',
      { ...newSrsCard(RepertoireMoveId.parse('m'), NOW), dueAt: '2026-11-29T18:00:00.000Z' },
      true,
    ],
    ['a card due right now', { ...newSrsCard(RepertoireMoveId.parse('m'), NOW), dueAt: NOW.toISOString() }, true],
    ['a card due later', { ...newSrsCard(RepertoireMoveId.parse('m'), NOW), dueAt: '2026-11-30T18:00:00.001Z' }, false],
  ])('should tell whether %s is due', (_, card, due) => {
    expect(isDue(card, NOW)).toEqual(due);
  });
});

describe('reviewSrsCard', () => {
  it('should schedule a good answer later than a hard one and a hard one later than a failed one', () => {
    const reviewed = reviewSrsCard(newSrsCard(RepertoireMoveId.parse('m'), NOW), 'good', NOW);
    const later = new Date(reviewed.dueAt);

    const [again, hard, good] = (['again', 'hard', 'good'] as const).map((grade) =>
      new Date(reviewSrsCard(reviewed, grade, later).dueAt).getTime(),
    );

    expect([reviewed.reps, (again ?? 0) < (hard ?? 0), (hard ?? 0) < (good ?? 0)]).toEqual([1, true, true]);
  });

  it('should count a lapse when a reviewed move is failed', () => {
    const reviewed = reviewSrsCard(newSrsCard(RepertoireMoveId.parse('m'), NOW), 'good', NOW);

    const failed = reviewSrsCard(reviewed, 'again', new Date(reviewed.dueAt));

    expect({ moveId: failed.moveId, reps: failed.reps, lapses: failed.lapses }).toEqual({
      moveId: 'm',
      reps: 2,
      lapses: 1,
    });
  });
});

describe('retrievability', () => {
  it('should be 0 for a move never reviewed', () => {
    expect([retrievability(undefined, NOW), retrievability(newSrsCard(RepertoireMoveId.parse('m'), NOW), NOW)]).toEqual(
      [0, 0],
    );
  });

  it('should start near 1 after a review and fade with time', () => {
    const reviewed = reviewSrsCard(newSrsCard(RepertoireMoveId.parse('m'), NOW), 'good', NOW);

    const fresh = retrievability(reviewed, NOW);
    const faded = retrievability(reviewed, new Date(NOW.getTime() + 30 * DAY_MS));

    expect([fresh > 0.99, faded > 0 && faded < fresh]).toEqual([true, true]);
  });
});

describe('cardMastery', () => {
  it.each<[string, SrsCard | undefined, number]>([
    ['a move without a card', undefined, 0],
    ['a card never reviewed', { ...newSrsCard(RepertoireMoveId.parse('m'), NOW), stability: 15 }, 0],
    [
      'a card half way to 30 days of stability',
      { ...newSrsCard(RepertoireMoveId.parse('m'), NOW), reps: 3, stability: 15 },
      0.5,
    ],
    [
      'a card past 30 days of stability',
      { ...newSrsCard(RepertoireMoveId.parse('m'), NOW), reps: 6, stability: 60 },
      1,
    ],
  ])('should give %s a mastery of %d', (_, card, mastery) => {
    expect(cardMastery(card, NOW)).toEqual(mastery);
  });
});
