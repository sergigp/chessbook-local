import { Chess } from 'chessops/chess';
import { chessgroundDests } from 'chessops/compat';
import { parseFen } from 'chessops/fen';
import { parseSquare } from 'chessops/util';
import type { Key } from '@lichess-org/chessground/types';
import { playUci } from '@chessbook/domain/chess/position';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';

const PROMOTION_LETTER: Record<PromotionRole, string> = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' };

export type PromotionRole = 'queen' | 'rook' | 'bishop' | 'knight';

/** What chessground needs to render a position: piece placement, side to move, legal destinations, check. */
export interface BoardPosition {
  readonly fen: string;
  readonly turnColor: Side;
  readonly dests: Map<Key, Key[]>;
  readonly check: boolean;
}

/** Describes an EPD (or FEN) for chessground. Undefined when the position is invalid. */
export function describeBoard(epd: string): BoardPosition | undefined {
  const position = positionOf(epd);
  if (!position) return undefined;
  return {
    fen: epd.split(' ')[0] ?? '',
    turnColor: position.turn,
    dests: chessgroundDests(position) as Map<Key, Key[]>,
    check: position.isCheck(),
  };
}

/** `e2e4` → `['e2', 'e4']` (promotion suffix dropped). */
export function uciSquares(uci: string): [Key, Key] {
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key];
}

/** True when moving `from` → `to` is a pawn reaching the last rank. */
export function isPromotion(epd: string, from: Key, to: Key): boolean {
  const position = positionOf(epd);
  const fromSquare = parseSquare(from);
  if (!position || fromSquare === undefined) return false;
  const rank = to[1];
  return position.board.pawn.has(fromSquare) && (rank === '1' || rank === '8');
}

/**
 * Standard UCI for a board gesture, undefined when illegal.
 * King-to-rook drags (`e1h1`) become standard castling (`e1g1`).
 */
export function gestureToUci(epd: string, from: Key, to: Key, promotion?: PromotionRole): Uci | undefined {
  const suffix = promotion ? PROMOTION_LETTER[promotion] : '';
  return playUci(epd as Epd, `${from}${to}${suffix}`)?.uci;
}

/** Board-only FEN after a move, undefined when illegal. */
export function boardFenAfter(epd: string, uci: string): string | undefined {
  return playUci(epd as Epd, uci)?.epdAfter.split(' ')[0];
}

/** Classifies a move for sound and highlight purposes. Undefined when illegal. */
export function moveKind(epd: string, uci: string): 'move' | 'capture' | 'castle' | 'check' | undefined {
  const played = playUci(epd as Epd, uci);
  if (!played) return undefined;
  if (played.san.includes('+') || played.san.includes('#')) return 'check';
  if (played.san.startsWith('O-O')) return 'castle';
  return played.san.includes('x') ? 'capture' : 'move';
}

function positionOf(epdOrFen: string): Chess | undefined {
  const parts = epdOrFen.trim().split(/\s+/);
  const fen = parts.length === 4 ? `${parts.join(' ')} 0 1` : parts.join(' ');
  const setup = parseFen(fen);
  if (setup.isErr) return undefined;
  const position = Chess.fromSetup(setup.value);
  return position.isOk ? position.value : undefined;
}
