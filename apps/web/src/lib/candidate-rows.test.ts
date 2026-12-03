import { describe, expect, it } from 'vitest';
import { candidateOpeningLabel, visibleRows } from './candidate-rows';

describe('candidateOpeningLabel', () => {
  it('should drop the opening family the position already shows', () => {
    expect([
      candidateOpeningLabel('Sicilian Defense: Alapin Variation', 'Sicilian Defense'),
      candidateOpeningLabel('Italian Game: Two Knights Defense', 'Italian Game: Giuoco Piano'),
      candidateOpeningLabel('Sicilian Defense', 'Sicilian Defense'),
      candidateOpeningLabel('French Defense', "King's Pawn Game"),
      candidateOpeningLabel(undefined, 'French Defense'),
    ]).toEqual(['Alapin Variation', 'Two Knights Defense', undefined, 'French Defense', undefined]);
  });
});

describe('visibleRows', () => {
  it('should cut rows until expanded', () => {
    expect([visibleRows([1, 2, 3], false, 2), visibleRows([1, 2, 3], true, 2)]).toEqual([
      { shown: [1, 2], hidden: 1 },
      { shown: [1, 2, 3], hidden: 0 },
    ]);
  });
});
