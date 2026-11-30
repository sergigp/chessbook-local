import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { legalUcis, playLine, playUci, sideToMove, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { epdOf, recordedLichess } from './__fixtures__/explorer-fixtures';
import { analyseRepertoire, type AnalysisResult } from './repertoire-analysis';
import { buildRepertoireGraph, isOwnTurn, movesAt, type RepertoireGraph } from './repertoire-graph';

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

  it('should keep coverage between 0 and 1', () => {
    fc.assert(
      fc.property(repertoireArbitrary(), ({ graph, threshold, seed }) => {
        const { analysis } = analyseFully(graph, threshold, seed);
        expect(analysis.coverage).toBeGreaterThanOrEqual(0);
        expect(analysis.coverage).toBeLessThanOrEqual(1);
      }),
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
    id,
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
