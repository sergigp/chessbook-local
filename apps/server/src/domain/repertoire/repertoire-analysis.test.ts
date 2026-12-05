import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import fc from 'fast-check';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { legalUcis, playLine, playUci, sideToMove, type PlayedMove } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { epdOf, recordedLichess } from './__fixtures__/explorer-fixtures';
import { analyseRepertoire, type AnalysisResult } from './repertoire-analysis';
import { buildRepertoireGraph, isOwnTurn, movesAt, type RepertoireGraph } from './repertoire-graph';

// Each run analyses a random repertoire to completion (~6ms, far more under coverage or mutation testing): 30 runs
// keep the properties well inside the test timeout on a loaded CI machine.
const PROPERTY_RUNS = { numRuns: 30 };

describe('analyseRepertoire', () => {
  it('should give about 3% coverage for the onboarding line with 1…c5 as biggest gap', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3,b8c6,f1c4,f8c5,d2d3']));

    const { analysis, missing } = analyseRepertoire(
      graph,
      1 / 150,
      new Map(Object.entries(recordedLichess()) as [Epd, ExplorerPosition][]),
    );

    expect({
      missing,
      complete: analysis.complete,
      inRange: analysis.coverage !== undefined && analysis.coverage >= 0.02 && analysis.coverage <= 0.05,
      biggestGap: analysis.gaps[0]?.line,
    }).toEqual({ missing: [], complete: true, inRange: true, biggestGap: ['e2e4', 'c7c5'] });
  });

  it('should report missing explorer positions and no coverage', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4']));

    const { analysis, missing } = analyseRepertoire(graph, 1 / 150, new Map());

    expect({ missing, complete: analysis.complete, coverage: analysis.coverage }).toEqual({
      missing: [epdOf('e2e4')],
      complete: false,
      coverage: undefined,
    });
  });

  it('should cover needed replies by their own coverage and the others in full', () => {
    // 1.e4 e5 (60%) 2.Nf3 is covered, 1…c5 (30%) is a gap at the threshold, 1…d5 (10%) is not needed.
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3']));
    const snapshot = new Map<Epd, ExplorerPosition | undefined>([
      [
        epdOf('e2e4'),
        explorerPosition([
          ['e7e5', 600],
          ['c7c5', 300],
          ['d7d5', 100],
        ]),
      ],
      [epdOf('e2e4,e7e5,g1f3'), explorerPosition([], 1000)],
    ]);

    const { analysis, missing } = analyseRepertoire(graph, 0.3, snapshot);

    expect({ missing, ...analysis, coverage: round(analysis.coverage) }).toEqual({
      missing: [],
      complete: true,
      coverage: 0.7,
      positions: {
        [START_EPD]: { incidence: 1, line: [] },
        [epdOf('e2e4')]: { incidence: 1, line: ['e2e4'] },
        [epdOf('e2e4,e7e5')]: { incidence: 0.6, line: ['e2e4', 'e7e5'] },
        [epdOf('e2e4,e7e5,g1f3')]: { incidence: 0.6, line: ['e2e4', 'e7e5', 'g1f3'] },
        [epdOf('e2e4,c7c5')]: { incidence: 0.3, line: ['e2e4', 'c7c5'] },
      },
      moveIncidence: {
        [`${START_EPD}|e2e4`]: 1,
        [`${epdOf('e2e4')}|e7e5`]: 0.6,
        [`${epdOf('e2e4,e7e5')}|g1f3`]: 0.6,
        [`${epdOf('e2e4')}|c7c5`]: 0.3,
      },
      gaps: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], incidence: 0.3 }],
    });
  });

  it('should count a winning position as covered and record no gap after it', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3']));
    const evaluations = new Map<Epd, Evaluation | undefined>([
      [START_EPD, undefined],
      [epdOf('e2e4'), undefined],
      [epdOf('e2e4,e7e5'), undefined],
      [epdOf('e2e4,e7e5,g1f3'), undefined],
      [epdOf('e2e4,c7c5'), cp(200)],
    ]);

    const { analysis, missing, missingEvaluations } = analyseRepertoire(graph, 0.3, neededRepliesSnapshot(), {
      evaluations,
      winningThreshold: 1.5,
    });

    expect({ missing, missingEvaluations, ...analysis, coverage: round(analysis.coverage) }).toEqual({
      missing: [],
      missingEvaluations: [],
      complete: true,
      coverage: 1,
      positions: {
        [START_EPD]: { incidence: 1, line: [] },
        [epdOf('e2e4')]: { incidence: 1, line: ['e2e4'] },
        [epdOf('e2e4,e7e5')]: { incidence: 0.6, line: ['e2e4', 'e7e5'] },
        [epdOf('e2e4,e7e5,g1f3')]: { incidence: 0.6, line: ['e2e4', 'e7e5', 'g1f3'] },
        [epdOf('e2e4,c7c5')]: { incidence: 0.3, line: ['e2e4', 'c7c5'] },
      },
      moveIncidence: {
        [`${START_EPD}|e2e4`]: 1,
        [`${epdOf('e2e4')}|e7e5`]: 0.6,
        [`${epdOf('e2e4,e7e5')}|g1f3`]: 0.6,
        [`${epdOf('e2e4')}|c7c5`]: 0.3,
      },
      gaps: [],
      unevaluated: [START_EPD, epdOf('e2e4'), epdOf('e2e4,e7e5'), epdOf('e2e4,e7e5,g1f3')],
      evaluated: [epdOf('e2e4,c7c5')],
      lineEnds: [epdOf('e2e4,c7c5')],
    });
  });

  it('should walk only stored replies after a winning position', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3']));
    const evaluations = new Map<Epd, Evaluation | undefined>([
      [START_EPD, undefined],
      [epdOf('e2e4'), cp(200)],
    ]);

    const { analysis, missing, missingEvaluations } = analyseRepertoire(graph, 0.3, neededRepliesSnapshot(), {
      evaluations,
      winningThreshold: 1.5,
    });

    expect({ missing, missingEvaluations, ...analysis }).toEqual({
      missing: [],
      missingEvaluations: [],
      complete: true,
      coverage: 1,
      positions: {
        [START_EPD]: { incidence: 1, line: [] },
        [epdOf('e2e4')]: { incidence: 1, line: ['e2e4'] },
        [epdOf('e2e4,e7e5')]: { incidence: 0.6, line: ['e2e4', 'e7e5'] },
        [epdOf('e2e4,e7e5,g1f3')]: { incidence: 0.6, line: ['e2e4', 'e7e5', 'g1f3'] },
      },
      moveIncidence: {
        [`${START_EPD}|e2e4`]: 1,
        [`${epdOf('e2e4')}|e7e5`]: 0.6,
        [`${epdOf('e2e4,e7e5')}|g1f3`]: 0.6,
      },
      gaps: [],
      unevaluated: [START_EPD],
      evaluated: [epdOf('e2e4')],
      lineEnds: [epdOf('e2e4')],
    });
  });

  it('should list the evaluated positions and the line ends', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3', 'e2e4,c7c5,g1f3']));
    const snapshot = new Map<Epd, ExplorerPosition | undefined>([
      [
        epdOf('e2e4'),
        explorerPosition([
          ['e7e5', 500],
          ['c7c5', 300],
          ['e7e6', 200],
        ]),
      ],
      [epdOf('e2e4,e7e5,g1f3'), explorerPosition([], 1000)],
      [epdOf('e2e4,c7c5,g1f3'), explorerPosition([], 1000)],
    ]);
    const evaluations = new Map<Epd, Evaluation | undefined>([
      [START_EPD, undefined],
      [epdOf('e2e4'), undefined],
      [epdOf('e2e4,e7e5'), undefined],
      [epdOf('e2e4,e7e5,g1f3'), undefined],
      [epdOf('e2e4,c7c5'), cp(200)],
      [epdOf('e2e4,e7e6'), cp(30)],
    ]);

    const { analysis, missingEvaluations } = analyseRepertoire(graph, 0.2, snapshot, {
      evaluations,
      winningThreshold: 1.5,
    });

    expect({ missingEvaluations, evaluated: analysis.evaluated, lineEnds: analysis.lineEnds }).toEqual({
      missingEvaluations: [],
      evaluated: [epdOf('e2e4,c7c5'), epdOf('e2e4,e7e6')],
      lineEnds: [epdOf('e2e4,c7c5')],
    });
  });

  it('should ask for the evaluations of walked positions not in the snapshot', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3']));

    const withLineEnds = analyseRepertoire(graph, 0.3, neededRepliesSnapshot(), {
      evaluations: new Map(),
      winningThreshold: 1.5,
    });
    const without = analyseRepertoire(graph, 0.3, neededRepliesSnapshot());

    expect({
      withLineEnds: withLineEnds.missingEvaluations,
      without: without.missingEvaluations,
      unevaluated: [withLineEnds.analysis.unevaluated, without.analysis.unevaluated],
    }).toEqual({
      withLineEnds: [START_EPD, epdOf('e2e4'), epdOf('e2e4,e7e5'), epdOf('e2e4,e7e5,g1f3'), epdOf('e2e4,c7c5')],
      without: [],
      unevaluated: [undefined, undefined],
    });
  });

  it('should not record a gap at a stored reply below the threshold', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,d7d5']));

    const { analysis, missing } = analyseRepertoire(graph, 0.3, neededRepliesSnapshot());

    expect({ missing, complete: analysis.complete, coverage: round(analysis.coverage), gaps: analysis.gaps }).toEqual({
      missing: [],
      complete: true,
      coverage: 0.1,
      gaps: [
        { epd: epdOf('e2e4,e7e5'), line: ['e2e4', 'e7e5'], incidence: 0.6 },
        { epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], incidence: 0.3 },
      ],
    });
  });

  it('should walk stored replies the explorer does not list at no incidence', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,a7a6,g1f3']));
    const snapshot = new Map([...neededRepliesSnapshot(), [epdOf('e2e4,a7a6,g1f3'), explorerPosition([], 1000)]]);

    const { analysis, missing } = analyseRepertoire(graph, 0.3, snapshot);

    expect({ missing, ...analysis, coverage: round(analysis.coverage) }).toEqual({
      missing: [],
      complete: true,
      coverage: 0.1,
      positions: {
        [START_EPD]: { incidence: 1, line: [] },
        [epdOf('e2e4')]: { incidence: 1, line: ['e2e4'] },
        [epdOf('e2e4,e7e5')]: { incidence: 0.6, line: ['e2e4', 'e7e5'] },
        [epdOf('e2e4,c7c5')]: { incidence: 0.3, line: ['e2e4', 'c7c5'] },
        [epdOf('e2e4,a7a6')]: { incidence: 0, line: ['e2e4', 'a7a6'] },
        [epdOf('e2e4,a7a6,g1f3')]: { incidence: 0, line: ['e2e4', 'a7a6', 'g1f3'] },
      },
      moveIncidence: {
        [`${START_EPD}|e2e4`]: 1,
        [`${epdOf('e2e4')}|e7e5`]: 0.6,
        [`${epdOf('e2e4')}|c7c5`]: 0.3,
        [`${epdOf('e2e4')}|a7a6`]: 0,
        [`${epdOf('e2e4,a7a6')}|g1f3`]: 0,
      },
      gaps: [
        { epd: epdOf('e2e4,e7e5'), line: ['e2e4', 'e7e5'], incidence: 0.6 },
        { epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], incidence: 0.3 },
      ],
    });
  });

  it('should walk the stored replies after a winning position without explorer data', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4,e7e5,g1f3']));
    const unavailable = new Map<Epd, ExplorerPosition | undefined>([
      [epdOf('e2e4'), undefined],
      [epdOf('e2e4,e7e5,g1f3'), undefined],
    ]);
    const evaluations = new Map<Epd, Evaluation | undefined>([
      [START_EPD, undefined],
      [epdOf('e2e4'), cp(200)],
    ]);

    const { analysis, missing, missingEvaluations } = analyseRepertoire(graph, 0.3, unavailable, {
      evaluations,
      winningThreshold: 1.5,
    });

    expect({ missing, missingEvaluations, ...analysis }).toEqual({
      missing: [],
      missingEvaluations: [],
      complete: true,
      coverage: 1,
      positions: {
        [START_EPD]: { incidence: 1, line: [] },
        [epdOf('e2e4')]: { incidence: 1, line: ['e2e4'] },
        [epdOf('e2e4,e7e5')]: { incidence: 0, line: ['e2e4', 'e7e5'] },
        [epdOf('e2e4,e7e5,g1f3')]: { incidence: 0, line: ['e2e4', 'e7e5', 'g1f3'] },
      },
      moveIncidence: {
        [`${START_EPD}|e2e4`]: 1,
        [`${epdOf('e2e4')}|e7e5`]: 0,
        [`${epdOf('e2e4,e7e5')}|g1f3`]: 0,
      },
      gaps: [],
      unevaluated: [START_EPD],
      evaluated: [epdOf('e2e4')],
      lineEnds: [epdOf('e2e4')],
    });
  });

  it('should stop walking a repertoire whose moves return to an earlier position', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['g1f3,g8f6,f3g1,f6g8']));
    const listed = new Map<Epd, ExplorerPosition | undefined>([
      [epdOf('g1f3'), explorerPosition([['g8f6', 1000]])],
      [epdOf('g1f3,g8f6,f3g1'), explorerPosition([['f6g8', 1000]])],
    ]);
    const unlisted = new Map<Epd, ExplorerPosition | undefined>([
      [epdOf('g1f3'), explorerPosition([], 1000)],
      [epdOf('g1f3,g8f6,f3g1'), explorerPosition([], 1000)],
    ]);

    const results = [analyseRepertoire(graph, 0.1, listed), analyseRepertoire(graph, 0.1, unlisted)];

    expect(
      results.map(({ analysis, missing }) => ({
        missing,
        complete: analysis.complete,
        coverage: analysis.coverage,
        gaps: analysis.gaps,
      })),
    ).toEqual([
      { missing: [], complete: true, coverage: 1, gaps: [] },
      { missing: [], complete: true, coverage: 1, gaps: [] },
    ]);
  });

  it('should split the incidence evenly between own alternatives and average their coverage', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4', 'd2d4']));
    const snapshot = new Map<Epd, ExplorerPosition | undefined>([
      [epdOf('e2e4'), explorerPosition([], 1000)],
      [epdOf('d2d4'), explorerPosition([['d7d5', 1000]])],
    ]);

    const { analysis } = analyseRepertoire(graph, 0.1, snapshot);

    expect({ coverage: analysis.coverage, gaps: analysis.gaps }).toEqual({
      coverage: 0.5,
      gaps: [{ epd: epdOf('d2d4,d7d5'), line: ['d2d4', 'd7d5'], incidence: 0.5 }],
    });
  });

  it('should be incomplete when a position is unavailable', () => {
    const graph = buildRepertoireGraph('white', movesOf('white', ['e2e4']));

    const { analysis, missing } = analyseRepertoire(graph, 0.1, new Map([[epdOf('e2e4'), undefined]]));

    expect({ missing, complete: analysis.complete, coverage: analysis.coverage }).toEqual({
      missing: [],
      complete: false,
      coverage: undefined,
    });
  });

  it('should keep coverage between 0 and 1', () => {
    fc.assert(
      fc.property(repertoireArbitrary(), ({ graph, threshold, seed }) => {
        const { analysis } = analyseFully(graph, threshold, seed);
        expect(analysis.coverage).toBeGreaterThanOrEqual(0);
        expect(analysis.coverage).toBeLessThanOrEqual(1);
      }),
      PROPERTY_RUNS,
    );
  });

  it('should never decrease coverage when answering a gap', () => {
    fc.assert(
      fc.property(repertoireArbitrary(), fc.nat(), fc.nat(), ({ graph, threshold, seed }, gapPick, movePick) => {
        const before = analyseFully(graph, threshold, seed).analysis;
        const gap = before.gaps[gapPick % Math.max(1, before.gaps.length)];
        const legal = gap ? legalUcis(gap.epd) : [];
        const uci = legal[movePick % Math.max(1, legal.length)];
        const played = gap && uci && playUci(gap.epd, uci);
        fc.pre(played !== undefined);
        const answered = buildRepertoireGraph(graph.side, [...graph.moves, toMove(played, graph.side, 'extra')]);
        const after = analyseFully(answered, threshold, seed).analysis;
        expect(after.coverage).toBeGreaterThanOrEqual((before.coverage ?? 0) - 1e-9);
      }),
      PROPERTY_RUNS,
    );
  });

  it('should never give the replies of an opponent position more incidence than the position', () => {
    fc.assert(
      fc.property(repertoireArbitrary(), ({ graph, threshold, seed }) => {
        const { analysis } = analyseFully(graph, threshold, seed);
        Object.entries(analysis.positions)
          .filter(([epd]) => !isOwnTurn(graph, epd as Epd))
          .forEach(([epd, position]) => {
            const replies = Object.entries(analysis.moveIncidence)
              .filter(([key]) => key.startsWith(`${epd}|`))
              .reduce((sum, [, incidence]) => sum + incidence, 0);
            expect(replies).toBeLessThanOrEqual(position.incidence + 1e-9);
          });
      }),
      PROPERTY_RUNS,
    );
  });
});

