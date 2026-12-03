import { useEffect, useState } from 'react';
import { stockfishEngine, type EngineEvaluation } from '../adapters/stockfish-engine';

export interface StockfishOptions {
  /** default true */
  readonly enabled?: boolean;
  /** search depth, default 18 */
  readonly depth?: number;
}

export interface StockfishState extends Partial<Omit<EngineEvaluation, 'depth' | 'done'>> {
  /** depth reached so far (0 before the first info line) */
  readonly depth: number;
  /** true while searching */
  readonly thinking: boolean;
  /** false when the engine can't run in this environment */
  readonly available: boolean;
}

const IDLE: StockfishState = { depth: 0, thinking: false, available: true };

/**
 * Live Stockfish 19 lite (wasm worker) evaluation of `epd`, from White's point of view.
 * Restarts on every position change (the previous search is cancelled). Results stream in as depth grows.
 *
 * @example const evaluation = useStockfish(epd, { enabled: showEngine });
 *          <EvalBar cp={evaluation.cp} mate={evaluation.mate} orientation="white" />
 */
export function useStockfish(epd: string | undefined, options: StockfishOptions = {}): StockfishState {
  const enabled = options.enabled ?? true;
  const depth = options.depth ?? 18;
  const [state, setState] = useState<{ key: string; value: StockfishState }>({ key: '', value: IDLE });
  const key = enabled && epd ? `${epd}|${depth}` : '';

  const available = engineSupported();

  useEffect(() => {
    const engine = enabled && epd ? stockfishEngine() : undefined;
    if (!engine || !epd) return;
    const requestKey = `${epd}|${depth}`;
    return engine.analyse({
      epd,
      depth,
      onUpdate: ({ done, ...evaluation }) =>
        setState({ key: requestKey, value: { ...evaluation, thinking: !done, available: true } }),
    });
  }, [enabled, epd, depth]);

  if (!available) return { ...IDLE, available: false };
  if (!key) return IDLE;
  return state.key === key ? state.value : { ...IDLE, thinking: true };
}

function engineSupported(): boolean {
  return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';
}
