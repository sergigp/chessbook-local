import type { StudyClient } from '../repositories/lichess-study-client';

/** Serves PGNs keyed by `studyId` or `studyId/chapterId`; unknown studies are not found. */
export function fakeStudyClient(studies: Record<string, string> = {}): StudyClient & { requests: string[] } {
  const requests: string[] = [];
  return {
    requests,
    fetchPgn: async (study) => {
      const key = study.chapterId ? `${study.studyId}/${study.chapterId}` : study.studyId;
      requests.push(key);
      return studies[key];
    },
  };
}
