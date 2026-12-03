import type { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import type { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import type { SessionFinished, SessionNotFound } from '../practice/errors';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { RepertoireNotFound } from '../repertoire/errors';
import { Result } from 'better-result';
import { dayOf, recordPractice } from '../practice/daily-activity';
import { answerPrompt, type PracticeEffect, type RandomSource } from '../practice/practice-engine';
import type { ReviewOutcome } from '../practice/review-log';
import { newSrsCard, reviewSrsCard, type SrsCard } from '../practice/srs-card';
import type { PracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Clock } from '../../infrastructure/shared/clock';
import type { TransactionScope, Transactor } from '../../infrastructure/shared/transactor';
import { findOpenSession } from '../practice/practice-session-lookup';
import type { PracticeScopeLoader } from './practice-scope-loader';
import { practiceStepOf } from '../practice/practice-step-of';
import { settle } from '../practice/session-settlement';

export type AnswerPracticeError = SessionNotFound | SessionFinished | RepertoireNotFound;

export interface PracticeAnswerer {
  /**
   * Plays a move at the current prompt. Correct moves are logged; the first one per move in a session is graded (FSRS) and counted in today's activity;
   * wrong ones are logged and the same position is asked again. Answers to one session are applied one at a time, each
   * against the state the previous one saved.
   */
  answer(sessionId: PracticeSessionId, uci: string): Promise<Result<PracticeStep, AnswerPracticeError>>;
}

interface Effects {
  readonly sessionId: PracticeSessionId;
  readonly trx: TransactionScope;
  readonly now: Date;
}

export function createPracticeAnswerer(deps: {
  readonly scopes: PracticeScopeLoader;
  readonly sessions: PracticeSessionRepository;
  readonly transactor: Transactor;
  readonly openingBook: OpeningBook;
  readonly clock: Clock;
  readonly random: RandomSource;
}): PracticeAnswerer {
  return {
    answer: (sessionId, uci) =>
      Result.gen(async function* () {
        const found = yield* await findOpenSession(deps.sessions, sessionId);
        const scope = yield* await deps.scopes.load(found.state.repertoireId);
        // Re-read the session and grade inside one transaction, so a concurrent answer waits and sees this one's result.
        const updated = yield* await deps.transactor.run(async (trx) =>
          Result.gen(async function* () {
            const session = yield* await findOpenSession(trx.sessions, sessionId);
            const now = deps.clock.now();
            const outcome = answerPrompt(session.state, uci, scope.graphs, deps.random);
            const cards = await applyEffects(outcome.effects, scope.cards, { sessionId, trx, now });
            const settled = settle(session, outcome.state, { ...scope, cards }, now);
            await trx.sessions.save(settled);
            return Result.ok(settled);
          }),
        );
        return Result.ok(practiceStepOf(updated, deps.openingBook));
      }),
  };
}

/** Persists grades, logs and daily activity; returns the cards as they are after grading. */
async function applyEffects(
  effects: readonly PracticeEffect[],
  cards: ReadonlyMap<string, SrsCard>,
  context: Effects,
): Promise<ReadonlyMap<string, SrsCard>> {
  const updated = new Map(cards);
  for (const effect of effects) {
    if (effect.kind === 'mistake') {
      await log(context, effect.moveId, 'wrong');
      continue;
    }
    await log(context, effect.moveId, effect.outcome);
    // Only the session's first answer schedules the card: a clean retry minutes after a failure must not erase it.
    if (!effect.firstInSession) continue;
    const card = reviewSrsCard(
      (await context.trx.cards.findByMoveId(effect.moveId)) ?? newSrsCard(effect.moveId, context.now),
      effect.grade,
      context.now,
    );
    updated.set(card.moveId, card);
    await context.trx.cards.save(card);
    await countPracticed(context);
  }
  return updated;
}

async function log(context: Effects, moveId: RepertoireMoveId, outcome: ReviewOutcome): Promise<void> {
  await context.trx.logs.insert({
    moveId,
    sessionId: context.sessionId,
    outcome,
    reviewedAt: context.now.toISOString(),
  });
}

async function countPracticed(context: Effects): Promise<void> {
  const date = dayOf(context.now);
  await context.trx.activity.save(recordPractice(await context.trx.activity.find(date), date, 1));
}
