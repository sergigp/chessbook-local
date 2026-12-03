import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { answerPrompt, buildQueue, startPractice, type RandomSource } from './practice-engine';
import { buildPracticeGraph, type PracticeGraph } from './practice-graph';
import type { PendingCard, PracticeState } from './practice-session';

const NOW = new Date('2026-11-30T18:00:00.000Z');
const REPERTOIRE = 'r-1' as RepertoireId;

// White: 1.e4 (e4), then 1…e5 (60%) 2.Nf3 (nf3) 2…Nc6 3.Bc4 (bc4), or 1…c5 (40%) 2.Nf3 (sicilian).
const LINES = {
  e4: 'e2e4',
  nf3: 'e2e4,e7e5,g1f3',
  bc4: 'e2e4,e7e5,g1f3,b8c6,f1c4',
  sicilian: 'e2e4,c7c5,g1f3',
};

describe('practice engine', () => {
  it('should pick the opponent reply by its probability in individual mode', () => {
    const graph = openingGraph();
    const queue = buildQueue([graph], new Map(), NOW, undefined);
    const start = startPractice({ mode: 'individual', side: 'white' }, queue, [graph], always(0));

    const likely = answerPrompt(start, 'e2e4', [graph], always(0.59)).state;
    const unlikely = answerPrompt(start, 'e2e4', [graph], always(0.6)).state;

    expect([board(likely), board(unlikely)]).toEqual([
      { line: ['e2e4', 'e7e5'], moveId: idOf(graph, LINES.nf3) },
      { line: ['e2e4', 'c7c5'], moveId: idOf(graph, LINES.sicilian) },
    ]);
  });

  it('should only reply towards positions whose own move is still pending in individual mode', () => {
    const graph = openingGraph();
    const queue = [card(graph, LINES.e4), card(graph, LINES.sicilian)];
    const start = startPractice({ mode: 'individual', side: 'white' }, queue, [graph], always(0));

    const answered = answerPrompt(start, 'e2e4', [graph], always(0)).state;

    expect(board(answered)).toEqual({ line: ['e2e4', 'c7c5'], moveId: idOf(graph, LINES.sicilian) });
  });

  it('should play the most likely line to its leaf in complete lines mode', () => {
    const graph = openingGraph();
    const queue = buildQueue([graph], new Map(), NOW, undefined);

    const start = startPractice({ mode: 'lines-every-time', side: 'white' }, queue, [graph], always(0));
    const first = answerPrompt(start, 'e2e4', [graph], always(0)).state;
    const second = answerPrompt(first, 'g1f3', [graph], always(0)).state;

    const plan = LINES.bc4.split(',');
    expect([start.prompt?.plan, board(start), board(first), board(second)]).toEqual([
      plan,
      { line: [], moveId: idOf(graph, LINES.e4) },
      { line: ['e2e4', 'e7e5'], moveId: idOf(graph, LINES.nf3) },
      { line: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], moveId: idOf(graph, LINES.bc4) },
    ]);
  });

  it('should head for pending cards before more likely replies when planning a line', () => {
    const graph = openingGraph();
    const queue = [card(graph, LINES.e4), card(graph, LINES.sicilian)];

    const start = startPractice({ mode: 'lines-every-time', side: 'white' }, queue, [graph], always(0));
    const answered = answerPrompt(start, 'e2e4', [graph], always(0)).state;

    expect([start.prompt?.plan, board(answered)]).toEqual([
      LINES.sicilian.split(','),
      { line: ['e2e4', 'c7c5'], moveId: idOf(graph, LINES.sicilian) },
    ]);
  });

  it('should ask the line again from the start every time but auto play known moves once per session', () => {
    const graph = openingGraph();
    const queue = [card(graph, LINES.e4), card(graph, LINES.nf3), card(graph, LINES.sicilian)];

    const states = (['lines-every-time', 'lines-once-per-session'] as const).map((mode) => {
      const start = startPractice({ mode, side: 'white' }, queue, [graph], always(0));
      const first = answerPrompt(start, 'e2e4', [graph], always(0)).state;
      const second = answerPrompt(first, 'g1f3', [graph], always(0)).state;
      return answerPrompt(second, 'f1c4', [graph], always(0)).state;
    });

    expect(states.map(board)).toEqual([
      { line: [], moveId: idOf(graph, LINES.e4) },
      { line: ['e2e4', 'c7c5'], moveId: idOf(graph, LINES.sicilian) },
    ]);
  });

  it('should re-plan from the played move when an alternative own move is answered', () => {
    const lines = { g1f3: 'e2e4,e7e5,g1f3,b8c6,f1c4', f1c4: 'e2e4,e7e5,f1c4,g8f6,d2d3' };
    const graph = graphOf('white', Object.values(lines));
    const queue = buildQueue([graph], new Map(), NOW, undefined);
    const start = startPractice({ mode: 'lines-every-time', side: 'white' }, queue, [graph], always(0));
    const first = answerPrompt(start, 'e2e4', [graph], always(0)).state;
    const planned = first.prompt?.plan[2];
    const alternative = planned === 'g1f3' ? 'f1c4' : 'g1f3';

    const answered = answerPrompt(first, alternative, [graph], always(0));

    expect(answered.effects).toEqual([
      {
        kind: 'review',
        moveId: idOf(graph, `e2e4,e7e5,${alternative}`),
        grade: 'good',
        outcome: 'correct',
        firstInSession: true,
      },
    ]);
    expect(board(answered.state)).toEqual({
      line: lines[alternative].split(',').slice(0, 4),
      moveId: idOf(graph, lines[alternative]),
    });
  });

  it('should grade by mistakes and re-ask a failed card at the end, at most twice', () => {
    const graph = graphOf('white', [LINES.e4]);
    const e4 = idOf(graph, LINES.e4);
    let state = startPractice({ mode: 'individual', side: 'white' }, [card(graph, LINES.e4)], [graph], always(0));
    const effects: unknown[] = [];
    const answer = (uci: string) => {
      const outcome = answerPrompt(state, uci, [graph], always(0));
      state = outcome.state;
      effects.push(...outcome.effects);
    };

    answer('d2d4');
    answer('d2d4');
    answer('e2e4');
    const afterFirst = state.pending;
    answer('d2d4');
    answer('e2e4');
    answer('d2d4');
    answer('e2e4');

    expect(afterFirst).toEqual([{ moveId: e4, repertoireId: REPERTOIRE, retry: true }]);
    expect(effects).toEqual([
      { kind: 'mistake', moveId: e4 },
      { kind: 'mistake', moveId: e4 },
      { kind: 'review', moveId: e4, grade: 'again', outcome: 'correct', firstInSession: true },
      { kind: 'mistake', moveId: e4 },
      { kind: 'review', moveId: e4, grade: 'hard', outcome: 'correct', firstInSession: false },
      { kind: 'mistake', moveId: e4 },
      { kind: 'review', moveId: e4, grade: 'hard', outcome: 'correct', firstInSession: false },
    ]);
    expect({ prompt: state.prompt, pending: state.pending, correct: state.correct, wrong: state.wrong }).toEqual({
      prompt: undefined,
      pending: [],
      correct: 3,
      wrong: 4,
    });
  });

  it('should answer on the board of the prompted repertoire', () => {
    const white = graphOf('white', [LINES.e4]);
    const black = { ...graphOf('black', ['e2e4,c7c5']), repertoireId: 'r-2' as RepertoireId };
    const queue = [{ moveId: idOf(black, 'e2e4,c7c5'), repertoireId: black.repertoireId, retry: false }];
    const start = startPractice({ mode: 'individual', side: 'black' }, queue, [white, black], always(0));

    const answered = answerPrompt(start, 'c7c5', [white, black], always(0));

    expect(answered.effects).toEqual([
      { kind: 'review', moveId: idOf(black, 'e2e4,c7c5'), grade: 'good', outcome: 'correct', firstInSession: true },
    ]);
  });

  it('should accept castling written king takes rook', () => {
    const graph = graphOf('white', ['e2e4,e7e5,g1f3,b8c6,f1c4,g8f6,e1g1']);
    const castle = idOf(graph, 'e2e4,e7e5,g1f3,b8c6,f1c4,g8f6,e1g1');
    const start = startPractice(
      { mode: 'individual', side: 'white' },
      [{ moveId: RepertoireMoveId.parse(castle), repertoireId: REPERTOIRE, retry: false }],
      [graph],
      always(0),
    );

    expect(answerPrompt(start, 'e1h1', [graph], always(0)).effects).toEqual([
      { kind: 'review', moveId: castle, grade: 'good', outcome: 'correct', firstInSession: true },
    ]);
  });

  it('should only move on when answered without a prompt', () => {
    const graph = graphOf('white', [LINES.e4]);
    const done = startPractice({ mode: 'individual', side: 'white' }, [], [graph], always(0));

    expect(answerPrompt(done, 'e2e4', [graph], always(0))).toEqual({ state: done, effects: [] });
  });
});

