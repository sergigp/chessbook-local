import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { playLine, playSan } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { DEFAULT_SETTINGS, Settings } from '@chessbook/domain/settings/settings';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import type { Game } from '../../domain/games/game';
import { GameId } from '../../domain/games/game-id';
import { newSrsCard } from '../../domain/practice/srs-card';
import { createGamePerformanceReporter } from '../../domain/services/game-performance-reporter';
import { createGameRatingsDetector } from '../../domain/services/game-ratings-detector';
import { createGameRepertoireImporter } from '../../domain/services/game-repertoire-importer';
import { createGameReviewer } from '../../domain/services/game-reviewer';
import { createGameSynchronizer } from '../../domain/services/game-synchronizer';
import type { ImportedGame } from '../../domain/games/imported-game';
import type { GameSource } from '../../infrastructure/repositories/game-source';
import { createLichessGameSource } from '../../infrastructure/repositories/lichess-game-source';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import { createSqliteGameRepository } from '../../infrastructure/repositories/sqlite-game-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fixedClock } from '../../infrastructure/shared/clock';
import type { Database } from '../../infrastructure/shared/database';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { failingGameSource, fakeGameSource } from '../../infrastructure/testing/fake-game-source';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { gamesRouter } from './games';

const NOW = '2026-11-30T12:00:00.000Z';
const WHITE_REPERTOIRE = 'rep-white' as RepertoireId;
const BLACK_REPERTOIRE = 'rep-black' as RepertoireId;

