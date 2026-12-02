import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Line } from '@chessbook/domain/chess/line';
import type { Side } from '@chessbook/domain/chess/side';
import type { MoveSource } from '@chessbook/domain/repertoire/move-source';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import {
  PROPERTY_RUNS,
  randomLines,
  randomSide,
  repertoireMovesOf,
} from '../../infrastructure/testing/random-repertoire';
import { moveKey, type RepertoireAnalysis } from './repertoire-analysis';
import { buildRepertoireGraph, unreachableMoves, type RepertoireGraph } from './repertoire-graph';
import { selectTrimmable } from './trim-selection';

interface MoveTraits {
  readonly source: MoveSource;
  /** undefined: incidence not known */
  readonly incidence: number | undefined;
}

describe('trim selection properties', () => {
  it('should only select non-manual moves with a known incidence below half the threshold', () => {
    fc.assert(
      fc.property(randomRepertoire(), threshold(), ({ graph, analysis }, limit) => {
        const selected = selectTrimmable(graph, analysis, limit);

        const offending = selected.filter((move) => {
          const incidence = analysis.moveIncidence[moveKey(move.epd, move.uci)];
          return move.source === 'manual' || incidence === undefined || incidence >= limit / 2;
        });
        expect(offending).toEqual([]);
      }),
      PROPERTY_RUNS,
    );
  });

  it('should leave every kept move reachable from the start', () => {
    fc.assert(
      fc.property(randomRepertoire(), threshold(), ({ graph, analysis }, limit) => {
        const selected = new Set(selectTrimmable(graph, analysis, limit).map((move) => move.id));

        const kept = graph.moves.filter((move) => !selected.has(move.id));

        expect(unreachableMoves(buildRepertoireGraph(graph.side, kept))).toEqual([]);
      }),
      PROPERTY_RUNS,
    );
  });

  it('should select at least the same moves with a higher threshold', () => {
    fc.assert(
      fc.property(randomRepertoire(), threshold(), threshold(), ({ graph, analysis }, a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];

        const atLow = ids(selectTrimmable(graph, analysis, low));
        const atHigh = new Set(ids(selectTrimmable(graph, analysis, high)));

        expect(atLow.filter((id) => !atHigh.has(id))).toEqual([]);
      }),
      PROPERTY_RUNS,
    );
  });

  it('should select nothing when every move is manual', () => {
    fc.assert(
      fc.property(randomRepertoire('manual'), threshold(), ({ graph, analysis }, limit) => {
        expect(selectTrimmable(graph, analysis, limit)).toEqual([]);
      }),
      PROPERTY_RUNS,
    );
  });
});

function threshold(): fc.Arbitrary<number> {
  return fc.double({ min: 0, max: 1, noNaN: true });
}

/** A repertoire from random lines whose moves get a random source and (maybe unknown) incidence. */
function randomRepertoire(only?: MoveSource): fc.Arbitrary<{ graph: RepertoireGraph; analysis: RepertoireAnalysis }> {
  const traits = fc.record({
    source: only ? fc.constant(only) : fc.constantFrom<MoveSource>('manual', 'autofill', 'import'),
    incidence: fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: undefined }),
  });
  return fc
    .tuple(randomLines(), randomSide(), fc.array(traits, { minLength: 60, maxLength: 60 }))
    .map(([lines, side, moveTraits]) => repertoireWith(lines, side, moveTraits));
}

function repertoireWith(lines: readonly Line[], side: Side, traits: readonly MoveTraits[]) {
  const traitOf = (index: number): MoveTraits => traits[index % traits.length]!;
  const moves = repertoireMovesOf(side, lines, { source: (index) => traitOf(index).source });
  const moveIncidence = Object.fromEntries(
    moves.flatMap((move, index) => {
      const { incidence } = traitOf(index);
      return incidence === undefined ? [] : [[moveKey(move.epd, move.uci), incidence]];
    }),
  );
  const analysis: RepertoireAnalysis = { complete: true, coverage: 0, positions: {}, moveIncidence, gaps: [] };
  return { graph: buildRepertoireGraph(side, moves), analysis };
}

function ids(moves: readonly RepertoireMove[]): string[] {
  return moves.map((move) => move.id);
}
