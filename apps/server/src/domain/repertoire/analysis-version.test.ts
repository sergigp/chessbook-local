import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { analysisVersion } from './analysis-version';

const MOVES = [move('m1', 'e2e4'), move('m2', 'd2d4')];

describe('analysisVersion', () => {
  it('should be a 16 digit hash and the move count', () => {
    expect(analysisVersion(MOVES, 0.01, '1400,1600|blitz,rapid', 1.5)).toMatch(/^[0-9a-f]{16}-2$/);
  });

  it('should not depend on the order of the moves', () => {
    expect(analysisVersion(MOVES.toReversed(), 0.01, 'band', 1.5)).toEqual(analysisVersion(MOVES, 0.01, 'band', 1.5));
  });

  it.each<[string, readonly RepertoireMove[], number, string]>([
    ['the threshold', MOVES, 0.02, 'band'],
    ['the band', MOVES, 0.01, 'other band'],
    [
      'a disabled flag',
      [MOVES[0] as RepertoireMove, { ...(MOVES[1] as RepertoireMove), disabled: true }],
      0.01,
      'band',
    ],
    [
      'the side of a move',
      [MOVES[0] as RepertoireMove, { ...(MOVES[1] as RepertoireMove), mine: false }],
      0.01,
      'band',
    ],
    ['a move', [MOVES[0] as RepertoireMove, move('m2', 'c2c4')], 0.01, 'band'],
    [
      'the position of a move',
      [MOVES[0] as RepertoireMove, { ...(MOVES[1] as RepertoireMove), epd: 'other' as Epd }],
      0.01,
      'band',
    ],
    ['the moves', [MOVES[0] as RepertoireMove], 0.01, 'band'],
  ])('should change with %s', (_, moves, threshold, band) => {
    expect(analysisVersion(moves, threshold, band, 1.5)).not.toEqual(analysisVersion(MOVES, 0.01, 'band', 1.5));
  });

  it('should change with the winning threshold', () => {
    expect(analysisVersion(MOVES, 0.01, 'band', 2)).not.toEqual(analysisVersion(MOVES, 0.01, 'band', 1.5));
  });

  it('should keep the threshold and the band apart', () => {
    expect(analysisVersion([], 1, '23', 1.5)).not.toEqual(analysisVersion([], 12, '3', 1.5));
  });

  it('should hash every character of the inputs', () => {
    expect(analysisVersion([], 0.01, 'band a', 1.5)).not.toEqual(analysisVersion([], 0.01, 'band b', 1.5));
  });
});

function move(id: string, uci: string): RepertoireMove {
  return {
    id: RepertoireMoveId.parse(id),
    repertoireId: 'r-1' as RepertoireId,
    epd: 'start' as Epd,
    uci: uci as Uci,
    san: uci as San,
    epdAfter: `after ${uci}` as Epd,
    mine: true,
    source: 'manual',
    disabled: false,
    createdAt: '2026-11-30T00:00:00.000Z',
  };
}
