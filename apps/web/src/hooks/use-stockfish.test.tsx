import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -' as Epd;

describe('useStockfish', () => {
  // the engine is a module-level singleton: every test gets fresh modules
  beforeEach(() => vi.resetModules());
  afterEach(() => FakeWorker.instances.splice(0));

  it('should say the engine is unavailable where workers cannot run', async () => {
    const { useStockfish } = await import('./use-stockfish');

    const { result } = renderHook(() => useStockfish(START_EPD));

    expect(result.current).toEqual({ depth: 0, thinking: false, available: false });
  });

  it('should stream the evaluation of the position until the search ends', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { useStockfish } = await import('./use-stockfish');
    const { result } = renderHook(() => useStockfish(START_EPD, { depth: 12 }));
    const worker = onlyWorker();
    const searching = result.current;

    act(() => worker.emit('info depth 10 score cp 31 pv e2e4 e7e5'));
    const streamed = result.current;
    act(() => worker.emit('bestmove e2e4 ponder e7e5'));

    expect({ searching, streamed, done: result.current, sent: worker.sent }).toEqual({
      searching: { depth: 0, thinking: true, available: true },
      streamed: {
        depth: 10,
        cp: 31,
        mate: undefined,
        pv: ['e2e4', 'e7e5'],
        bestUci: 'e2e4',
        thinking: true,
        available: true,
      },
      done: {
        depth: 10,
        cp: 31,
        mate: undefined,
        pv: ['e2e4', 'e7e5'],
        bestUci: 'e2e4',
        thinking: false,
        available: true,
      },
      sent: ['uci', 'isready', `position fen ${START_EPD} 0 1`, 'go depth 12'],
    });
  });

  it('should drop the old evaluation and search again when the position changes', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { useStockfish } = await import('./use-stockfish');
    const { result, rerender } = renderHook(({ epd }) => useStockfish(epd), { initialProps: { epd: START_EPD } });
    const worker = onlyWorker();
    act(() => worker.emit('info depth 18 score cp 31 pv e2e4'));

    rerender({ epd: AFTER_E4 });

    expect({ state: result.current, sent: worker.sent.slice(2) }).toEqual({
      state: { depth: 0, thinking: true, available: true },
      sent: [`position fen ${START_EPD} 0 1`, 'go depth 18', 'stop'],
    });
  });

  it('should stay idle without a position or while disabled', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { useStockfish } = await import('./use-stockfish');

    const none = renderHook(() => useStockfish(undefined)).result.current;
    const disabled = renderHook(() => useStockfish(START_EPD, { enabled: false })).result.current;

    expect({ none, disabled, workers: FakeWorker.instances.length }).toEqual({
      none: { depth: 0, thinking: false, available: true },
      disabled: { depth: 0, thinking: false, available: true },
      workers: 0,
    });
  });

  it('should stop searching when the board goes away', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { useStockfish } = await import('./use-stockfish');
    const { unmount } = renderHook(() => useStockfish(START_EPD));

    unmount();

    expect(onlyWorker().sent.at(-1)).toBe('stop');
  });
});

/** Stand-in for the Stockfish web worker: records the UCI commands and emits the engine's output lines on demand. */
class FakeWorker {
  static readonly instances: FakeWorker[] = [];
  readonly sent: string[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(command: string): void {
    this.sent.push(command);
  }

  emit(line: string): void {
    this.onmessage?.(new MessageEvent('message', { data: line }));
  }
}

function onlyWorker(): FakeWorker {
  const [worker, ...others] = FakeWorker.instances;
  if (!worker || others.length > 0) throw new Error(`expected one worker, got ${FakeWorker.instances.length}`);
  return worker;
}
