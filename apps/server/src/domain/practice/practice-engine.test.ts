import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { legalUcis, playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import fc from 'fast-check';
import { answerPrompt, buildQueue, expectedMove, raiseHint, startPractice } from './practice-engine';
import { buildPracticeGraph, ownMoves } from './practice-graph';
import type { PracticeState } from './practice-session';

const NOW = new Date('2026-11-30T18:00:00.000Z');
const MODES: PracticeMode[] = ['individual', 'lines-every-time', 'lines-once-per-session'];

describe('practice engine', () => {
  it('should always finish with every card answered when answers are eventually correct', () => {
    fc.assert(
      fc.property(
        repertoireArbitrary(),
        fc.constantFrom(...MODES),
        fc.array(fc.nat(3), { maxLength: 20 }),
        fc.integer(),
        ({ side, moves }, mode, mistakes, seed) => {
          const graph = buildPracticeGraph({ id: 'r' as RepertoireId, side }, moves, new Map());
          const queue = buildQueue([graph], new Map(), NOW, undefined);
          const random = seededRandom(seed);
          const trace = [startPractice({ mode, side }, queue, [graph], random)];
          const budget = [...mistakes];
          while (trace.at(-1)?.prompt && trace.length < 5_000) {
            const state = trace.at(-1) as PracticeState;
            const extra = budget.shift() ?? 0;
            const misled = extra === 3 ? raiseHint(raiseHint(state)) : state;
            const attempt = extra > 0 && extra < 3 ? 'h1h8' : (expectedMove(misled, [graph])?.uci ?? 'h1h8');
            trace.push(answerPrompt(misled, attempt, [graph], random).state);
          }
          const last = trace.at(-1) as PracticeState;
          expect(last.prompt).toBeUndefined();
          expect(last.pending).toEqual([]);
          expect(
            trace.every((state) => new Set(state.pending.map(({ moveId }) => moveId)).size === state.pending.length),
          ).toBe(true);
          expect(queue.every(({ moveId }) => last.correctMoveIds.includes(moveId))).toBe(true);
        },
      ),
      // Each run plays a whole session (~5ms, far more under coverage): bounded to stay fast on CI.
      { numRuns: 50 },
    );
  });

  it('should only ever prompt own moves at positions reached through the repertoire', () => {
    fc.assert(
      fc.property(repertoireArbitrary(), fc.constantFrom(...MODES), ({ side, moves }, mode) => {
        const graph = buildPracticeGraph({ id: 'r' as RepertoireId, side }, moves, new Map());
        let state = startPractice({ mode, side }, buildQueue([graph], new Map(), NOW, undefined), [graph], () => 0);
        for (let step = 0; state.prompt && step < 1_000; step++) {
          const expected = expectedMove(state, [graph]);
          expect(expected?.mine).toBe(true);
          expect(state.board.line.length % 2).toEqual(side === 'white' ? 0 : 1);
          state = answerPrompt(state, expected?.uci ?? 'h1h8', [graph], () => 0).state;
        }
        expect(state.prompt).toBeUndefined();
      }),
    );
  });

  it('should order the queue by incidence', () => {
    fc.assert(
      fc.property(repertoireArbitrary(), ({ side, moves }) => {
        const graph = buildPracticeGraph({ id: 'r' as RepertoireId, side }, moves, new Map());
        const queue = buildQueue([graph], new Map(), NOW, undefined);
        const incidences = queue.map(({ moveId }) => {
          const move = ownMoves(graph).find(({ id }) => id === moveId) as RepertoireMove;
          return (graph.incidence.get(move.epd) ?? 0) * (graph.share.get(move.id) ?? 0);
        });
        expect(incidences).toEqual(incidences.toSorted((a, b) => b - a));
        expect(queue).toHaveLength(ownMoves(graph).length);
      }),
    );
  });
});

/** Random repertoire: a few random legal lines from the start merged into a tree. */
function repertoireArbitrary(): fc.Arbitrary<{ side: Side; moves: RepertoireMove[] }> {
  return fc
    .record({
      side: fc.constantFrom<Side>('white', 'black'),
      lines: fc.array(fc.array(fc.nat(), { minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 5 }),
    })
    .map(({ side, lines }) => ({ side, moves: mergeLines(side, lines) }));
}

function mergeLines(side: Side, lines: readonly number[][]): RepertoireMove[] {
  const moves = new Map<string, RepertoireMove>();
  for (const choices of lines) {
    let epd: Epd = START_EPD;
    for (const choice of choices) {
      const legal = legalUcis(epd);
      const uci = legal[choice % legal.length];
      const played = uci && playUci(epd, uci);
      if (!played) break;
      const key = `${played.epdBefore} ${played.uci}`;
      if (!moves.has(key)) {
        moves.set(key, {
          id: RepertoireMoveId.parse(`m${moves.size}`),
          repertoireId: 'r' as RepertoireId,
          epd: played.epdBefore,
          uci: played.uci,
          san: played.san,
          epdAfter: played.epdAfter,
          mine: played.side === side,
          source: 'manual',
          disabled: false,
          createdAt: NOW.toISOString(),
        });
      }
      epd = played.epdAfter;
    }
  }
  return [...moves.values()];
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
