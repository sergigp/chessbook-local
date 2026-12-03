import { summarise } from './practice-engine';
import { finishPracticeSession, withState, type PracticeSession, type PracticeState } from './practice-session';
import type { PracticeScope } from './practice-scope';

/** Applies a new engine state; a session that just ran out of prompts is finished with its summary. */
export function settle(
  session: PracticeSession,
  state: PracticeState,
  scope: Pick<PracticeScope, 'graphs' | 'cards'>,
  now: Date,
): PracticeSession {
  const updated = withState(session, state);
  if (state.prompt || session.finishedAt) return updated;
  return finishPracticeSession(updated, summarise(state, scope.graphs, scope.cards, now), now);
}
