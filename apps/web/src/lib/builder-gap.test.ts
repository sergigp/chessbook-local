import { describe, expect, it } from 'vitest';
import { autofillTarget, gapCallout, isPositionNeeded } from './builder-gap';

describe('isPositionNeeded', () => {
  it('should need a move when reached at least as often as the threshold or when either is unknown', () => {
    expect([
      isPositionNeeded(0.02, 0.01),
      isPositionNeeded(0.01, 0.01),
      isPositionNeeded(0.005, 0.01),
      isPositionNeeded(undefined, 0.01),
      isPositionNeeded(0.005, undefined),
    ]).toEqual([true, true, false, true, true]);
  });
});

describe('gapCallout', () => {
  it('should offer autofill only for a needed position', () => {
    expect([gapCallout(true), gapCallout(false)]).toEqual([
      {
        title: 'This position is a gap',
        text: 'Choose a move below, play one on the board, or let autofill pick one for you.',
        autofill: true,
      },
      {
        title: 'No move saved here',
        text: 'This position is rare at your coverage depth, so it is optional.',
        autofill: false,
      },
    ]);
  });
});

describe('autofillTarget', () => {
  it('should name the line autofill starts after', () => {
    expect([autofillTarget(['e4', 'e5']), autofillTarget([])]).toEqual(['after 1.e4 e5', 'from the start']);
  });
});
