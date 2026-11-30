import { createEmptyCard, fsrs, type Card, type State } from 'ts-fsrs';

/** Spaced-repetition state of one own repertoire move. A move without a stored card is new and due now. */
export interface SrsCard {
  readonly moveId: string;
  /** ts-fsrs State: 0 New, 1 Learning, 2 Review, 3 Relearning */
  readonly state: number;
  readonly stability: number;
  readonly difficulty: number;
  readonly dueAt: string;
  readonly lastReviewAt?: string | undefined;
  readonly reps: number;
  readonly lapses: number;
  readonly learningSteps: number;
  readonly scheduledDays: number;
}

export const DESIRED_RETENTION = 0.9;

const scheduler = fsrs({ request_retention: DESIRED_RETENTION });

export function newSrsCard(moveId: string, now: Date): SrsCard {
  return fromFsrsCard(moveId, createEmptyCard(now));
}

export function isDue(card: SrsCard | undefined, now: Date): boolean {
  return card === undefined || new Date(card.dueAt) <= now;
}

/** Probability of recalling the move now, 0 for never-reviewed cards. */
export function retrievability(card: SrsCard | undefined, now: Date): number {
  if (card === undefined || card.reps === 0) return 0;
  return scheduler.retrievability(toFsrsCard(card), now);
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
    state: card.state as State,
    last_review: card.lastReviewAt ? new Date(card.lastReviewAt) : undefined,
  };
}

export function fromFsrsCard(moveId: string, card: Card): SrsCard {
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
