/** The Lichess analysis board at a position (EPD, given move counters so Lichess accepts it as a FEN). */
export function lichessAnalysisUrl(epd: string): string {
  return `https://lichess.org/analysis/standard/${`${epd} 0 1`.replace(/ /g, '_')}`;
}
