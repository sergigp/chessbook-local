import { afterEach, describe, expect, it, vi } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { fixedClock } from '../../infrastructure/shared/clock';
import { createRateLimiter } from '../../infrastructure/shared/rate-limiter';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { startFakeHttpServer, type FakeResponse } from '../../infrastructure/testing/fake-http-server';
import { virtualTime } from '../../infrastructure/testing/virtual-time';
import { createEvaluator as createEvaluatorService, UNKNOWN_EVALUATION_TTL_MS } from './evaluator';
import { createLichessCloudEvalClient } from '../../infrastructure/repositories/lichess-cloud-eval-client';
import { createSqliteEvaluationRepository } from '../../infrastructure/repositories/sqlite-evaluation-repository';
import type { LocalEngine } from '../../infrastructure/repositories/uci-local-engine';

const AFTER_E4 = epd(['e2e4']);
const AFTER_D4 = epd(['d2d4']);
const AFTER_D4_D5 = epd(['d2d4', 'd7d5']);
const ITALIAN = epd(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']);

const servers: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('evaluator', () => {
  it('should evaluate from the lichess cloud', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const evaluator = await createEvaluator(server.baseUrl);

    const evaluation = await evaluator.evaluate(START_EPD);

    expect(evaluation).toEqual({ cp: 18, mate: undefined, depth: 40, bestUci: 'e2e4', source: 'cloud' });
    expect(server.requests.map((request) => request.url)).toEqual([
      `/api/cloud-eval?fen=${encodeURIComponent(`${START_EPD} 0 1`)}&multiPv=5`,
    ]);
  });

  it('should answer from the cache once evaluated', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const evaluator = await createEvaluator(server.baseUrl);
    await evaluator.evaluate(START_EPD);

    const cached = await evaluator.evaluate(START_EPD, { cacheOnly: true });

    expect({ cached, requests: server.requests.length }).toEqual({
      cached: { cp: 18, depth: 40, bestUci: 'e2e4', source: 'cloud' },
      requests: 1,
    });
  });

  it('should cache the evaluations after each principal variation move', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const evaluator = await createEvaluator(server.baseUrl);
    await evaluator.evaluate(START_EPD);

    const children = await Promise.all([
      evaluator.evaluate(AFTER_E4, { cacheOnly: true }),
      evaluator.evaluate(AFTER_D4, { cacheOnly: true }),
    ]);

    expect(children).toEqual([
      { cp: 18, depth: 39, bestUci: 'e7e5', source: 'cloud' },
      { cp: 15, depth: 39, bestUci: 'g8f6', source: 'cloud' },
    ]);
  });

  it('should convert castling in principal variations', async () => {
    const server = await start(() => ({ body: { depth: 30, pvs: [{ moves: 'e1h1 g8f6', cp: 20 }] } }));
    const evaluator = await createEvaluator(server.baseUrl);

    expect(await evaluator.evaluate(ITALIAN)).toEqual({
      cp: 20,
      mate: undefined,
      depth: 30,
      bestUci: 'e1g1',
      source: 'cloud',
    });
  });

  it('should keep mate scores one ply later', async () => {
    const server = await start(() => ({ body: { depth: 30, pvs: [{ moves: 'e2e4 e7e5', mate: 3 }] } }));
    const evaluator = await createEvaluator(server.baseUrl);
    await evaluator.evaluate(START_EPD);

    expect(await evaluator.evaluate(AFTER_E4, { cacheOnly: true })).toEqual({
      mate: 2,
      depth: 29,
      bestUci: 'e7e5',
      source: 'cloud',
    });
  });

  it('should remember positions the cloud does not know for a while', async () => {
    const server = await start(() => ({ status: 404, body: { error: 'Not found' } }));
    const clock = fixedClock('2026-11-30T10:00:00.000Z');
    const evaluator = await createEvaluator(server.baseUrl, { clock });

    const first = await evaluator.evaluate(START_EPD);
    const second = await evaluator.evaluate(START_EPD);
    clock.advance(UNKNOWN_EVALUATION_TTL_MS + 1);
    await evaluator.evaluate(START_EPD);

    expect({ first, second, requests: server.requests.length }).toEqual({
      first: undefined,
      second: undefined,
      requests: 2,
    });
  });

  it('should fall back to the local engine if the cloud does not know the position', async () => {
    const server = await start(() => ({ status: 404, body: { error: 'Not found' } }));
    const local: Evaluation = { cp: -12, depth: 16, bestUci: 'e7e5' as Uci, source: 'local' };
    const evaluator = await createEvaluator(server.baseUrl, { localEngine: fakeLocalEngine(local) });

    const evaluation = await evaluator.evaluate(AFTER_E4);
    const cached = await evaluator.evaluate(AFTER_E4, { cacheOnly: true });

    expect({ evaluation, cached }).toEqual({ evaluation: local, cached: local });
  });

  it('should keep a deeper evaluation saved while the position was being evaluated', async () => {
    const server = await start(() => ({ status: 404, body: { error: 'Not found' } }));
    const local: Evaluation = { cp: -12, depth: 16, bestUci: 'e7e5' as Uci, source: 'local' };
    const browser: Evaluation = { cp: -20, depth: 24, bestUci: 'c7c5' as Uci, source: 'browser' };
    const localEngine: LocalEngine = {
      evaluate: async (position) => {
        await evaluator.save(position, browser);
        return local;
      },
    };
    const evaluator = await createEvaluator(server.baseUrl, { localEngine });

    const evaluation = await evaluator.evaluate(AFTER_E4);
    const cached = await evaluator.evaluate(AFTER_E4, { cacheOnly: true });

    expect({ evaluation, cached }).toEqual({ evaluation: browser, cached: browser });
  });

  it('should fail soft and log once if the cloud is unreachable', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    await server.close();
    const logs: string[] = [];
    const evaluator = await createEvaluator(server.baseUrl, { log: (message) => logs.push(message) });

    const first = await evaluator.evaluate(START_EPD);
    const second = await evaluator.evaluate(AFTER_E4);

    expect({ first, second, logs: logs.length }).toEqual({ first: undefined, second: undefined, logs: 1 });
  });

  it('should fail soft on a cloud error and log again only after it recovered', async () => {
    const statuses = [500, 500, 200, 503];
    const server = await start(() => {
      const status = statuses.shift() ?? 200;
      return status === 200 ? { body: cloudEval() } : { status, body: { error: 'down' } };
    });
    const logs: string[] = [];
    const evaluator = await createEvaluator(server.baseUrl, { log: (message) => logs.push(message) });

    const failed = await evaluator.evaluate(START_EPD);
    await evaluator.evaluate(AFTER_E4);
    const recovered = await evaluator.evaluate(ITALIAN);
    await evaluator.evaluate(AFTER_D4_D5);

    expect({ failed, recovered: recovered?.source, logs }).toEqual({
      failed: undefined,
      recovered: 'cloud',
      logs: ['lichess cloud eval answered 500', 'lichess cloud eval answered 503'],
    });
  });

  it('should share one cloud request between concurrent evaluations of a position', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const evaluator = await createEvaluator(server.baseUrl);

    const [first, second] = await Promise.all([evaluator.evaluate(START_EPD), evaluator.evaluate(START_EPD)]);

    expect({ same: first === second, first, requests: server.requests.length }).toEqual({
      same: true,
      first: { cp: 18, mate: undefined, depth: 40, bestUci: 'e2e4', source: 'cloud' },
      requests: 1,
    });
  });

  it('should keep mate scores of the side not moving and drop the mated position', async () => {
    const server = await start(() => ({
      body: {
        depth: 30,
        pvs: [
          { moves: 'e2e4 e7e5', mate: 1 },
          { moves: 'd2d4 d7d5', mate: -2 },
        ],
      },
    }));
    const evaluator = await createEvaluator(server.baseUrl);
    await evaluator.evaluate(START_EPD);

    const children = await Promise.all([
      evaluator.evaluate(AFTER_E4, { cacheOnly: true }),
      evaluator.evaluate(AFTER_D4, { cacheOnly: true }),
    ]);

    expect(children).toEqual([undefined, { mate: -2, depth: 29, bestUci: 'd7d5', source: 'cloud' }]);
  });

  it('should save an evaluation', async () => {
    const evaluator = await createEvaluator('http://127.0.0.1:9');
    const browser: Evaluation = { cp: 30, depth: 22, bestUci: 'e2e4' as Uci, source: 'browser' };

    await evaluator.save(START_EPD, browser);

    expect(await evaluator.evaluate(START_EPD, { cacheOnly: true })).toEqual(browser);
  });

  it('should prefetch in the background once per position', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const evaluator = await createEvaluator(server.baseUrl);

    evaluator.prefetch([START_EPD, START_EPD]);
    const pendingRightAway = evaluator.isPending(START_EPD);
    await vi.waitFor(() => expect(evaluator.pendingCount()).toEqual(0));
    evaluator.prefetch([AFTER_E4]);
    await vi.waitFor(() => expect(evaluator.pendingCount()).toEqual(0));

    expect({ pendingRightAway, requests: server.requests.length }).toEqual({ pendingRightAway: true, requests: 1 });
  });

  it('should evaluate positions prefetched while an earlier prefetch is still running', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const evaluator = await createEvaluator(server.baseUrl);

    evaluator.prefetch([ITALIAN]);
    evaluator.prefetch([AFTER_D4_D5]);
    await vi.waitFor(() => expect(evaluator.pendingCount()).toEqual(0));

    expect({
      requests: server.requests.length,
      cached: await evaluator.evaluate(AFTER_D4_D5, { cacheOnly: true }),
    }).toEqual({ requests: 2, cached: { cp: 18, depth: 40, bestUci: 'e2e4', source: 'cloud' } });
  });

  it('should stop reporting a prefetch pending if the cache cannot be read', async () => {
    const server = await start(() => ({ body: cloudEval() }));
    const db = await testDatabase();
    await db.schema.dropTable('eval_cache').execute();
    const evaluator = await createEvaluator(server.baseUrl, { db });

    evaluator.prefetch([START_EPD]);

    await vi.waitFor(() => expect(evaluator.isPending(START_EPD)).toBe(false));
  });
});

