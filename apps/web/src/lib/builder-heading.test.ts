import { describe, expect, it } from 'vitest';
import { builderSubtitle, builderTitle } from './builder-heading';

describe('builderTitle', () => {
  it('should ask for my move or the opponent reply to prepare against', () => {
    expect([
      builderTitle(true, 'e5', 1),
      builderTitle(true, undefined, -1),
      builderTitle(false, 'e4', 0),
      builderTitle(false, undefined, -1),
    ]).toEqual([
      'Choose a response to 1…e5',
      'Choose your first move',
      'What will your opponent play after 1.e4?',
      'Which first move do you want to prepare against?',
    ]);
  });
});

describe('builderSubtitle', () => {
  it('should show the incidence, else the opening, else the moves', () => {
    expect([
      builderSubtitle(0.46, 'Italian Game', ['e4', 'e5']),
      builderSubtitle(undefined, 'Italian Game', ['e4', 'e5']),
      builderSubtitle(undefined, undefined, ['e4', 'e5']),
      builderSubtitle(undefined, undefined, []),
    ]).toEqual(['You reach this position in 46% of games', 'Italian Game', '1.e4 e5', 'Starting position']);
  });
});
