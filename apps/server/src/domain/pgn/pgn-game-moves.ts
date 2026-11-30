import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { playSan, toEpd, type PlayedMove } from '@chessbook/domain/chess/position';
import type { PgnGame, PgnMoveNode } from './pgn-game';

export interface PgnPlayedMove extends PlayedMove {
  /** Comments written after the move, joined by new lines. */
  readonly comment?: string | undefined;
}

export interface PgnGameMoves {
  /** Depth first, main line before variations. A position reached twice yields its moves twice. */
  readonly moves: readonly PgnPlayedMove[];
  /** Readable messages for skipped games and lines. */
  readonly errors: readonly string[];
}

const STANDARD_VARIANTS = ['standard', 'chess', 'from position'];

/**
 * Plays every line of a game from the standard starting position. A game set up from another position or of another
 * variant is skipped; an illegal move skips the rest of its line. `index` (0-based) labels the error messages.
 */
export function pgnGameMoves(game: PgnGame, index: number): PgnGameMoves {
  const label = gameLabel(game, index);
  const skipReason = unsupportedReason(game);
  if (skipReason) return { moves: [], errors: [`${label}: skipped, ${skipReason}`] };
  return playNodes(START_EPD, game.moves, 0, label);
}

function unsupportedReason(game: PgnGame): string | undefined {
  const variant = game.headers.get('Variant');
  if (variant && !STANDARD_VARIANTS.includes(variant.trim().toLowerCase())) return `unsupported variant ${variant}`;
  const fen = game.headers.get('FEN');
  if (fen !== undefined && toEpd(fen) !== START_EPD) return 'it does not start from the standard position';
  return undefined;
}

function playNodes(epd: Epd, nodes: readonly PgnMoveNode[], ply: number, label: string): PgnGameMoves {
  const lines = nodes.map((node) => playNode(epd, node, ply, label));
  return { moves: lines.flatMap((line) => line.moves), errors: lines.flatMap((line) => line.errors) };
}

function playNode(epd: Epd, node: PgnMoveNode, ply: number, label: string): PgnGameMoves {
  const played = playSan(epd, node.san);
  if (!played) {
    return { moves: [], errors: [`${label}: illegal move ${moveLabel(ply, node.san)}, rest of the line skipped`] };
  }
  const rest = playNodes(played.epdAfter, node.children, ply + 1, label);
  const comment = node.comments.join('\n') || undefined;
  return { moves: [{ ...played, comment }, ...rest.moves], errors: rest.errors };
}

function gameLabel(game: PgnGame, index: number): string {
  const event = game.headers.get('Event');
  return event && event !== '?' ? `Game ${index + 1} (${event})` : `Game ${index + 1}`;
}

function moveLabel(ply: number, san: string): string {
  return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'} ${san}`;
}
