import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import { Uci } from '@chessbook/domain/chess/uci';
import { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import { SavedMove } from '@chessbook/domain/explorer/saved-move';
import {
  isStreaming,
  MAX_PENDING_POLLS,
  PENDING_POLL_MS,
  pendingPollDelay,
  withMoveAction,
  withSavedMove,
} from './position-report';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';
const E4 = SavedMove.parse({
  uci: 'e2e4',
  san: 'e4',
  epdAfter: AFTER_E4,
  mine: true,
  source: 'manual',
  disabled: false,
});

describe('position report polling', () => {
  it('should keep streaming while only the position evaluation is pending', () => {
    expect([
      isStreaming(report({})),
      isStreaming(report({ pending: true })),
      isStreaming(report({ evaluationPending: true })),
    ]).toEqual([false, true, true]);
  });

  it('should poll a pending answer until the poll budget runs out', () => {
    expect([pendingPollDelay(true, 0), pendingPollDelay(true, MAX_PENDING_POLLS), pendingPollDelay(false, 0)]).toEqual([
      PENDING_POLL_MS,
      false,
      false,
    ]);
  });
});

describe('withMoveAction', () => {
  it('should remove the move and take its candidate out of the repertoire', () => {
    const before = report({ savedMoves: [E4], candidates: [candidate('e2e4', true)] });

    expect(withMoveAction(before, { kind: 'remove', epd: before.epd, uci: 'e2e4' })).toEqual({
      ...before,
      savedMoves: [],
      candidates: [candidate('e2e4', false)],
    });
  });

  it('should disable the move', () => {
    const before = report({ savedMoves: [E4] });

    expect(withMoveAction(before, { kind: 'disable', epd: before.epd, uci: 'e2e4', disabled: true })).toEqual({
      ...before,
      savedMoves: [{ ...E4, disabled: true }],
    });
  });

  it('should set the note and clear it if empty', () => {
    const before = report({ savedMoves: [{ ...E4, note: 'old' }] });

    expect([
      withMoveAction(before, { kind: 'note', epd: before.epd, uci: 'e2e4', text: 'Main line' }).savedMoves,
      withMoveAction(before, { kind: 'note', epd: before.epd, uci: 'e2e4', text: '' }).savedMoves,
    ]).toEqual([[{ ...E4, note: 'Main line' }], [{ ...E4, note: undefined }]]);
  });
});

describe('withSavedMove', () => {
  it('should add the last move of the line as a saved manual move', () => {
    const before = report({ candidates: [candidate('e2e4', false)] });

    expect(withSavedMove(before, [Uci.parse('e2e4')])).toEqual({
      ...before,
      savedMoves: [E4],
      candidates: [candidate('e2e4', true)],
    });
  });

  it('should skip if the move is already saved', () => {
    const before = report({ savedMoves: [E4] });

    expect(withSavedMove(before, [Uci.parse('e2e4')])).toBe(before);
  });
});

function report(overrides: Partial<PositionReport>): PositionReport {
  const empty = { white: 0, draws: 0, black: 0 };
  return {
    epd: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -' as Epd,
    line: [],
    sanLine: [],
    sideToMove: 'white',
    myTurn: true,
    results: empty,
    masterResults: empty,
    evaluationPending: false,
    savedMoves: [],
    candidates: [],
    pending: false,
    ...overrides,
  };
}

function candidate(uci: string, inRepertoire: boolean): CandidateMove {
  return CandidateMove.parse({
    uci,
    san: 'e4',
    epdAfter: AFTER_E4,
    games: 10,
    moveProbability: 0.5,
    masterGames: 5,
    masterShare: 0.5,
    peer: { white: 1, draws: 0, black: 0 },
    evaluationPending: false,
    badges: [],
    inRepertoire,
  });
}
