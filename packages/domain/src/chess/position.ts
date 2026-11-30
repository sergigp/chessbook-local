import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen, INITIAL_FEN } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import type { Move } from 'chessops/types';
import type { Epd } from './epd';
import type { Line } from './line';
import type { San } from './san';
import type { Side } from './side';
import type { Uci } from './uci';

export interface PlayedMove {
  readonly uci: Uci;
  readonly san: San;
  readonly epdBefore: Epd;
  readonly epdAfter: Epd;
  readonly side: Side;
}

/** Parses any FEN or EPD into a normalised EPD. Undefined when illegal. */
export function toEpd(fenOrEpd: string): Epd | undefined {
  const position = positionFromFen(fenOrEpd);
  return position ? epdOf(position) : undefined;
}

export function sideToMove(epd: Epd): Side {
  return epd.split(' ')[1] === 'w' ? 'white' : 'black';
}

/** Plays a move (standard or king-to-rook castling UCI) on a position. Undefined when illegal. */
export function playUci(epd: Epd, uci: string): PlayedMove | undefined {
  const position = positionFromFen(epd);
  const move = position && parseLegal(position, uci);
  if (!position || !move) return undefined;
  return play(position, move);
}

/** Plays a SAN move. Undefined when illegal or ambiguous. */
export function playSan(epd: Epd, san: string): PlayedMove | undefined {
  const position = positionFromFen(epd);
  const move = position && parseSan(position, san);
  if (!position || !move) return undefined;
  return play(position, move);
}

/** Plays a line from the initial position. Undefined when any move is illegal. */
export function playLine(line: Line, from: Epd = epdOf(Chess.default())): PlayedMove[] | undefined {
  const played: PlayedMove[] = [];
  let current = from;
  for (const uci of line) {
    const move = playUci(current, uci);
    if (!move) return undefined;
    played.push(move);
    current = move.epdAfter;
  }
  return played;
}

/** EPD reached after a line (start position for an empty line). */
export function epdAfterLine(line: Line): Epd | undefined {
  const played = playLine(line);
  if (!played) return undefined;
  return played.at(-1)?.epdAfter ?? (toEpd(INITIAL_FEN) as Epd);
}

/** Converts king-to-rook castling (lichess explorer style) to standard UCI. */
export function toStandardUci(epd: Epd, uci: string): Uci | undefined {
  return playUci(epd, uci)?.uci;
}

export function legalUcis(epd: Epd): Uci[] {
  const position = positionFromFen(epd);
  if (!position) return [];
  return [...position.allDests()]
    .flatMap(([from, dests]) =>
      [...dests].flatMap((to) => {
        const base = { from, to };
        const isPromotion = position.board.pawn.has(from) && (to >> 3 === 7 || to >> 3 === 0);
        const moves: Move[] = isPromotion
          ? (['queen', 'rook', 'bishop', 'knight'] as const).map((promotion) => ({ ...base, promotion }))
          : [base];
        return moves.map((move) => play(position, move).uci);
      }),
    )
    .filter((uci, index, all) => all.indexOf(uci) === index);
}

function positionFromFen(fenOrEpd: string): Chess | undefined {
  const parts = fenOrEpd.trim().split(/\s+/);
  const fen = parts.length === 4 ? `${parts.join(' ')} 0 1` : parts.join(' ');
  const setup = parseFen(fen);
  if (setup.isErr) return undefined;
  const position = Chess.fromSetup(setup.value);
  return position.isOk ? position.value : undefined;
}

function epdOf(position: Chess): Epd {
  return makeFen(position.toSetup(), { epd: true }) as Epd;
}

function parseLegal(position: Chess, uci: string): Move | undefined {
  const move = parseUci(uci);
  if (!move || !('from' in move)) return undefined;
  const normalized = normalizeMove(position, move);
  return position.isLegal(normalized) ? normalized : undefined;
}

function play(position: Chess, move: Move): PlayedMove {
  const epdBefore = epdOf(position);
  const side: Side = position.turn;
  const san = makeSan(position, move) as San;
  const uci = standardUci(position, move);
  const next = position.clone();
  next.play(move);
  return { uci, san, epdBefore, epdAfter: epdOf(next), side };
}

function standardUci(position: Chess, move: Move): Uci {
  if (!('from' in move)) return makeUci(move) as Uci;
  const isKing = position.board.king.has(move.from);
  const isCastle = isKing && position.board[position.turn].has(move.to) && position.board.rook.has(move.to);
  if (!isCastle) return makeUci(move) as Uci;
  const rank = move.from >> 3;
  const toFile = move.to > move.from ? 6 : 2;
  return makeUci({ from: move.from, to: rank * 8 + toFile }) as Uci;
}