function openingGraph(): PracticeGraph {
  const afterE4 = playLine(['e2e4'] as Line)?.at(-1)?.epdAfter as Epd;
  const probabilities = new Map([
    [
      afterE4,
      new Map([
        ['e7e5', 0.6],
        ['c7c5', 0.4],
      ]),
    ],
  ]);
  return graphOf('white', Object.values(LINES), probabilities);
}

function graphOf(side: Side, lines: readonly string[], probabilities = new Map()): PracticeGraph {
  const moves = new Map<string, RepertoireMove>();
  for (const line of lines) {
    for (const played of playLine(line.split(',') as Line) ?? []) {
      const key = `${played.epdBefore}|${played.uci}`;
      if (moves.has(key)) continue;
      moves.set(key, {
        id: RepertoireMoveId.parse(`m${moves.size}`),
        repertoireId: REPERTOIRE,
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
  }
  return buildPracticeGraph({ id: REPERTOIRE, side }, [...moves.values()], probabilities);
}

/** Id of the last move of a comma separated line. */
function idOf(graph: PracticeGraph, line: string): RepertoireMoveId {
  const last = playLine(line.split(',') as Line)?.at(-1);
  const move = graph.movesAt.get(last?.epdBefore as Epd)?.find(({ uci }) => uci === last?.uci);
  if (!move) throw new Error(`no move ending ${line}`);
  return move.id;
}

function card(graph: PracticeGraph, line: string): PendingCard {
  return { moveId: RepertoireMoveId.parse(idOf(graph, line)), repertoireId: graph.repertoireId, retry: false };
}

function board(state: PracticeState) {
  return { line: state.board.line, moveId: state.prompt?.moveId };
}

function always(value: number): RandomSource {
  return () => value;
}
