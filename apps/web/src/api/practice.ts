import type { Uci } from '@chessbook/domain/chess/uci';
import { Hint } from '@chessbook/domain/practice/hint';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import { PracticeOverview } from '@chessbook/domain/practice/practice-overview';
import { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { client, empty, parsed } from './http';

export interface StartPracticeRequest {
  readonly repertoireId?: RepertoireId | undefined;
  readonly mode?: PracticeMode | undefined;
  readonly all?: boolean | undefined;
}

export function getPracticeOverview(): Promise<PracticeOverview> {
  return parsed(client.api.practice.overview.$get(), PracticeOverview);
}

export function startPractice(request: StartPracticeRequest): Promise<PracticeStep> {
  return parsed(client.api.practice.sessions.$post({ json: request }), PracticeStep);
}

export function resumePractice(sessionId: string): Promise<PracticeStep> {
  return parsed(client.api.practice.sessions[':id'].$get({ param: { id: sessionId } }), PracticeStep);
}

export function answerPractice(sessionId: string, uci: Uci): Promise<PracticeStep> {
  return parsed(
    client.api.practice.sessions[':id'].answers.$post({ param: { id: sessionId }, json: { uci } }),
    PracticeStep,
  );
}

export function getPracticeHint(sessionId: string): Promise<Hint> {
  return parsed(client.api.practice.sessions[':id'].hint.$post({ param: { id: sessionId } }), Hint);
}

/** Forgets every practice result (mastery and due dates). */
export function resetPractice(): Promise<void> {
  return empty(client.api.practice.reset.$post());
}