describe('games routes', () => {
  it('should sync games from both sources', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'Me' }));
    const lichessGame = importedGame('lichess', 'a1', { white: 'me', black: 'rival' });
    const chesscomGame = importedGame('chesscom', 'b1', {
      white: 'rival',
      black: 'me',
      result: '0-1',
      playedAt: '2026-11-11T10:00:00.000Z',
    });
    const app = gamesApp(db, {
      sources: [fakeGameSource('lichess', [lichessGame]), fakeGameSource('chesscom', [chesscomGame])],
    });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 2, added: 2, mistakes: 0, gaps: 0, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([
      storedGame(chesscomGame, 'black'),
      storedGame(lichessGame, 'white'),
    ]);
  });

  it('should only add games newer than the latest stored one', async () => {
    const db = await testDatabase();
    const repository = createSqliteGameRepository(db);
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    const old = importedGame('chesscom', 'old', { playedAt: '2026-11-01T00:00:00.000Z' });
    const fresh = importedGame('chesscom', 'new', { playedAt: '2026-11-20T00:00:00.000Z' });
    await repository.insert([storedGame(old, 'white')]);
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [old, fresh])] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 0, gaps: 0, errors: [] },
    });
    expect(await repository.list()).toEqual([storedGame(fresh, 'white'), storedGame(old, 'white')]);
  });

  it('should catch up on a backlog larger than the per-sync cap without skipping games', async () => {
    const db = await testDatabase();
    const repository = createSqliteGameRepository(db);
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me' }));
    const old = importedGame('lichess', 'old', { playedAt: '2026-11-01T00:00:00.000Z' });
    await repository.insert([storedGame(old, 'white')]);
    const backlog = Array.from({ length: 250 }, (_, index) =>
      importedGame('lichess', `g${index}`, { playedAt: new Date(Date.UTC(2026, 10, 2, 0, index)).toISOString() }),
    ).toReversed();
    const app = gamesApp(db, { sources: [fakeGameSource('lichess', backlog)] });

    const first = await app.request('/sync', { method: 'POST' });
    const second = await app.request('/sync', { method: 'POST' });

    expect([await first.json(), await second.json()]).toEqual([
      { fetched: 200, added: 200, mistakes: 0, gaps: 0, errors: [] },
      { fetched: 50, added: 50, mistakes: 0, gaps: 0, errors: [] },
    ]);
    expect(await repository.list()).toHaveLength(251);
  });

  it('should sync all games of a new username older than the latest game of the previous username', async () => {
    const db = await testDatabase();
    const repository = createSqliteGameRepository(db);
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'New' }));
    const previous = importedGame('chesscom', 'previous', { white: 'old', playedAt: '2026-11-20T00:00:00.000Z' });
    const older = importedGame('chesscom', 'older', { white: 'new', playedAt: '2026-11-10T00:00:00.000Z' });
    await repository.insert([storedGame(previous, 'white')]);
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [older])] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 0, gaps: 0, errors: [] },
    });
  });

  it('should ignore games of a previous username in review, performance and import', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'new' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const previous = (id: string): Game => ({
      ...storedGame(importedGame('chesscom', id, { white: 'old', sans: ['e4', 'e5', 'Bc4'] }), 'white'),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'mistake', ply: 2, expectedUci: 'g1f3' as Uci },
    });
    await createSqliteGameRepository(db).insert([previous('1'), previous('2'), previous('3')]);
    const app = gamesApp(db, {});

    const review = await app.request('/review');
    const performance = await app.request('/performance');
    const imported = await app.request('/import-repertoire', postJson({ repertoireId: WHITE_REPERTOIRE, minGames: 1 }));

    expect({
      review: await review.json(),
      performance: await performance.json(),
      imported: await imported.json(),
    }).toEqual({ review: [], performance: [], imported: { added: 0, removed: 0 } });
  });

  it('should import lichess games that started before the latest stored game and finished after it', async () => {
    const db = await testDatabase();
    const repository = createSqliteGameRepository(db);
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me' }));
    const minute = 60_000;
    const stored = Array.from({ length: 250 }, (_, index) =>
      lichessExportGame(`s${index}`, Date.parse('2026-11-19T00:00:00.000Z') + index * minute, 5 * minute),
    );
    await repository.insert(stored.map((game) => storedLichessGame(game)));
    const late = lichessExportGame('late', Date.parse('2026-11-10T00:00:00.000Z'), 15 * 24 * 60 * minute);
    const fresh = lichessExportGame('fresh', Date.parse('2026-11-26T00:00:00.000Z'), 5 * minute);
    const lichess = createLichessGameSource({ fetch: fakeLichessExport([...stored, late, fresh]) });
    const app = gamesApp(db, { sources: [lichess] });

    const first = await app.request('/sync', { method: 'POST' });
    const second = await app.request('/sync', { method: 'POST' });

    expect([await first.json(), await second.json()]).toEqual([
      { fetched: 2, added: 2, mistakes: 0, gaps: 0, errors: [] },
      { fetched: 0, added: 0, mistakes: 0, gaps: 0, errors: [] },
    ]);
    expect((await repository.list()).slice(0, 2).map((game) => game.id)).toEqual(['lichess:fresh', 'lichess:late']);
  });

  it('should skip games the user did not play or that are unfinished', async () => {
    const db = await testDatabase();
    const repository = createSqliteGameRepository(db);
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    const games = [
      importedGame('chesscom', 'other', { white: 'a', black: 'b' }),
      importedGame('chesscom', 'ongoing', { result: '*' }),
    ];
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', games)] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 2, added: 0, mistakes: 0, gaps: 0, errors: [] },
    });
    expect(await repository.list()).toEqual([]);
  });

  it('should report a failing source without failing the other', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'me' }));
    const chesscomGame = importedGame('chesscom', 'b1');
    const app = gamesApp(db, {
      sources: [failingGameSource('lichess'), fakeGameSource('chesscom', [chesscomGame])],
    });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 0, gaps: 0, errors: ['lichess: lichess unavailable'] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([storedGame(chesscomGame, 'white')]);
  });

  it('should store each game once when two syncs overlap', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    const games = [importedGame('chesscom', 'b1'), importedGame('chesscom', 'b2')];
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', games)] });

    const responses = await Promise.all([
      app.request('/sync', { method: 'POST' }),
      app.request('/sync', { method: 'POST' }),
    ]);
    const reports = (await Promise.all(responses.map((response) => response.json()))) as {
      added: number;
      errors: string[];
    }[];

    expect({
      added: reports.reduce((sum, report) => sum + report.added, 0),
      errors: reports.flatMap((report) => report.errors),
    }).toEqual({ added: 2, errors: [] });
    expect(await createSqliteGameRepository(db).list()).toHaveLength(2);
  });

  it('should fail to sync if no username is configured', async () => {
    const db = await testDatabase();
    const source = fakeGameSource('chesscom', [importedGame('chesscom', 'b1')]);
    const app = gamesApp(db, { sources: [source] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 422,
      body: { error: 'Configure a Lichess or Chess.com username first' },
    });
    expect(source.requests).toEqual([]);
  });

  it('should detect a mistake and put the expected move due now', async () => {
    const db = await testDatabase();
    const srsCards = createSqliteSrsCardRepository(db);
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const nf3 = await moveAt(db, WHITE_REPERTOIRE, ['e2e4', 'e7e5'], 'g1f3');
    await srsCards.save({ ...newSrsCard(nf3.id, new Date('2026-11-01')), dueAt: '2026-12-20T00:00:00.000Z' });
    const game = importedGame('chesscom', 'g1', { sans: ['e4', 'e5', 'Bc4', 'Nc6'] });
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [game])] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 1, gaps: 0, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([
      {
        ...storedGame(game, 'white'),
        review: { repertoireId: WHITE_REPERTOIRE, kind: 'mistake', ply: 2, expectedUci: 'g1f3' },
      },
    ]);
    expect(await srsCards.findByMoveId(nf3.id)).toEqual({
      ...newSrsCard(nf3.id, new Date('2026-11-01')),
      dueAt: NOW,
    });
  });

  it('should detect a gap when the opponent plays a needed unprepared move', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const explorer = fakeExplorerClient({
      lichess: { [epdAfter(['e2e4'])]: explorerPosition({ e7e5: 50, c7c5: 40, a7a5: 1 }) },
    });
    const game = importedGame('chesscom', 'g1', { sans: ['e4', 'c5', 'Nf3'] });
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [game])], explorer });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 0, gaps: 1, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([
      { ...storedGame(game, 'white'), review: { repertoireId: WHITE_REPERTOIRE, kind: 'gap', ply: 1 } },
    ]);
  });

  it('should ignore a rare opponent move leaving the repertoire', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const explorer = fakeExplorerClient({
      lichess: { [epdAfter(['e2e4'])]: explorerPosition({ e7e5: 500, c7c5: 499, a7a5: 1 }) },
    });
    const game = importedGame('chesscom', 'g1', { sans: ['e4', 'a5', 'd4'] });
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [game])], explorer });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 0, gaps: 0, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([
      { ...storedGame(game, 'white'), review: { repertoireId: WHITE_REPERTOIRE, kind: 'none', ply: 1 } },
    ]);
  });

  it('should treat an early novelty without explorer data as a gap', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    await seedRepertoire(db, BLACK_REPERTOIRE, 'black', [['e2e4', 'c7c5']]);
    const game = importedGame('chesscom', 'g1', { white: 'rival', black: 'me', sans: ['d4', 'd5'] });
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [game])] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 0, gaps: 1, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([
      { ...storedGame(game, 'black'), review: { repertoireId: BLACK_REPERTOIRE, kind: 'gap', ply: 0 } },
    ]);
  });

  it('should review against the repertoire the game followed the longest', async () => {
    const db = await testDatabase();
    const shortRepertoire = 'rep-short' as RepertoireId;
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    await seedRepertoire(db, shortRepertoire, 'white', [['d2d4']]);
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5']]);
    const game = importedGame('chesscom', 'g1', { sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] });
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [game])] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 1, added: 1, mistakes: 1, gaps: 0, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([
      {
        ...storedGame(game, 'white'),
        review: { repertoireId: WHITE_REPERTOIRE, kind: 'mistake', ply: 4, expectedUci: 'f1b5' },
      },
    ]);
  });

  it('should not count unchanged reviews on a later sync', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4']]);
    const game = importedGame('chesscom', 'g1', { sans: ['d4', 'd5'] });
    const reviewed: Game = {
      ...storedGame(game, 'white'),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'mistake', ply: 0, expectedUci: 'e2e4' as Uci },
    };
    await createSqliteGameRepository(db).insert([reviewed]);
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [game])] });

    const response = await app.request('/sync', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { fetched: 0, added: 0, mistakes: 0, gaps: 0, errors: [] },
    });
    expect(await createSqliteGameRepository(db).list()).toEqual([reviewed]);
  });

  it('should list review items newest first', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const mistake: Game = {
      ...storedGame(
        importedGame('chesscom', 'm', { sans: ['e4', 'e5', 'Bc4'], playedAt: '2026-11-02T00:00:00.000Z' }),
        'white',
      ),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'mistake', ply: 2, expectedUci: 'g1f3' as Uci },
    };
    const gap: Game = {
      ...storedGame(
        importedGame('lichess', 'g', {
          sans: ['e4', 'c5'],
          playedAt: '2026-11-03T00:00:00.000Z',
          result: '0-1',
          blackRating: 1400,
        }),
        'white',
      ),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'gap', ply: 1 },
    };
    const none: Game = {
      ...storedGame(importedGame('chesscom', 'n', { sans: ['e4', 'a5'] }), 'white'),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'none', ply: 1 },
    };
    await createSqliteGameRepository(db).insert([mistake, gap, none]);
    const explorer = fakeExplorerClient({
      lichess: { [epdAfter(['e2e4'])]: explorerPosition({ e7e5: 60, c7c5: 40 }) },
    });
    const openingBook = { [epdAfter(['e2e4', 'c7c5'])]: { eco: 'B20', name: 'Sicilian Defense' } };
    const app = gamesApp(db, { explorer, openingBook });

    const response = await app.request('/review');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          gameId: 'lichess:g',
          source: 'lichess',
          url: 'https://example.com/g',
          playedAt: '2026-11-03T00:00:00.000Z',
          mySide: 'white',
          opponent: 'rival',
          opponentRating: 1400,
          result: 'loss',
          repertoireId: WHITE_REPERTOIRE,
          kind: 'gap',
          line: ['e2e4'],
          sanLine: ['e4'],
          playedUci: 'c7c5',
          playedSan: 'c5',
          incidence: 0.4,
          openingName: 'Sicilian Defense',
        },
        {
          gameId: 'chesscom:m',
          source: 'chesscom',
          url: 'https://example.com/m',
          playedAt: '2026-11-02T00:00:00.000Z',
          mySide: 'white',
          opponent: 'rival',
          result: 'win',
          repertoireId: WHITE_REPERTOIRE,
          kind: 'mistake',
          line: ['e2e4', 'e7e5'],
          sanLine: ['e4', 'e5'],
          playedUci: 'f1c4',
          playedSan: 'Bc4',
          expectedUci: 'g1f3',
          expectedSan: 'Nf3',
        },
      ],
    });
  });

  it('should list review items of one kind', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const mistake: Game = {
      ...storedGame(importedGame('chesscom', 'm', { sans: ['e4', 'e5', 'Bc4'] }), 'white'),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'mistake', ply: 2, expectedUci: 'g1f3' as Uci },
    };
    const gap: Game = {
      ...storedGame(importedGame('chesscom', 'g', { sans: ['e4', 'c5'] }), 'white'),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'gap', ply: 1 },
    };
    await createSqliteGameRepository(db).insert([mistake, gap]);
    const app = gamesApp(db, {});

    const response = await app.request('/review?kind=mistake');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          gameId: 'chesscom:m',
          source: 'chesscom',
          url: 'https://example.com/m',
          playedAt: '2026-11-10T10:00:00.000Z',
          mySide: 'white',
          opponent: 'rival',
          result: 'win',
          repertoireId: WHITE_REPERTOIRE,
          kind: 'mistake',
          line: ['e2e4', 'e7e5'],
          sanLine: ['e4', 'e5'],
          playedUci: 'f1c4',
          playedSan: 'Bc4',
          expectedUci: 'g1f3',
          expectedSan: 'Nf3',
        },
      ],
    });
  });

  it('should fail to list review items of an unknown kind', async () => {
    const app = gamesApp(await testDatabase(), {});

    const response = await app.request('/review?kind=blunder');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid option: expected one of "mistake"|"gap"' },
    });
  });

  it('should report performance by the deepest shared repertoire position', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'me' }));
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5']]);
    const reviewed = (id: string, sans: string[], ply: number | undefined, result: ImportedGame['result']): Game => ({
      ...storedGame(importedGame('chesscom', id, { sans, result }), 'white'),
      review: { repertoireId: WHITE_REPERTOIRE, kind: 'none', ply },
    });
    await createSqliteGameRepository(db).insert([
      reviewed('ruy1', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], 5, '1-0'),
      reviewed('ruy2', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'], 5, '1/2-1/2'),
      reviewed('ruy3', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], undefined, '0-1'),
      reviewed('petrov', ['e4', 'e5', 'Nf3', 'Nf6'], 3, '1-0'),
      reviewed('sicilian1', ['e4', 'c5'], 1, '0-1'),
      reviewed('sicilian2', ['e4', 'c5'], 1, '0-1'),
      { ...storedGame(importedGame('chesscom', 'unreviewed'), 'white') },
    ]);
    const openingBook = { [epdAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'])]: { eco: 'C60', name: 'Ruy Lopez' } };
    const app = gamesApp(db, { openingBook });

    const response = await app.request('/performance');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          side: 'white',
          line: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'],
          sanLine: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
          name: 'Ruy Lopez',
          games: 3,
          wins: 1,
          draws: 1,
          losses: 1,
          score: 0.5,
        },
        {
          side: 'white',
          line: ['e2e4'],
          sanLine: ['e4'],
          games: 3,
          wins: 1,
          draws: 0,
          losses: 2,
          score: 1 / 3,
        },
      ],
    });
  });

  it('should detect ratings of the configured username', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ chesscomUsername: 'me' }));
    const app = gamesApp(db, { sources: [fakeGameSource('chesscom', [], { rapid: 1190, blitz: 773 })] });

    const response = await app.request('/ratings?source=chesscom');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { rapid: 1190, blitz: 773 },
    });
  });

  it('should fail to detect ratings if the username is not configured', async () => {
    const db = await testDatabase();
    const app = gamesApp(db, { sources: [fakeGameSource('lichess', [], { blitz: 1500 })] });

    const response = await app.request('/ratings?source=lichess');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 422,
      body: { error: 'No lichess username configured' },
    });
  });

  it('should fail to detect ratings of an unknown player', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'ghost' }));
    const app = gamesApp(db, { sources: [fakeGameSource('lichess')] });

    const response = await app.request('/ratings?source=lichess');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'ghost not found on lichess' },
    });
  });

  it('should fail to detect ratings of an invalid source', async () => {
    const app = gamesApp(await testDatabase(), {});

    const response = await app.request('/ratings?source=fics');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid option: expected one of "lichess"|"chesscom"' },
    });
  });

  it('should import a repertoire from my most played moves', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'me' }));
    const moves = createSqliteRepertoireMoveRepository(db);
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4']]);
    const played = (id: string, sans: string[], source: GameSourceName = 'chesscom') =>
      storedGame(importedGame(source, id, { sans }), 'white');
    await createSqliteGameRepository(db).insert([
      played('1', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']),
      played('2', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']),
      played('3', ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], 'lichess'),
      played('4', ['e4', 'c5', 'Nf3']),
      played('5', ['e4', 'e5', 'Bc4']),
      storedGame(importedGame('chesscom', 'black', { white: 'rival', black: 'me', sans: ['e4', 'e5'] }), 'black'),
    ]);
    const app = gamesApp(db, {});

    const response = await app.request('/import-repertoire', postJson({ repertoireId: WHITE_REPERTOIRE }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 3, removed: 0 },
    });
    expect(await moves.listByRepertoire(WHITE_REPERTOIRE)).toEqual([
      repertoireMove('rep-white:1', WHITE_REPERTOIRE, [], 'e2e4', true, 'manual'),
      repertoireMove('id-1', WHITE_REPERTOIRE, ['e2e4'], 'e7e5', false, 'import', NOW),
      repertoireMove('id-2', WHITE_REPERTOIRE, ['e2e4', 'e7e5'], 'g1f3', true, 'import', NOW),
      repertoireMove('id-3', WHITE_REPERTOIRE, ['e2e4', 'e7e5', 'g1f3'], 'b8c6', false, 'import', NOW),
    ]);
  });

  it('should import a repertoire from one source with a custom minimum', async () => {
    const db = await testDatabase();
    await createSqliteSettingsRepository(db).save(settingsWith({ lichessUsername: 'me', chesscomUsername: 'me' }));
    const moves = createSqliteRepertoireMoveRepository(db);
    await seedRepertoire(db, BLACK_REPERTOIRE, 'black', []);
    const played = (id: string, sans: string[], source: GameSourceName) =>
      storedGame(importedGame(source, id, { white: 'rival', black: 'me', sans }), 'black');
    await createSqliteGameRepository(db).insert([
      played('1', ['d4', 'Nf6'], 'lichess'),
      played('2', ['d4', 'Nf6'], 'lichess'),
      played('3', ['d4', 'd5'], 'chesscom'),
      played('4', ['d4', 'd5'], 'chesscom'),
      played('5', ['d4', 'd5'], 'chesscom'),
    ]);
    const app = gamesApp(db, {});

    const response = await app.request(
      '/import-repertoire',
      postJson({ repertoireId: BLACK_REPERTOIRE, source: 'lichess', minGames: 2 }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 2, removed: 0 },
    });
    expect(await moves.listByRepertoire(BLACK_REPERTOIRE)).toEqual([
      repertoireMove('id-1', BLACK_REPERTOIRE, [], 'd2d4', false, 'import', NOW),
      repertoireMove('id-2', BLACK_REPERTOIRE, ['d2d4'], 'g8f6', true, 'import', NOW),
    ]);
  });

  it('should keep my stored own move instead of importing a different one', async () => {
    const db = await testDatabase();
    const moves = createSqliteRepertoireMoveRepository(db);
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const played = (id: string) =>
      storedGame(importedGame('chesscom', id, { sans: ['e4', 'e5', 'Bc4', 'Nf6'] }), 'white');
    await createSqliteGameRepository(db).insert([played('1'), played('2'), played('3')]);
    const app = gamesApp(db, {});

    const response = await app.request('/import-repertoire', postJson({ repertoireId: WHITE_REPERTOIRE }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 0 },
    });
    expect((await moves.listByRepertoire(WHITE_REPERTOIRE)).map((move) => move.uci)).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });

  it('should count a move repeated within one game as one game', async () => {
    const db = await testDatabase();
    const moves = createSqliteRepertoireMoveRepository(db);
    await seedRepertoire(db, WHITE_REPERTOIRE, 'white', []);
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
    await createSqliteGameRepository(db).insert([
      storedGame(importedGame('chesscom', '1', { sans: [...shuffle, ...shuffle, ...shuffle] }), 'white'),
    ]);
    const app = gamesApp(db, {});

    const response = await app.request('/import-repertoire', postJson({ repertoireId: WHITE_REPERTOIRE }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 0 },
    });
    expect(await moves.listByRepertoire(WHITE_REPERTOIRE)).toEqual([]);
  });

  it('should fail to import into an unknown repertoire', async () => {
    const app = gamesApp(await testDatabase(), {});

    const response = await app.request('/import-repertoire', postJson({ repertoireId: 'missing' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire missing not found' },
    });
  });

  it('should fail to import with an invalid minimum of games', async () => {
    const app = gamesApp(await testDatabase(), {});

    const response = await app.request('/import-repertoire', postJson({ repertoireId: 'x', minGames: 0 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Too small: expected number to be >=1' },
    });
  });
});

