import type { Side } from '@chessbook/domain/chess/side';
import type { EngineScore } from '../lib/engine-score';
import { parseBestMove, parseInfoLine } from '../lib/uci-info';

/** Live engine output, score from White's point of view. */
export interface EngineEvaluation extends EngineScore {
  readonly depth: number;
  /** first move of the principal variation (standard UCI) */
  readonly bestUci?: string;
  readonly pv?: string[];
  /** true once the search reached the requested depth */
  readonly done: boolean;
}

export interface AnalysisRequest {
  readonly epd: string;
  readonly depth: number;
  readonly onUpdate: (evaluation: EngineEvaluation) => void;
}

/** One Stockfish worker shared by the whole app; only one search runs at a time. */
export interface StockfishEngine {
  /**
   * Starts analysing (stopping any running search, whose request then gets a final `done` update with its last
   * evaluation). Returns a cancel function.
   */
  analyse(request: AnalysisRequest): () => void;
}

export const STOCKFISH_URL = '/stockfish/stockfish-19-lite-single.js';

let shared: StockfishEngine | undefined;

/** Lazily creates the shared engine. Undefined where Web Workers / WebAssembly are unavailable (tests, SSR). */
export function stockfishEngine(): StockfishEngine | undefined {
  if (shared) return shared;
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return undefined;
  shared = createStockfishEngine(new Worker(STOCKFISH_URL));
  return shared;
}

/** Wraps a UCI worker. Exposed for tests with a fake worker-like object. */
export function createStockfishEngine(worker: Pick<Worker, 'postMessage' | 'onmessage'>): StockfishEngine {
  let current: AnalysisRequest | undefined;
  let pending: AnalysisRequest | undefined;
  let stopping = false;
  let last: EngineEvaluation | undefined;

  const send = (command: string) => worker.postMessage(command);
  const start = (request: AnalysisRequest) => {
    current = request;
    last = undefined;
    send(`position fen ${request.epd} 0 1`);
    send(`go depth ${request.depth}`);
  };
  const stopCurrent = () => {
    if (!current) return;
    current = undefined;
    stopping = true;
    send('stop');
  };

  worker.onmessage = (event: MessageEvent) => {
    const line = String(event.data);
    if (line.startsWith('bestmove')) {
      if (stopping) {
        stopping = false;
      } else if (current) {
        current.onUpdate({ ...(last ?? { depth: 0 }), bestUci: parseBestMove(line) ?? last?.bestUci, done: true });
        current = undefined;
      }
      if (pending && !current) {
        const next = pending;
        pending = undefined;
        start(next);
      }
      return;
    }
    if (!current || stopping) return;
    const info = parseInfoLine(line, sideOf(current.epd));
    if (!info) return;
    last = { cp: info.cp, mate: info.mate, depth: info.depth, pv: info.pv, bestUci: info.pv[0], done: false };
    current.onUpdate(last);
  };
  send('uci');
  send('isready');

  return {
    analyse: (request) => {
      if (current || stopping) {
        // Another consumer takes over: end the pre-empted search with what it has, so it never waits forever.
        current?.onUpdate({ ...(last ?? { depth: 0 }), done: true });
        pending?.onUpdate({ depth: 0, done: true });
        stopCurrent();
        pending = request;
      } else {
        start(request);
      }
      return () => {
        if (pending === request) pending = undefined;
        if (current === request) stopCurrent();
      };
    },
  };
}

function sideOf(epd: string): Side {
  return epd.split(' ')[1] === 'b' ? 'black' : 'white';
}
