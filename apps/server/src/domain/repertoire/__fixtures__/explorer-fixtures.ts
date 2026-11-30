import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { epdAfterLine, toStandardUci } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { ExplorerPosition } from '../../explorer/explorer-position';
import recorded from './explorer-1400-1600-blitz-rapid.json';

interface RawPosition {
  readonly white: number;
  readonly draws: number;
  readonly black: number;
  readonly opening: { readonly eco: string; readonly name: string } | null;
  readonly moves: readonly {
    readonly uci: string;
    readonly san: string;
    readonly white: number;
    readonly draws: number;
    readonly black: number;
    readonly opening: { readonly eco: string; readonly name: string } | null;
  }[];
}

/**
 * Lichess explorer answers recorded 2026-11-30 (band 1400,1600 · blitz,rapid; masters for 1.e4 c5), keyed by the
 * line (comma-separated UCI) that reaches the position. Converted to `ExplorerPosition`s keyed by EPD.
 */
export function recordedLichess(): Record<string, ExplorerPosition> {
  return convert(recorded.lichess as Record<string, RawPosition>);
}

export function recordedMasters(): Record<string, ExplorerPosition> {
  return convert(recorded.masters as Record<string, RawPosition>);
}

export function epdOf(line: string): Epd {
  const epd = epdAfterLine((line === '' ? [] : line.split(',')) as Line);
  if (!epd) throw new Error(`illegal fixture line ${line}`);
  return epd;
}

function convert(raw: Record<string, RawPosition>): Record<string, ExplorerPosition> {
  return Object.fromEntries(
    Object.entries(raw).map(([line, position]) => [epdOf(line), toPosition(epdOf(line), position)]),
  );
}

function toPosition(epd: Epd, raw: RawPosition): ExplorerPosition {
  return {
    results: { white: raw.white, draws: raw.draws, black: raw.black },
    openingName: raw.opening?.name,
    eco: raw.opening?.eco,
    topGames: [],
    moves: raw.moves.flatMap((move) => {
      const uci = toStandardUci(epd, move.uci);
      if (!uci) return [];
      return [
        {
          uci,
          san: move.san as San,
          results: { white: move.white, draws: move.draws, black: move.black },
          openingName: move.opening?.name,
          eco: move.opening?.eco,
        },
      ];
    }),
  };
}