function repertoireArbitrary() {
  return fc
    .record({
      side: fc.constantFrom<Side>('white', 'black'),
      lines: fc.array(fc.array(fc.nat(), { minLength: 1, maxLength: 7 }), { minLength: 1, maxLength: 6 }),
      threshold: fc.constantFrom(1 / 150, 1 / 40, 1 / 10),
      seed: fc.nat(),
    })
    .map(({ side, lines, threshold, seed }) => {
      const graph = buildRepertoireGraph(side, uniqueMoves(side, lines.map(lineFromIndexes)));
      return { graph, threshold, seed };
    });
}

/** Explorer data is synthesised deterministically per position and seed, including every stored reply. */
function analyseFully(graph: RepertoireGraph, threshold: number, seed: number): AnalysisResult {
  const snapshot = new Map<Epd, ExplorerPosition | undefined>();
  for (;;) {
    const result = analyseRepertoire(graph, threshold, snapshot);
    if (result.missing.length === 0) return result;
    result.missing.forEach((epd) => snapshot.set(epd, syntheticPosition(graph, epd, seed)));
  }
}

function syntheticPosition(graph: RepertoireGraph, epd: Epd, seed: number): ExplorerPosition {
  const random = generator(seed ^ hash(epd));
  const legal = legalUcis(epd);
  const picked = Array.from({ length: 1 + (random() % 5) }, () => legal[random() % legal.length]);
  const stored = movesAt(graph, epd).map((move) => move.uci);
  const ucis = [...new Set([...stored, ...picked])].filter((uci) => uci !== undefined);
  const moves = ucis.flatMap((uci) => {
    const played = playUci(epd, uci);
    const games = random() % 1000;
    return played ? [{ uci: played.uci, san: played.san, results: { white: games, draws: 0, black: 0 } }] : [];
  });
  const unlisted = random() % 200;
  const total = moves.reduce((sum, move) => sum + move.results.white, unlisted);
  return { results: { white: total, draws: 0, black: 0 }, moves, topGames: [] };
}