function gamesApp(
  db: Database,
  options: {
    sources?: GameSource[];
    explorer?: ExplorerClient;
    openingBook?: Parameters<typeof fakeOpeningBook>[0];
  },
) {
  const games = createSqliteGameRepository(db);
  const settings = createSqliteSettingsRepository(db);
  const repertoires = createSqliteRepertoireRepository(db);
  const repertoireMoves = createSqliteRepertoireMoveRepository(db);
  const sources = options.sources ?? [];
  const clock = fixedClock(NOW);
  const openingBook = fakeOpeningBook(options.openingBook);
  const reviewer = createGameReviewer({
    games,
    repertoires,
    repertoireMoves,
    transactor: createSqliteTransactor(db),
    settings,
    explorer: options.explorer ?? fakeExplorerClient(),
    openingBook,
    clock,
  });
  return gamesRouter({
    synchronizer: createGameSynchronizer({ sources, games, settings, reviewer }),
    reviewer,
    performance: createGamePerformanceReporter(games, settings, openingBook),
    ratings: createGameRatingsDetector(sources, settings),
    importer: createGameRepertoireImporter({
      games,
      repertoires,
      repertoireMoves,
      settings,
      clock,
      ids: sequentialIds(),
    }),
  });
}

function settingsWith(patch: Partial<z.input<typeof Settings>>): Settings {
  return Settings.parse({ ...DEFAULT_SETTINGS, ...patch });
}

