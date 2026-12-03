import { afterEach, describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import { Uci } from '@chessbook/domain/chess/uci';
import { createRateLimiter } from '../shared/rate-limiter';
import { startFakeHttpServer, type FakeResponse } from '../testing/fake-http-server';
import { virtualTime } from '../testing/virtual-time';
import { createLichessCloudEvalClient } from './lichess-cloud-eval-client';

const servers: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('lichess cloud eval client', () => {
  it('should answer the position and the positions after each principal variation move', async () => {
    const server = await start(() => ({
      body: {
        depth: 40,
        pvs: [
          { moves: 'e2e4 e7e5', cp: 18 },
          { moves: 'd2d4 g8f6', cp: 15 },
        ],
      },
    }));
    const client = createClient(server.baseUrl);

    const answer = await client.evaluate(START_EPD);

    expect({ answer, requests: server.requests.map((request) => request.url) }).toEqual({
      answer: {
        position: { cp: 18, mate: undefined, depth: 40, bestUci: 'e2e4', source: 'cloud' },
        children: new Map([
          [epdAfterLine([Uci.parse('e2e4')]), { cp: 18, mate: undefined, depth: 39, bestUci: 'e7e5', source: 'cloud' }],
          [epdAfterLine([Uci.parse('d2d4')]), { cp: 15, mate: undefined, depth: 39, bestUci: 'g8f6', source: 'cloud' }],
        ]),
      },
      requests: [`/api/cloud-eval?fen=${encodeURIComponent(`${START_EPD} 0 1`)}&multiPv=5`],
    });
  });

  it('should answer undefined for a position the cloud does not know', async () => {
    const server = await start(() => ({ status: 404, body: { error: 'Not found' } }));

    expect(await createClient(server.baseUrl).evaluate(START_EPD)).toBeUndefined();
  });

  it('should throw when lichess answers an error', async () => {
    const server = await start(() => ({ status: 500, body: { error: 'down' } }));

    await expect(createClient(server.baseUrl).evaluate(START_EPD)).rejects.toThrow('lichess cloud eval answered 500');
  });

  it('should throw when lichess cannot be reached', async () => {
    const server = await start(() => ({ body: {} }));
    await server.close();

    await expect(createClient(server.baseUrl).evaluate(START_EPD)).rejects.toThrow(/^lichess cloud eval unavailable: /);
  });
});

async function start(respond: (url: string) => FakeResponse) {
  const server = await startFakeHttpServer(respond);
  servers.push(server);
  return server;
}

function createClient(baseUrl: string) {
  return createLichessCloudEvalClient({ rateLimiter: createRateLimiter(300, virtualTime()), baseUrl });
}
