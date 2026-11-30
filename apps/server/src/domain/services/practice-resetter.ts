import type { PracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import type { ReviewLogRepository } from '../../infrastructure/repositories/sqlite-review-log-repository';
import type { SrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';

export interface PracticeResetter {
  /** "Reset all learning": forgets every card, review log and session (daily activity and streak are kept). */
  reset(): Promise<void>;
}

export function createPracticeResetter(deps: {
  readonly cards: SrsCardRepository;
  readonly logs: ReviewLogRepository;
  readonly sessions: PracticeSessionRepository;
}): PracticeResetter {
  return {
    reset: async () => {
      await deps.logs.deleteAll();
      await deps.cards.deleteAll();
      await deps.sessions.deleteAll();
    },
  };
}