async function start(respond: (url: string) => FakeResponse) {
  const server = await startFakeHttpServer(respond);
  servers.push(server);
  return server;
}

async function createEvaluator(
  baseUrl: string,
  options: {
    clock?: ReturnType<typeof fixedClock>;
    localEngine?: LocalEngine;
    log?: (message: string) => void;
    db?: Awaited<ReturnType<typeof testDatabase>>;
  } = {},
) {
  const clock = options.clock ?? fixedClock('2026-11-30T10:00:00.000Z');
  return createEvaluatorService({
    evaluations: createSqliteEvaluationRepository(options.db ?? (await testDatabase()), clock),
    cloud: createLichessCloudEvalClient({ rateLimiter: createRateLimiter(300, virtualTime()), baseUrl }),
    localEngine: options.localEngine,
    clock,
    log: options.log ?? (() => undefined),
  });
}

function fakeLocalEngine(evaluation: Evaluation): LocalEngine {
  return { evaluate: async () => evaluation };
}

function cloudEval() {
  return {
    fen: `${START_EPD} 0 1`,
    knodes: 1000,
    depth: 40,
    pvs: [
      { moves: 'e2e4 e7e5 g1f3', cp: 18 },
      { moves: 'd2d4 g8f6 c2c4', cp: 15 },
    ],
  };
}

function epd(line: string[]): Epd {
  return epdAfterLine(line as Uci[]) as Epd;
}
