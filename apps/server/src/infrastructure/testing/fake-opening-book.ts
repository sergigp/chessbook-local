import type { OpeningBook, OpeningName } from '../repositories/tsv-opening-book';

export function fakeOpeningBook(seed: Record<string, OpeningName> = {}): OpeningBook {
  const names = new Map(Object.entries(seed));
  return {
    lookup: (epd) => names.get(epd),
    nameAlong: (epds) =>
      epds
        .toReversed()
        .map((epd) => names.get(epd))
        .find((name) => name !== undefined),
  };
}
