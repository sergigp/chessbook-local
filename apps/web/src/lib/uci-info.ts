import type { Side } from '@chessbook/domain/chess/side';
import type { EngineScore } from './engine-score';

/** A parsed `info … score … pv …` line, score converted to White's point of view. */
export interface EngineInfo extends EngineScore {
  readonly depth: number;
  readonly pv: string[];
}

/** Parses a UCI `info` line with a main-line exact score. Undefined for anything else (bounds, multipv > 1, strings). */
export function parseInfoLine(line: string, sideToMove: Side): EngineInfo | undefined {
  if (!line.startsWith('info ')) return undefined;
  const tokens = line.split(' ');
  const depth = numberAfter(tokens, 'depth');
  const scoreIndex = tokens.indexOf('score');
  const multipv = numberAfter(tokens, 'multipv') ?? 1;
  if (depth === undefined || scoreIndex < 0 || multipv !== 1) return undefined;
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return undefined;
  const kind = tokens[scoreIndex + 1];
  const value = Number(tokens[scoreIndex + 2]);
  if (Number.isNaN(value) || (kind !== 'cp' && kind !== 'mate')) return undefined;
  const sign = sideToMove === 'white' ? 1 : -1;
  const pvIndex = tokens.indexOf('pv');
  const pv = pvIndex < 0 ? [] : tokens.slice(pvIndex + 1).filter(Boolean);
  return kind === 'cp' ? { depth, cp: value * sign, pv } : { depth, mate: value * sign, pv };
}

/** Parses `bestmove e2e4 ponder e7e5` → `e2e4`; undefined for other lines or `(none)`. */
export function parseBestMove(line: string): string | undefined {
  const match = /^bestmove (\S+)/.exec(line);
  return match?.[1] && match[1] !== '(none)' ? match[1] : undefined;
}

function numberAfter(tokens: string[], key: string): number | undefined {
  const index = tokens.indexOf(key);
  if (index < 0) return undefined;
  const value = Number(tokens[index + 1]);
  return Number.isNaN(value) ? undefined : value;
}
