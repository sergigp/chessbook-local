import type { LichessStudy } from '../../domain/pgn/lichess-study';

/** PGN export of Lichess studies. */
export interface StudyClient {
  /** PGN of every chapter of the study, or only of its chapter when given. Undefined when it does not exist. */
  fetchPgn(study: LichessStudy): Promise<string | undefined>;
}

export interface LichessStudyClientOptions {
  /** Sent as bearer token so private studies of the token owner are readable. */
  readonly token?: string | undefined;
  readonly baseUrl?: string | undefined;
  readonly fetch?: typeof fetch | undefined;
}

export function createLichessStudyClient(options: LichessStudyClientOptions = {}): StudyClient {
  const baseUrl = options.baseUrl ?? 'https://lichess.org';
  const doFetch = options.fetch ?? fetch;
  return {
    fetchPgn: async (study) => {
      const response = await doFetch(`${baseUrl}${studyPath(study)}`, { headers: headers(options.token) });
      if (response.status === 404 || response.status === 403) return undefined;
      if (!response.ok) throw new Error(`Lichess study export failed with status ${response.status}`);
      return response.text();
    },
  };
}

function studyPath(study: LichessStudy): string {
  const chapter = study.chapterId ? `/${study.chapterId}` : '';
  return `/api/study/${study.studyId}${chapter}.pgn`;
}

function headers(token: string | undefined): Record<string, string> {
  return token
    ? { accept: 'application/x-chess-pgn', authorization: `Bearer ${token}` }
    : { accept: 'application/x-chess-pgn' };
}
