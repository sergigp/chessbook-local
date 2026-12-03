import { describe, expect, it } from 'vitest';
import { Username } from '@chessbook/domain/settings/username';
import {
  gamesImportButtonLabel,
  gamesSourceOptions,
  importErrorNotice,
  importProblemsSummary,
  importResultSummary,
  minGamesDescription,
  repertoireSideName,
} from './import-copy';

describe('repertoireSideName', () => {
  it('should name the repertoire side, or my side until it loads', () => {
    expect([repertoireSideName('white'), repertoireSideName('black'), repertoireSideName(undefined)]).toEqual([
      'White',
      'Black',
      'your side',
    ]);
  });
});

describe('gamesSourceOptions', () => {
  it('should offer both sites, then each site I have a username on', () => {
    expect([
      gamesSourceOptions({ lichessUsername: Username.parse('magnus'), chesscomUsername: Username.parse('hikaru') }),
      gamesSourceOptions({ lichessUsername: Username.parse('magnus') }),
      gamesSourceOptions({ chesscomUsername: Username.parse('hikaru') }),
      gamesSourceOptions({}),
    ]).toEqual([
      [
        { id: 'all', label: 'Both' },
        { id: 'lichess', label: 'Lichess (magnus)' },
        { id: 'chesscom', label: 'Chess.com (hikaru)' },
      ],
      [
        { id: 'all', label: 'Both' },
        { id: 'lichess', label: 'Lichess (magnus)' },
      ],
      [
        { id: 'all', label: 'Both' },
        { id: 'chesscom', label: 'Chess.com (hikaru)' },
      ],
      [{ id: 'all', label: 'Both' }],
    ]);
  });
});

describe('minGamesDescription', () => {
  it('should count the minimum games', () => {
    expect([minGamesDescription(1), minGamesDescription(3)]).toEqual([
      'Only moves you or your opponents played in at least 1 game',
      'Only moves you or your opponents played in at least 3 games',
    ]);
  });
});

describe('gamesImportButtonLabel', () => {
  it('should say what the import from my games is doing', () => {
    expect([
      gamesImportButtonLabel('syncing'),
      gamesImportButtonLabel('building'),
      gamesImportButtonLabel(undefined),
    ]).toEqual(['Fetching your games…', 'Building your repertoire…', 'Import from my games']);
  });
});

describe('importResultSummary', () => {
  it('should summarise a PGN import', () => {
    expect(
      importResultSummary({
        kind: 'pgn',
        report: { gamesRead: 2, movesAdded: 4, conflicts: 1, errors: ['Game 2: illegal move'] },
      }),
    ).toEqual({
      added: 4,
      title: '4 moves added',
      stats: [
        { label: 'Games read', value: 2 },
        { label: 'Moves added', value: 4 },
        { label: 'Alternatives kept', value: 1 },
      ],
      errors: ['Game 2: illegal move'],
    });
  });

  it('should summarise an import from my games', () => {
    expect(
      importResultSummary({
        kind: 'games',
        sync: { fetched: 20, added: 12, mistakes: 0, gaps: 0, errors: ['Chess.com is down'] },
        delta: { added: 1, removed: 0 },
      }),
    ).toEqual({
      added: 1,
      title: '1 move added',
      stats: [
        { label: 'New games fetched', value: 12 },
        { label: 'Moves added', value: 1 },
      ],
      errors: ['Chess.com is down'],
    });
  });

  it('should say no new moves if nothing was added', () => {
    expect(
      importResultSummary({ kind: 'pgn', report: { gamesRead: 1, movesAdded: 0, conflicts: 0, errors: [] } }),
    ).toEqual({
      added: 0,
      title: 'No new moves',
      stats: [
        { label: 'Games read', value: 1 },
        { label: 'Moves added', value: 0 },
        { label: 'Alternatives kept', value: 0 },
      ],
      errors: [],
    });
  });
});

describe('importProblemsSummary', () => {
  it('should count the problems', () => {
    expect([importProblemsSummary(1), importProblemsSummary(2)]).toEqual([
      '1 problem while importing',
      '2 problems while importing',
    ]);
  });
});

describe('importErrorNotice', () => {
  it('should advise on a study Lichess did not return', () => {
    expect(importErrorNotice({ status: 502, message: 'Bad gateway' }, 'study')).toEqual({
      message: 'Lichess did not return this study. Check the URL and that the study is public or unlisted.',
      offerSettings: false,
    });
  });

  it('should offer the settings if a username is missing', () => {
    expect(importErrorNotice({ status: 422, message: 'No Lichess username set' }, 'games')).toEqual({
      message: 'No Lichess username set',
      offerSettings: true,
    });
  });

  it('should show the error as is otherwise', () => {
    expect([
      importErrorNotice({ status: 502, message: 'Bad gateway' }, 'games'),
      importErrorNotice({ status: 422, message: 'Invalid PGN' }, 'pgn'),
      importErrorNotice({ message: 'Failed to fetch' }, 'study'),
    ]).toEqual([
      { message: 'Bad gateway', offerSettings: false },
      { message: 'Invalid PGN', offerSettings: false },
      { message: 'Failed to fetch', offerSettings: false },
    ]);
  });
});
