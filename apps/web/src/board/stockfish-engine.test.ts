import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { createStockfishEngine, type EngineEvaluation } from './stockfish-engine';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';

describe('stockfish engine', () => {
  it('should stream evaluations from White point of view', () => {
    const worker = fakeWorker();
    const engine = createStockfishEngine(worker);
    const updates: EngineEvaluation[] = [];
    engine.analyse({ epd: AFTER_E4, depth: 12, onUpdate: (update) => updates.push(update) });
    worker.emit('info depth 1 score cp -30 pv e7e5');
    worker.emit('bestmove e7e5 ponder g1f3');
    expect({ sent: worker.sent, updates }).toEqual({
      sent: ['uci', 'isready', `position fen ${AFTER_E4} 0 1`, 'go depth 12'],
      updates: [
        { depth: 1, cp: 30, mate: undefined, pv: ['e7e5'], bestUci: 'e7e5', done: false },
        { depth: 1, cp: 30, mate: undefined, pv: ['e7e5'], bestUci: 'e7e5', done: true },
      ],
    });
  });

  it('should stop the running search and start the next one after its bestmove', () => {
    const worker = fakeWorker();
    const engine = createStockfishEngine(worker);
    const first: EngineEvaluation[] = [];
    const second: EngineEvaluation[] = [];
    engine.analyse({ epd: START_EPD, depth: 12, onUpdate: (update) => first.push(update) });
    engine.analyse({ epd: AFTER_E4, depth: 12, onUpdate: (update) => second.push(update) });
    worker.emit('info depth 5 score cp 25 pv e2e4');
    worker.emit('bestmove e2e4');
    worker.emit('info depth 1 score cp 10 pv e7e5');
    expect({ sent: worker.sent.slice(2), first, second }).toEqual({
      sent: [`position fen ${START_EPD} 0 1`, 'go depth 12', 'stop', `position fen ${AFTER_E4} 0 1`, 'go depth 12'],
      first: [{ depth: 0, done: true }],
      second: [{ depth: 1, cp: -10, mate: undefined, pv: ['e7e5'], bestUci: 'e7e5', done: false }],
    });
  });

  it('should finish a search pre-empted by another request with its last evaluation', () => {
    const worker = fakeWorker();
    const engine = createStockfishEngine(worker);
    const first: EngineEvaluation[] = [];
    const queued: EngineEvaluation[] = [];
    engine.analyse({ epd: START_EPD, depth: 18, onUpdate: (update) => first.push(update) });
    worker.emit('info depth 7 score cp 25 pv e2e4');
    engine.analyse({ epd: AFTER_E4, depth: 18, onUpdate: (update) => queued.push(update) });
    engine.analyse({ epd: AFTER_E4, depth: 12, onUpdate: () => undefined });
    expect({ first: first.at(-1), queued }).toEqual({
      first: { depth: 7, cp: 25, mate: undefined, pv: ['e2e4'], bestUci: 'e2e4', done: true },
      queued: [{ depth: 0, done: true }],
    });
  });

  it('should ignore output after cancelling', () => {
    const worker = fakeWorker();
    const engine = createStockfishEngine(worker);
    const updates: EngineEvaluation[] = [];
    const cancel = engine.analyse({ epd: START_EPD, depth: 12, onUpdate: (update) => updates.push(update) });
    cancel();
    worker.emit('info depth 5 score cp 25 pv e2e4');
    worker.emit('bestmove e2e4');
    expect({ last: worker.sent.at(-1), updates }).toEqual({ last: 'stop', updates: [] });
  });
});

function fakeWorker() {
  const sent: string[] = [];
  const worker = {
    sent,
    onmessage: null as ((event: MessageEvent) => void) | null,
    postMessage: (message: unknown) => {
      sent.push(String(message));
    },
    emit: (line: string) => worker.onmessage?.({ data: line } as MessageEvent),
  };
  return worker as typeof worker & Pick<Worker, 'postMessage' | 'onmessage'>;
}
