import { parseFen } from 'chessops/fen';
import type { Board } from 'chessops/board';
import type { SquareSet } from 'chessops/squareSet';
import type { Role, Square } from 'chessops/types';
import { makeSquare } from 'chessops/util';
import { epdToFen, type Epd } from '@chessbook/domain/chess/epd';
import { opposite, type Side } from '@chessbook/domain/chess/side';
import type { PositionAssessment, SideAssessment } from '@chessbook/domain/explorer/position-assessment';

const POINTS: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

const FILES = 'abcdefgh';

/** Home squares of the kings that count as "in the centre" (d- and e-file). */
const CENTRE_HOMES: Record<Side, readonly Square[]> = { white: [3, 4], black: [59, 60] };

/** Starting squares of the knights and bishops. */
const MINOR_HOMES: Record<Side, readonly Square[]> = { white: [1, 2, 5, 6], black: [57, 58, 61, 62] };

/** King files where pawns are expected to shield a castled (or flank) king. */
const FLANK_FILES = [0, 1, 2, 5, 6, 7];

const MIN_SHIELD_PAWNS = 2;

const DEVELOPMENT_LAG = 2;

/** A position as the rules see it: the board and which sides may still castle. */
interface Setup {
  readonly board: Board;
  readonly castlingRights: SquareSet;
}

/** Material, strengths and weaknesses of both sides, from `side`'s point of view (pure, chessops board). */
export function assessPosition(epd: Epd, side: Side): PositionAssessment {
  const setup = parseFen(epdToFen(epd)).unwrap();
  return {
    material: materialSentence(material(setup.board, side) - material(setup.board, opposite(side))),
    mine: assessSide(setup, side),
    theirs: assessSide(setup, opposite(side)),
  };
}

function assessSide(setup: Setup, side: Side): SideAssessment {
  const pawns = ownPawns(setup.board, side);
  const enemyPawns = ownPawns(setup.board, opposite(side));
  return {
    strengths: pawns.filter((pawn) => isPassed(pawn, enemyPawns)).map((pawn) => `Passed pawn on ${pawn.name}`),
    weaknesses: [
      ...(isKingInCentre(setup, side) ? ['King still in the centre'] : []),
      ...(hasFewShieldingPawns(setup.board, side, pawns) ? ['Few pawns shielding the king'] : []),
      ...developmentLag(setup.board, side),
      ...doubledFiles(pawns).map((file) => `Doubled pawns on the ${FILES[file]}-file`),
      ...pawns.filter((pawn) => isIsolated(pawn, pawns)).map((pawn) => `Isolated pawn on ${pawn.name}`),
      ...pawns.filter((pawn) => isBackward(pawn, pawns, enemyPawns)).map((pawn) => `Backward pawn on ${pawn.name}`),
    ],
  };
}

/** A pawn seen from its own side: `rank` counts from that side's back rank (0..7). */
interface Pawn {
  readonly file: number;
  readonly rank: number;
  readonly name: string;
}

/** `side`'s pawns, a-file to h-file, then from the side's back rank forwards; ranks from `side`'s view. */
function ownPawns(board: Board, side: Side): Pawn[] {
  return [...board.pieces(side, 'pawn')]
    .map((square) => ({ file: square & 7, rank: relativeRank(square, side), name: makeSquare(square) }))
    .toSorted((a, b) => a.file - b.file || a.rank - b.rank);
}

/** No enemy pawn ahead of it on its own or an adjacent file (enemy ranks are from their own side's view). */
function isPassed(pawn: Pawn, enemyPawns: readonly Pawn[]): boolean {
  return !enemyPawns.some((enemy) => Math.abs(enemy.file - pawn.file) <= 1 && 7 - enemy.rank > pawn.rank);
}

function isIsolated(pawn: Pawn, pawns: readonly Pawn[]): boolean {
  return !pawns.some((other) => Math.abs(other.file - pawn.file) === 1);
}

/** Not isolated, every neighbour further advanced, and its square in front attacked by an enemy pawn. */
function isBackward(pawn: Pawn, pawns: readonly Pawn[], enemyPawns: readonly Pawn[]): boolean {
  const neighbours = pawns.filter((other) => Math.abs(other.file - pawn.file) === 1);
  const attacked = enemyPawns.some(
    (enemy) => Math.abs(enemy.file - pawn.file) === 1 && 7 - enemy.rank === pawn.rank + 2,
  );
  return neighbours.length > 0 && neighbours.every((other) => other.rank > pawn.rank) && attacked;
}

function doubledFiles(pawns: readonly Pawn[]): number[] {
  return [...new Set(pawns.map((pawn) => pawn.file))].filter(
    (file) => pawns.filter((pawn) => pawn.file === file).length >= 2,
  );
}

/** On its d- or e-file home square, no castling right left, and the other side still has a queen. */
function isKingInCentre({ board, castlingRights }: Setup, side: Side): boolean {
  const king = board.kingOf(side);
  const backRank = side === 'white' ? 0 : 7;
  const canCastle = [...castlingRights].some((square) => square >> 3 === backRank);
  const queens = board.pieces(opposite(side), 'queen');
  return king !== undefined && CENTRE_HOMES[side].includes(king) && !canCastle && queens.nonEmpty();
}

/** On a flank file with fewer than two own pawns on its own and adjacent files, in the two ranks in front of it. */
function hasFewShieldingPawns(board: Board, side: Side, pawns: readonly Pawn[]): boolean {
  const king = board.kingOf(side);
  if (king === undefined || !FLANK_FILES.includes(king & 7)) return false;
  const file = king & 7;
  const rank = relativeRank(king, side);
  const shield = pawns.filter(
    (pawn) => Math.abs(pawn.file - file) <= 1 && (pawn.rank === rank + 1 || pawn.rank === rank + 2),
  );
  return shield.length < MIN_SHIELD_PAWNS;
}

function developmentLag(board: Board, side: Side): string[] {
  const atHome = minorsAtHome(board, side);
  return atHome - minorsAtHome(board, opposite(side)) >= DEVELOPMENT_LAG
    ? [`Behind in development (${atHome} minor pieces at home)`]
    : [];
}

function minorsAtHome(board: Board, side: Side): number {
  const minors = board.knight.union(board.bishop).intersect(board[side]);
  return MINOR_HOMES[side].filter((square) => minors.has(square)).length;
}

function relativeRank(square: Square, side: Side): number {
  return side === 'white' ? square >> 3 : 7 - (square >> 3);
}

function material(board: Board, side: Side): number {
  return [...board[side]].reduce((sum, square) => sum + POINTS[board.getRole(square) ?? 'king'], 0);
}

function materialSentence(balance: number): string {
  if (balance === 0) return 'Material is level';
  const points = `${Math.abs(balance)} ${Math.abs(balance) === 1 ? 'point' : 'points'}`;
  return `You are ${balance > 0 ? 'up' : 'down'} ${points} of material`;
}
