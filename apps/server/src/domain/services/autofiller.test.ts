import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { CoverageThreshold } from '@chessbook/domain/settings/coverage-threshold';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine, playUci } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { ExplorerPosition } from '../explorer/explorer-position';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { epdOf } from '../repertoire/__fixtures__/explorer-fixtures';
import { createSqliteCoverageCacheRepository } from '../../infrastructure/repositories/sqlite-coverage-cache-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { fixedClock } from '../../infrastructure/shared/clock';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { fakeEvaluator } from '../../infrastructure/testing/fake-evaluator';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { createAutofiller } from './autofiller';
import { createCoverageCalculator } from './coverage-calculator';

const NOW = '2026-11-30T12:00:00.000Z';
const WHITE: Repertoire = {
  id: 'white-1' as RepertoireId,
  name: RepertoireName.parse('White openings'),
  side: 'white',
  coverageThreshold: CoverageThreshold.parse(0.05),
  createdAt: '2026-11-01T00:00:00.000Z',
};
const EFFECTIVE = { effectiveness: 6, soundness: 0, learnability: 0 };

describe('autofiller', () => {
  it('should request the masters and engine data it lacks for the positions it fills', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(WHITE);
    await moves.insert(lineMoves('e2e4'));
    const explorer = fakeExplorerClient({ lichess: positions() });
    const evaluator = fakeEvaluator();
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, explorer),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });

    const result = await autofiller.autofill(WHITE.id, { weights: EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') });

    expect(result.unwrap()).toEqual({ added: 4, removed: 0, remaining: false });
    expect(explorer.prefetched.filter(({ source }) => source === 'masters')).toEqual([
      { source: 'masters', epd: epdOf('e2e4,e7e5') },
    ]);
    // the position and its candidates played at least 50 times (not 2.Qh5)
    expect(evaluator.prefetched).toEqual([epdOf('e2e4,e7e5'), epdOf('e2e4,e7e5,g1f3'), epdOf('e2e4,e7e5,f1c4')]);
  });

  it('should not ask the engine again for positions it knows', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(WHITE);
    await moves.insert(lineMoves('e2e4'));
    const explorer = fakeExplorerClient({
      lichess: positions(),
      masters: { [epdOf('e2e4,e7e5')]: positions()[epdOf('e2e4,e7e5')] as ExplorerPosition },
    });
    const known = { cp: 30, depth: 30, source: 'cloud' } as const;
    const evaluator = fakeEvaluator({
      [epdOf('e2e4,e7e5')]: known,
      [epdOf('e2e4,e7e5,g1f3')]: known,
      [epdOf('e2e4,e7e5,f1c4')]: known,
    });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, explorer),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });

    await autofiller.autofill(WHITE.id, { weights: EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') });

    expect({
      evaluations: evaluator.prefetched,
      masters: explorer.prefetched.filter(({ source }) => source === 'masters'),
    }).toEqual({ evaluations: [], masters: [] });
  });

  it('should fill a gap whose only own move is disabled, without choosing the disabled move', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(WHITE);
    const [e4, e5, nf3] = lineMoves('e2e4,e7e5,g1f3');
    const stored = [e4, e5, { ...nf3, disabled: true }] as RepertoireMove[];
    await moves.insert(stored);
    const explorer = fakeExplorerClient({ lichess: positions() });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, explorer),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });

    const result = await autofiller.autofill(WHITE.id, {
      weights: { effectiveness: 0, soundness: 0, learnability: 6 },
      gapEpd: epdOf('e2e4,e7e5'),
    });

    expect(result.unwrap()).toEqual({ added: 3, removed: 0, remaining: false });
    expect(await moves.listByRepertoire(WHITE.id)).toEqual([
      ...stored,
      autofilled('e2e4,e7e5,f1c4', 'id-1'),
      autofilled('e2e4,e7e5,f1c4,g8f6', 'id-2'),
      autofilled('e2e4,e7e5,f1c4,b8c6', 'id-3'),
    ]);
  });
});

function coverageCalculator(
  db: Awaited<ReturnType<typeof testDatabase>>,
  explorer: ReturnType<typeof fakeExplorerClient>,
) {
  return createCoverageCalculator({
    repertoires: createSqliteRepertoireRepository(db),
    moves: createSqliteRepertoireMoveRepository(db),
    settings: createSqliteSettingsRepository(db),
    cache: createSqliteCoverageCacheRepository(db),
    explorer,
    openings: fakeOpeningBook(),
    clock: fixedClock(NOW),
  });
}

function lineMoves(line: string, source: RepertoireMove['source'] = 'manual'): RepertoireMove[] {
  return (playLine(line.split(',') as Line) ?? []).map((played, index) => ({
    id: RepertoireMoveId.parse(`${WHITE.id}-${index}`),
    repertoireId: WHITE.id,
    epd: played.epdBefore,
    uci: played.uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: played.side === WHITE.side,
    source,
    disabled: false,
    createdAt: '2026-11-15T00:00:00.000Z',
  }));
}

function autofilled(line: string, id: string): RepertoireMove {
  return { ...(lineMoves(line, 'autofill').at(-1) as RepertoireMove), id: RepertoireMoveId.parse(id), createdAt: NOW };
}

/** 1.e4 e5 → Nf3 (most played) or Bc4 (best score); after 2.Bc4: Nf6 63%, Nc6 32%, a6 5% (below threshold). */
function positions(): Record<string, ExplorerPosition> {
  return {
    [epdOf('e2e4')]: position('e2e4', [
      ['e7e5', 600, 0.5],
      ['c7c5', 400, 0.5],
    ]),
    [epdOf('e2e4,e7e5')]: position('e2e4,e7e5', [
      ['g1f3', 1000, 0.52],
      ['f1c4', 400, 0.6],
      ['d1h5', 40, 0.9],
    ]),
    [epdOf('e2e4,e7e5,f1c4')]: position('e2e4,e7e5,f1c4', [
      ['g8f6', 600, 0.5],
      ['b8c6', 300, 0.5],
      ['a7a6', 50, 0.5],
    ]),
  };
}

function position(line: string, moves: readonly [string, number, number][]): ExplorerPosition {
  const epd = epdOf(line);
  const explorerMoves = moves.flatMap(([uci, games, whiteScore]) => {
    const played = playUci(epd, uci);
    const white = Math.round(games * whiteScore);
    return played
      ? [{ uci: played.uci, san: played.san as San, results: { white, draws: 0, black: games - white } }]
      : [];
  });
  const results = explorerMoves.reduce(
    (sum, move) => ({ white: sum.white + move.results.white, draws: 0, black: sum.black + move.results.black }),
    { white: 0, draws: 0, black: 0 },
  );
  return { results, moves: explorerMoves, topGames: [] };
}
