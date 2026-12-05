import { describe, expect, it } from 'vitest';
import { toWinningThreshold, WINNING_THRESHOLD_OPTIONS } from './winning-threshold';

describe('winning threshold options', () => {
  it('should label each winning threshold and parse it back', () => {
    expect({
      options: WINNING_THRESHOLD_OPTIONS,
      parsed: WINNING_THRESHOLD_OPTIONS.map((option) => toWinningThreshold(option.id)),
    }).toEqual({
      options: [
        { id: '1', label: '+1.0' },
        { id: '1.5', label: '+1.5' },
        { id: '2', label: '+2.0' },
        { id: '2.5', label: '+2.5' },
        { id: '3', label: '+3.0' },
      ],
      parsed: [1, 1.5, 2, 2.5, 3],
    });
  });
});
