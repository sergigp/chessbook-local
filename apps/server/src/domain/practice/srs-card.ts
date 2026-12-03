import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { z } from 'zod';
import type { SrsGrade } from './srs-grade';
import { createEmptyCard, fsrs, Rating, type Card, type Grade, State } from 'ts-fsrs';

/** Spaced-repetition state of one own repertoire move. A move without a stored card is new and due now. */
export const SrsCard = z.object({
  moveId: RepertoireMoveId,
  /** ts-fsrs State: 0 New, 1 Learning, 2 Review, 3 Relearning */
  state: z.enum(State),
  stability: z.number(),
  difficulty: z.number(),
  dueAt: z.iso.datetime(),
  lastReviewAt: z.iso.datetime().optional(),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  learningSteps: z.number().int().min(0),
  scheduledDays: z.number().int().min(0),
});
export type SrsCard = z.infer<typeof SrsCard>;

export const DESIRED_RETENTION = 0.9;

/** No intra-day learning steps: a failed move is re-asked within the session instead (as chessbook does). */
const scheduler = fsrs({ request_retention: DESIRED_RETENTION, enable_short_term: false });

export function newSrsCard(moveId: RepertoireMoveId, now: Date): SrsCard {
  return fromFsrsCard(moveId, createEmptyCard(now));
}

export function isDue(card: SrsCard | undefined, now: Date): boolean {
  return card === undefined || new Date(card.dueAt) <= now;
}

/** Schedules the next review of a card after grading it. */
export function reviewSrsCard(card: SrsCard, grade: SrsGrade, now: Date): SrsCard {
  return fromFsrsCard(card.moveId, scheduler.next(toFsrsCard(card), now, toRating(grade)).card);
}

/** Probability of recalling the move now, 0 for never-reviewed cards. */
export function retrievability(card: SrsCard | undefined, now: Date): number {
  if (card === undefined || card.reps === 0) return 0;
  return scheduler.retrievability(toFsrsCard(card), now);
}

/** Memory stability (days at 90% retention) at which a move counts as fully mastered. */
export const MASTERY_STABILITY_DAYS = 30;

/**
 * Mastery of one move, 0..1: FSRS stability relative to MASTERY_STABILITY_DAYS, capped at 1, 0 when never reviewed.
 * Unlike `retrievability` (≈1 right after any review) it only grows as the memory consolidates over reviews.
 */
export function cardMastery(card: SrsCard | undefined, _now: Date): number {
  if (card === undefined || card.reps === 0) return 0;
  return Math.min(1, card.stability / MASTERY_STABILITY_DAYS);
}

export function toFsrsCard(card: SrsCard): Card {
  return {
    due: new Date(card.dueAt),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduledDays,
    learning_steps: card.learningSteps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.lastReviewAt ? new Date(card.lastReviewAt) : undefined,
  };
}

export function fromFsrsCard(moveId: RepertoireMoveId, card: Card): SrsCard {
  return {
    moveId,
    state: card.state,
    stability: card.stability,
    difficulty: card.difficulty,
    dueAt: card.due.toISOString(),
    lastReviewAt: card.last_review?.toISOString(),
    reps: card.reps,
    lapses: card.lapses,
    learningSteps: card.learning_steps,
    scheduledDays: card.scheduled_days,
  };
}

function toRating(grade: SrsGrade): Grade {
  switch (grade) {
    case 'again':
      return Rating.Again;
    case 'hard':
      return Rating.Hard;
    case 'good':
      return Rating.Good;
    default: {
      const never: never = grade;
      return never;
    }
  }
}
