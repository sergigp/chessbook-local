import type { Uci } from '@chessbook/domain/chess/uci';
import { Hint } from '@chessbook/domain/practice/hint';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { api, unwrap } from '../../app/api-client';

export interface StartPracticeRequest {
  readonly repertoireId?: string;
  readonly mode?: PracticeMode;
  readonly all?: boolean;
}

/** The practice endpoints the session screen talks to (injected so tests can script them). */
export interface PracticeApi {
  start(request: StartPracticeRequest): Promise<PracticeStep>;
  resume(sessionId: string): Promise<PracticeStep>;
  answer(sessionId: string, uci: Uci): Promise<PracticeStep>;
  hint(sessionId: string): Promise<Hint>;
}

export const httpPracticeApi: PracticeApi = {
  start: async (request) =>
    PracticeStep.parse(
      await unwrap(
        api.api.practice.sessions.$post({
          json: { ...request, repertoireId: request.repertoireId as RepertoireId | undefined },
        }),
      ),
    ),
  resume: async (id) => PracticeStep.parse(await unwrap(api.api.practice.sessions[':id'].$get({ param: { id } }))),
  answer: async (id, uci) =>
    PracticeStep.parse(await unwrap(api.api.practice.sessions[':id'].answers.$post({ param: { id }, json: { uci } }))),
  hint: async (id) => Hint.parse(await unwrap(api.api.practice.sessions[':id'].hint.$post({ param: { id } }))),
};
