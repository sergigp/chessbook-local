/** `http(s)://[www.]lichess.org/study/{studyId}[/{chapterId}]` (8 alphanumerics each), optional `/`, query or fragment. */
export const LICHESS_STUDY_URL =
  /^https?:\/\/(?:www\.)?lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?\/?(?:[?#].*)?$/;

/** Whether the trimmed `url` is a Lichess study or chapter URL the import endpoint accepts. */
export function isLichessStudyUrl(url: string): boolean {
  return LICHESS_STUDY_URL.test(url.trim());
}
