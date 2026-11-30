import { emptyHeaders, parseComment, parsePgn, type Node, type PgnNodeData } from 'chessops/pgn';
import type { PgnGame, PgnMoveNode } from './pgn-game';

/** Parses every game of a PGN text, keeping nested variations and comments. Invalid tokens are skipped. */
export function parsePgnGames(text: string): PgnGame[] {
  return parsePgn(text, emptyHeaders).map((game) => ({
    headers: new Map(game.headers),
    moves: toMoveNodes(game.moves),
  }));
}

function toMoveNodes(node: Node<PgnNodeData>): PgnMoveNode[] {
  return node.children.map((child) => ({
    san: child.data.san,
    comments: (child.data.comments ?? []).map(commentText).filter((text) => text !== ''),
    children: toMoveNodes(child),
  }));
}

function commentText(comment: string): string {
  return parseComment(comment)
    .text.split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '')
    .join('\n');
}
