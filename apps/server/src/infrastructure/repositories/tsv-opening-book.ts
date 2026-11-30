import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { playSan } from '@chessbook/domain/chess/position';

export interface OpeningName {
  readonly eco: string;
  readonly name: string;
}

/** Opening names from lichess-org/chess-openings, keyed by EPD. */
export interface OpeningBook {
  lookup(epd: Epd): OpeningName | undefined;
  /** Name of the deepest named position among `epds` (positions along a line, in order). */
  nameAlong(epds: readonly Epd[]): OpeningName | undefined;
}

/** Default location of the vendored TSVs (a.tsv … e.tsv). */
export const OPENINGS_DIRECTORY = resolve(import.meta.dirname, '../../../assets/openings');

/**
 * Loads every `*.tsv` (columns eco, name, pgn) of `directory`, playing each line's moves to key the name by the EPD
 * it reaches. When several lines reach the same position the first one listed wins.
 */
export async function loadTsvOpeningBook(directory: string = OPENINGS_DIRECTORY): Promise<OpeningBook> {
  const files = (await readdir(directory)).filter((file) => file.endsWith('.tsv')).toSorted();
  const contents = await Promise.all(files.map((file) => readFile(resolve(directory, file), 'utf8')));
  const names = new Map<string, OpeningName>();
  contents
    .flatMap((content) => content.split('\n').slice(1))
    .flatMap(parseRow)
    .forEach(({ epd, opening }) => {
      if (!names.has(epd)) names.set(epd, opening);
    });
  return {
    lookup: (epd) => names.get(epd),
    nameAlong: (epds) =>
      epds
        .toReversed()
        .map((epd) => names.get(epd))
        .find((name) => name !== undefined),
  };
}

function parseRow(row: string): { epd: Epd; opening: OpeningName }[] {
  const [eco, name, pgn] = row.split('\t');
  if (!eco || !name || !pgn) return [];
  const epd = epdAfterSans(sansOf(pgn));
  return epd ? [{ epd, opening: { eco, name } }] : [];
}

function sansOf(pgn: string): string[] {
  return pgn
    .trim()
    .split(/\s+/)
    .filter((token) => !/^\d+\.+$/.test(token));
}

function epdAfterSans(sans: readonly string[]): Epd | undefined {
  return sans.reduce<Epd | undefined>((epd, san) => epd && playSan(epd, san)?.epdAfter, START_EPD);
}
