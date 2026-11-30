import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { epdToFen, type Epd } from '@chessbook/domain/chess/epd';
import { sideToMove, toStandardUci } from '@chessbook/domain/chess/position';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';

/** A local UCI engine binary (e.g. Stockfish at STOCKFISH_PATH). */
export interface LocalEngine {
  /** White-POV evaluation at a fixed depth; undefined when the engine fails or times out. */
  evaluate(epd: Epd): Promise<Evaluation | undefined>;
}

export interface UciLocalEngineOptions {
  readonly args?: readonly string[] | undefined;
  readonly depth?: number | undefined;
  readonly timeoutMs?: number | undefined;
}

const DEFAULT_DEPTH = 16;
const DEFAULT_TIMEOUT_MS = 30_000;

interface Score {
  readonly cp?: number | undefined;
  readonly mate?: number | undefined;
  readonly depth: number;
}

/** Spawns the engine once per evaluation; evaluations run one at a time. */
export function createUciLocalEngine(command: string, options: UciLocalEngineOptions = {}): LocalEngine {
  const depth = options.depth ?? DEFAULT_DEPTH;
  let chain: Promise<unknown> = Promise.resolve();
  return {
    evaluate: (epd) => {
      const run = chain.then(() => analyse(command, options.args ?? [], epd, depth, options.timeoutMs));
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

function analyse(
  command: string,
  args: readonly string[],
  epd: Epd,
  depth: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Evaluation | undefined> {
  return new Promise((resolve) => {
    const engine = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'] });
    let score: Score | undefined;
    const finish = (evaluation: Evaluation | undefined) => {
      clearTimeout(timer);
      engine.kill();
      resolve(evaluation);
    };
    const timer = setTimeout(() => finish(undefined), timeoutMs);
    engine.on('error', () => finish(undefined));
    createInterface({ input: engine.stdout }).on('line', (line) => {
      score = parseInfo(line) ?? score;
      const best = /^bestmove (\S+)/.exec(line)?.[1];
      if (best !== undefined) finish(score && toEvaluation(epd, score, best));
    });
    engine.stdin.on('error', () => finish(undefined));
    engine.stdin.write(`uci\nisready\nucinewgame\nposition fen ${epdToFen(epd)}\ngo depth ${depth}\n`);
  });
}

function parseInfo(line: string): Score | undefined {
  if (!line.startsWith('info ') || / multipv (?!1\b)\d+/.test(line)) return undefined;
  const score = / score (cp|mate) (-?\d+)/.exec(line);
  const depth = / depth (\d+)/.exec(line);
  if (!score?.[2] || !depth?.[1]) return undefined;
  const value = Number(score[2]);
  return {
    cp: score[1] === 'cp' ? value : undefined,
    mate: score[1] === 'mate' ? value : undefined,
    depth: Number(depth[1]),
  };
}

/** UCI scores are from the side to move; evaluations are White POV. */
function toEvaluation(epd: Epd, score: Score, best: string): Evaluation {
  const sign = sideToMove(epd) === 'white' ? 1 : -1;
  return {
    cp: score.cp === undefined ? undefined : sign * score.cp,
    mate: score.mate === undefined ? undefined : sign * score.mate,
    depth: score.depth,
    bestUci: toStandardUci(epd, best),
    source: 'local',
  };
}