function importedGame(
  source: GameSourceName,
  nativeId: string,
  overrides: Partial<ImportedGame> & { sans?: string[] } = {},
): ImportedGame {
  const { sans = ['e4', 'e5'], ...rest } = overrides;
  return {
    id: GameId.parse(`${source}:${nativeId}`),
    source,
    url: `https://example.com/${nativeId}`,
    playedAt: '2026-11-10T10:00:00.000Z',
    white: 'me',
    black: 'rival',
    whiteRating: 1200,
    blackRating: undefined,
    result: '1-0',
    timeClass: 'rapid',
    pgn: pgnOf(sans),
    ...rest,
  };
}

interface LichessExportGame {
  readonly id: string;
  readonly createdAt: number;
  readonly lastMoveAt: number;
}

function lichessExportGame(id: string, createdAt: number, duration: number): LichessExportGame {
  return { id, createdAt, lastMoveAt: createdAt + duration };
}

function storedLichessGame(game: LichessExportGame): Game {
  const imported = importedGame('lichess', game.id, {
    url: `https://lichess.org/${game.id}`,
    playedAt: new Date(game.lastMoveAt).toISOString(),
    whiteRating: undefined,
  });
  return storedGame(imported, 'white');
}

/** Lichess games export: games created at or after `since`, oldest first with `sort=dateAsc`, at most `max`. */
function fakeLichessExport(games: readonly LichessExportGame[]): typeof fetch {
  return (async (input: string | URL | Request) => {
    const params = new URL(String(input)).searchParams;
    const since = Number(params.get('since') ?? 0);
    const page = games
      .filter((game) => game.createdAt >= since)
      .toSorted((a, b) => (params.get('sort') === 'dateAsc' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt))
      .slice(0, Number(params.get('max')))
      .map((game) => ({
        ...game,
        variant: 'standard',
        speed: 'rapid',
        status: 'mate',
        winner: 'white',
        players: { white: { user: { name: 'me' } }, black: { user: { name: 'rival' } } },
        pgn: pgnOf(['e4', 'e5']),
      }));
    return new Response(page.map((game) => JSON.stringify(game)).join('\n'));
  }) as typeof fetch;
}