function lineFromIndexes(indexes: readonly number[]): PlayedMove[] {
  return indexes.reduce<{ epd: Epd; played: PlayedMove[] }>(
    ({ epd, played }, index) => {
      const legal = legalUcis(epd);
      const move = legal.length > 0 ? playUci(epd, legal[index % legal.length] ?? '') : undefined;
      return move ? { epd: move.epdAfter, played: [...played, move] } : { epd, played };
    },
    { epd: START_EPD, played: [] },
  ).played;
}

function uniqueMoves(side: Side, lines: readonly PlayedMove[][]): RepertoireMove[] {
  const unique = new Map(lines.flat().map((move) => [`${move.epdBefore}|${move.uci}`, move]));
  return [...unique.values()].map((move, index) => toMove(move, side, `m-${index}`));
}

function movesOf(side: Side, lines: readonly string[]): RepertoireMove[] {
  return uniqueMoves(
    side,
    lines.map((line) => playLine(line.split(',') as Line) ?? []),
  );
}

function toMove(played: PlayedMove, side: Side, id: string): RepertoireMove {
  return {
    id: RepertoireMoveId.parse(id),
    repertoireId: 'r-1' as RepertoireId,
    epd: played.epdBefore,
    uci: played.uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: sideToMove(played.epdBefore) === side,
    source: 'manual',
    disabled: false,
    createdAt: '2026-11-30T00:00:00.000Z',
  };
}

function generator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state;
  };
}

function hash(text: string): number {
  return [...text].reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);
}

function explorerPosition(moves: [string, number][], unlisted = 0): ExplorerPosition {
  const total = moves.reduce((sum, [, games]) => sum + games, unlisted);
  return {
    results: { white: total, draws: 0, black: 0 },
    moves: moves.map(([uci, games]) => ({
      uci: uci as Uci,
      san: uci as San,
      results: { white: games, draws: 0, black: 0 },
    })),
    topGames: [],
  };
}

/** 1.e4: e5 60%, c5 30%, d5 10%; nothing is played after 1.e4 e5 2.Nf3. */
function neededRepliesSnapshot(): Map<Epd, ExplorerPosition | undefined> {
  return new Map<Epd, ExplorerPosition | undefined>([
    [
      epdOf('e2e4'),
      explorerPosition([
        ['e7e5', 600],
        ['c7c5', 300],
        ['d7d5', 100],
      ]),
    ],
    [epdOf('e2e4,e7e5,g1f3'), explorerPosition([], 1000)],
  ]);
}

function cp(value: number): Evaluation {
  return { cp: value, depth: 30, source: 'cloud' };
}

function round(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value * 1e9) / 1e9;
}
