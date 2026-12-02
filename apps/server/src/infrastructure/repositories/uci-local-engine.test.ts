import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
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

  it('should turn a mate score from the side to move into white point of view', async () => {
    const engine = createUciLocalEngine(process.execPath, { args: [FAKE_ENGINE, 'mate 3'], depth: 12 });

    expect(await engine.evaluate(AFTER_E4)).toEqual({
      cp: undefined,
      mate: -3,
      depth: 12,
      bestUci: 'e7e5',
      source: 'local',
    });
  });

  it('should keep the score sign when white is to move and drop a best move illegal there', async () => {
    const engine = createUciLocalEngine(process.execPath, { args: [FAKE_ENGINE, 'cp 20'], depth: 12 });

    expect(await engine.evaluate(START_EPD)).toEqual({
      cp: 20,
      mate: undefined,
      depth: 12,
      bestUci: undefined,
      source: 'local',
    });
  });

  it('should give up when the engine does not answer in time', async () => {
    const engine = createUciLocalEngine(process.execPath, { args: [FAKE_ENGINE, 'hang'], timeoutMs: 300 });

    expect(await engine.evaluate(AFTER_E4)).toBeUndefined();
  });

  it('should evaluate one position at a time', async () => {
    const engine = createUciLocalEngine(process.execPath, { args: [FAKE_ENGINE], depth: 8 });

    const evaluations = await Promise.all([engine.evaluate(AFTER_E4), engine.evaluate(AFTER_E4)]);

    expect(evaluations.map((evaluation) => evaluation?.cp)).toEqual([35, 35]);
  });

  it('should fail soft if the engine cannot start', async () => {
    const engine = createUciLocalEngine('/nonexistent/stockfish');

    expect(await engine.evaluate(AFTER_E4)).toBeUndefined();
  });
});
