import { z } from 'zod';

const STUDY_URL = /^https?:\/\/(?:www\.)?lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?\/?(?:[?#].*)?$/;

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