function storedGame(imported: ImportedGame, mySide: Side): Game {
  const { result } = imported;
  if (result === '*') throw new Error('unfinished');
  return { ...imported, result, mySide, review: undefined };
}

function pgnOf(sans: readonly string[]): string {
  const moves = sans.map((san, index) => (index % 2 === 0 ? `${index / 2 + 1}. ${san}` : san)).join(' ');
  return `[Event "Test"]\n[White "me"]\n[Black "rival"]\n\n${moves} *\n`;
}

async function seedRepertoire(db: Database, id: RepertoireId, side: Side, lines: string[][]) {
  const repertoire = { id, name: `${side} openings`, side, createdAt: '2026-11-01T00:00:00.000Z' } as Repertoire;
  await createSqliteRepertoireRepository(db).insert(repertoire);
  const repository = createSqliteRepertoireMoveRepository(db);
  let counter = 0;
  for (const line of lines) {
    for (const move of playLine(line as Uci[]) ?? []) {
      if (await repository.find(id, move.epdBefore, move.uci)) continue;
      await repository.insert([
        {
          id: RepertoireMoveId.parse(`${id}:${++counter}`),
          repertoireId: id,
          epd: move.epdBefore,
          uci: move.uci,
          san: move.san,
          epdAfter: move.epdAfter,
          mine: move.side === side,
          source: 'manual',
          disabled: false,
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ]);
    }
  }
}

async function moveAt(db: Database, id: RepertoireId, line: string[], uci: string): Promise<RepertoireMove> {
  const move = await createSqliteRepertoireMoveRepository(db).find(id, epdAfter(line), uci as Uci);
  if (!move) throw new Error('missing seeded move');
  return move;
}

function repertoireMove(
  id: string,
  repertoireId: RepertoireId,
  line: string[],
  uci: string,
  mine: boolean,
  source: RepertoireMove['source'],
  createdAt = '2026-11-01T00:00:00.000Z',
): RepertoireMove {
  const move = playSan(epdAfter(line), sanOf(line, uci));
  if (!move) throw new Error('illegal');
  return {
    id: RepertoireMoveId.parse(id),
    repertoireId,
    epd: move.epdBefore,
    uci: move.uci,
    san: move.san,
    epdAfter: move.epdAfter,
    mine,
    source,
    disabled: false,
    createdAt,
  };
}

function sanOf(line: string[], uci: string): string {
  return playLine([...line, uci] as Uci[])?.at(-1)?.san ?? '';
}

function epdAfter(line: string[]): Epd {
  return playLine(line as Uci[])?.at(-1)?.epdAfter ?? START_EPD;
}

function explorerPosition(games: Record<string, number>): ExplorerPosition {
  const moves = Object.entries(games).map(([uci, count]) => ({
    uci: uci as Uci,
    san: uci as unknown as ExplorerPosition['moves'][number]['san'],
    results: { white: count, draws: 0, black: 0 },
  }));
  const total = Object.values(games).reduce((sum, count) => sum + count, 0);
  return { results: { white: total, draws: 0, black: 0 }, moves, topGames: [] };
}

function postJson(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } };
}
