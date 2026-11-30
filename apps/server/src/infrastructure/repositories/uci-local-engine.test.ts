import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { createUciLocalEngine } from './uci-local-engine';

const FAKE_ENGINE = resolve(import.meta.dirname, '__fixtures__/fake-uci-engine.mjs');
const AFTER_E4 = epdAfterLine(['e2e4'] as Uci[]) as Epd;

describe('uci local engine', () => {
  it('should evaluate from white point of view at the requested depth', async () => {
    const engine = createUciLocalEngine(process.execPath, { args: [FAKE_ENGINE], depth: 16 });

    expect(await engine.evaluate(AFTER_E4)).toEqual({
      cp: 35,
      mate: undefined,
      depth: 16,
      bestUci: 'e7e5',
      source: 'local',
    });
  });

  it('should fail soft if the engine cannot start', async () => {
    const engine = createUciLocalEngine('/nonexistent/stockfish');

    expect(await engine.evaluate(AFTER_E4)).toBeUndefined();
  });
});
