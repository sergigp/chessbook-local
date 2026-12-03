import type { Epd } from '@chessbook/domain/chess/epd';
import { playUci, sideToMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Plan } from '@chessbook/domain/explorer/plan';
import { totalGames } from '@chessbook/domain/explorer/results';
import type { ExplorerPosition } from './explorer-position';
import { Square } from '@chessbook/domain/explorer/square';

/** A position along the most played masters line, with its masters answer. */
export interface PlanStep {
  readonly epd: Epd;
  readonly position: ExplorerPosition;
}

export const MAX_PLANS = 7;
/** Moves expected less often than this along the line are not worth a plan. */
export const MIN_PLAN_FREQUENCY = 0.05;

type Role = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

interface Capture {
  readonly square: string;
}

interface Idea {
  readonly key: string;
  readonly from: string;
  readonly to: string;
  readonly text: string;
  readonly emphasis: string;
  readonly frequency: number;
}

/**
 * Typical plans of `side` from the masters main line: at each position where `side` moves, every masters move counts
 * with weight P(reaching the position along the main line) × its share of games there. Same from→to moves (and
 * castling) add up; the top 7 become template sentences with an arrow.
 */
export function derivePlans(steps: readonly PlanStep[], side: Side): Plan[] {
  const ideas = steps.flatMap((step, index) => {
    if (sideToMove(step.epd) !== side) return [];
    const reach = reachOf(steps, index);
    const previous = index > 0 ? steps[index - 1] : undefined;
    const recapturable = previous && mainLineCapture(previous);
    const total = totalGames(step.position.results);
    return step.position.moves.flatMap((move) => {
      const frequency = total === 0 ? 0 : (reach * totalGames(move.results)) / total;
      const idea = describe(step.epd, move.uci, side, recapturable);
      return idea ? [{ ...idea, frequency }] : [];
    });
  });
  return [...aggregate(ideas).values()]
    .filter((idea) => idea.frequency >= MIN_PLAN_FREQUENCY)
    .toSorted((a, b) => b.frequency - a.frequency)
    .slice(0, MAX_PLANS)
    .map(({ from, to, text, emphasis, frequency }) => ({
      from: Square.parse(from),
      to: Square.parse(to),
      text,
      emphasis,
      frequency: Math.min(1, frequency),
    }));
}

/** The most played masters move at a position (most games), undefined without moves. */
export function mostPlayedMove(position: ExplorerPosition): Uci | undefined {
  return position.moves.reduce<{ uci: Uci; games: number } | undefined>((best, move) => {
    const games = totalGames(move.results);
    return !best || games > best.games ? { uci: move.uci, games } : best;
  }, undefined)?.uci;
}

/** Probability of reaching step `index` following the most played move at each earlier step. */
function reachOf(steps: readonly PlanStep[], index: number): number {
  return steps.slice(0, index).reduce((reach, step) => {
    const top = mostPlayedMove(step.position);
    const move = step.position.moves.find((candidate) => candidate.uci === top);
    const total = totalGames(step.position.results);
    return move && total > 0 ? (reach * totalGames(move.results)) / total : 0;
  }, 1);
}

function mainLineCapture(step: PlanStep): Capture | undefined {
  const uci = mostPlayedMove(step.position);
  if (!uci) return undefined;
  const to = uci.slice(2, 4);
  return pieceAt(step.epd, to) ? { square: to } : undefined;
}

function aggregate(ideas: readonly Idea[]): Map<string, Idea> {
  return ideas.reduce((all, idea) => {
    const current = all.get(idea.key);
    return new Map(all).set(idea.key, current ? { ...current, frequency: current.frequency + idea.frequency } : idea);
  }, new Map<string, Idea>());
}

function describe(
  epd: Epd,
  uci: Uci,
  side: Side,
  recapturable: Capture | undefined,
): Omit<Idea, 'frequency'> | undefined {
  const played = playUci(epd, uci);
  const role = roleAt(epd, uci.slice(0, 2));
  if (!played || !role) return undefined;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const captured = roleAt(epd, to);
  const base = { key: `${from}${to}`, from, to };
  if (role === 'king' && Math.abs(file(from) - file(to)) === 2) {
    const wing = file(to) > file(from) ? 'kingside' : 'queenside';
    return { ...base, key: `castle-${wing}`, ...sentence(`${capitalize(side)} typically`, `castles ${wing}`) };
  }
  if (captured && recapturable?.square === to) {
    return { ...base, ...sentence(`The ${role} on ${from} generally`, `recaptures the ${captured} on ${to}`) };
  }
  if (role === 'pawn') {
    const kind = captured || file(from) !== file(to) ? 'capture' : 'move';
    return { ...base, ...sentence(`A common pawn ${kind} is`, played.san.replace(/[+#]$/, '')) };
  }
  if (captured) return { ...base, ...sentence(`The ${role} on ${from} often`, `captures the ${captured} on ${to}`) };
  return { ...base, ...pieceMove(role, from, to, side) };
}

function pieceMove(role: Exclude<Role, 'pawn'>, from: string, to: string, side: Side) {
  const home = side === 'white' ? '1' : '8';
  const fromHome = from[1] === home;
  if (role === 'knight' && fromHome && (from[0] === 'b' || from[0] === 'g')) {
    return sentence(`The ${from[0] === 'g' ? 'kingside' : 'queenside'} knight usually`, `develops to ${to}`);
  }
  if (role === 'bishop' && fromHome && (from[0] === 'c' || from[0] === 'f')) {
    return sentence(`The ${squareColor(from)}-squared bishop typically`, `develops to ${to}`);
  }
  if (role === 'queen') return sentence('The queen often', `goes to ${to}`);
  if (role === 'rook') return sentence(`The rook on ${from} often`, `moves to ${to}`);
  if (role === 'king') return sentence('The king often', `steps to ${to}`);
  return sentence(`The ${role} on ${from} often`, `goes to ${to}`);
}

function sentence(lead: string, emphasis: string): { text: string; emphasis: string } {
  return { text: `${lead} ${emphasis}`, emphasis };
}

function roleAt(epd: Epd, square: string): Role | undefined {
  const piece = pieceAt(epd, square);
  return piece === undefined ? undefined : ROLES[piece.toLowerCase()];
}

const ROLES: Record<string, Role> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Piece letter (FEN) on a square, undefined when empty. */
function pieceAt(epd: Epd, square: string): string | undefined {
  const rows = (epd.split(' ')[0] ?? '').split('/');
  const row = rows[8 - Number(square[1])] ?? '';
  const expanded = row.replace(/\d/g, (digits) => '.'.repeat(Number(digits)));
  const piece = expanded[file(square)];
  return piece === '.' ? undefined : piece;
}

function file(square: string): number {
  return square.charCodeAt(0) - 'a'.charCodeAt(0);
}

function squareColor(square: string): 'light' | 'dark' {
  return (file(square) + Number(square[1]) - 1) % 2 === 0 ? 'dark' : 'light';
}

function capitalize(side: Side): string {
  return side === 'white' ? 'White' : 'Black';
}
