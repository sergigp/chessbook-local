import { LICHESS_STUDY_URL as STUDY_URL } from '@chessbook/domain/repertoire/lichess-study-url';
import { z } from 'zod';

/** A Lichess study (or one of its chapters), parsed from `https://lichess.org/study/{studyId}[/{chapterId}]`. */
export const LichessStudy = z
  .string()
  .trim()
  .regex(STUDY_URL, 'Invalid Lichess study URL')
  .transform((url) => {
    const [, studyId = '', chapterId] = STUDY_URL.exec(url) ?? [];
    return { url, studyId, chapterId };
  })
  .brand('LichessStudy');
export type LichessStudy = z.infer<typeof LichessStudy>;
