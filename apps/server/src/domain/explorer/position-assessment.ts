import { parseFen } from 'chessops/fen';
import type { Board } from 'chessops/board';
import type { Role } from 'chessops/types';
import { epdToFen, type Epd } from '@chessbook/domain/chess/epd';
import { opposite, type Side } from '@chessbook/domain/chess/side';
import type { PositionAssessment } from '@chessbook/domain/explorer/position-assessment';

const POINTS: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

/** Material, strengths and weaknesses of both sides, from `side`'s point of view (pure, chessops board). */
export function assessPosition(epd: Epd, side: Side): PositionAssessment {
  const board = parseFen(epdToFen(epd)).unwrap().board;
  return {
    material: materialSentence(material(board, side) - material(board, opposite(side))),
    mine: { strengths: [], weaknesses: [] },
    theirs: { strengths: [], weaknesses: [] },
  };
}

function material(board: Board, side: Side): number {
  return [...board[side]].reduce((sum, square) => sum + POINTS[board.getRole(square) ?? 'king'], 0);
}

function materialSentence(balance: number): string {
  if (balance === 0) return 'Material is level';
  const points = `${Math.abs(balance)} ${Math.abs(balance) === 1 ? 'point' : 'points'}`;
  return `You are ${balance > 0 ? 'up' : 'down'} ${points} of material`;
}
