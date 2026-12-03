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

/** Books already loaded, by directory: the book is immutable and parsing it plays ~3500 lines. */
const loadedBooks = new Map<string, Promise<OpeningBook>>();

/**
 * Loads every `*.tsv` (columns eco, name, pgn) of `directory`, playing each line's moves to key the name by the EPD
 * it reaches. When several lines reach the same position the first one listed wins. Loaded once per directory and
 * process; a failed load is retried on the next call.
 */
export function loadTsvOpeningBook(directory: string = OPENINGS_DIRECTORY): Promise<OpeningBook> {
  const loaded = loadedBooks.get(directory);
  if (loaded) return loaded;
  const loading = readOpeningBook(directory);
  loadedBooks.set(directory, loading);
  loading.catch(() => loadedBooks.delete(directory));
  return loading;
}

async function readOpeningBook(directory: string): Promise<OpeningBook> {
  const files = (await readdir(directory)).filter((file) => file.endsWith('.tsv')).toSorted();
  const contents = await Promise.all(files.map((file) => readFile(resolve(directory, file), 'utf8')));
  const names = new Map<string, OpeningName>();
  const positions = positionCache();
  contents
    .flatMap((content) => content.split('\n').slice(1))
    .flatMap((row) => parseRow(row, positions))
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

function parseRow(row: string, positions: PositionCache): { epd: Epd; opening: OpeningName }[] {
  const [eco, name, pgn] = row.split('\t');
  if (!eco || !name || !pgn) return [];
  const epd = positions.after(sansOf(pgn));
  return epd ? [{ epd, opening: { eco, name } }] : [];
}

function sansOf(pgn: string): string[] {
  return pgn
    .trim()
    .split(/\s+/)
    .filter((token) => !/^\d+\.+$/.test(token));
}

interface PositionCache {
  /** Position after playing `sans` from the start; undefined when a move is illegal. */
  after(sans: readonly string[]): Epd | undefined;
}

/** Lines share most of their moves: each prefix is played once and reused by the longer lines. */
function positionCache(): PositionCache {
  const reached = new Map<string, Epd | undefined>([['', START_EPD]]);
  const after = (sans: readonly string[]): Epd | undefined => {
    const key = sans.join(' ');
    if (reached.has(key)) return reached.get(key);
    const before = after(sans.slice(0, -1));
    const last = sans.at(-1);
    const epd = before && last ? playSan(before, last)?.epdAfter : undefined;
    reached.set(key, epd);
    return epd;
  };
  return { after };
}
