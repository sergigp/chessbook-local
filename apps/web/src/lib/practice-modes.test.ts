import { describe, expect, it } from 'vitest';
import { linesMode, practiceModeChoice, practiceModeFor, practiceModeHelp } from './practice-modes';

describe('practiceModeChoice', () => {
  it('should group both lines modes under lines', () => {
    expect([
      practiceModeChoice('individual'),
      practiceModeChoice('lines-every-time'),
      practiceModeChoice('lines-once-per-session'),
    ]).toEqual(['individual', 'lines', 'lines']);
  });
});

describe('practiceModeFor', () => {
  it('should start lines asked every time', () => {
    expect([practiceModeFor('individual'), practiceModeFor('lines')]).toEqual(['individual', 'lines-every-time']);
  });
});

describe('linesMode', () => {
  it('should ask once per session only if the toggle is on', () => {
    expect([linesMode(true), linesMode(false)]).toEqual(['lines-once-per-session', 'lines-every-time']);
  });
});

describe('practiceModeHelp', () => {
  it('should explain how each mode plays', () => {
    expect([
      practiceModeHelp('individual'),
      practiceModeHelp('lines-every-time'),
      practiceModeHelp('lines-once-per-session'),
    ]).toEqual([
      'Jump straight to each due move and answer it.',
      'Play every move of a line from move one, like in a game.',
      'Play every move of a line from move one, like in a game.',
    ]);
  });
});
