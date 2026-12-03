import { afterEach, describe, expect, it, vi } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { ratingBandFor } from '../../domain/explorer/rating-band';
import { fixedClock } from '../shared/clock';
import { createRateLimiter } from '../shared/rate-limiter';
import { testDatabase } from '../shared/test-database';
import { startFakeHttpServer, type FakeResponse } from '../testing/fake-http-server';
import { virtualTime } from '../testing/virtual-time';
import { createLichessExplorerClient, EXPLORER_RETRY_AFTER_MS, parseExplorerResponse } from './lichess-explorer-client';

const TOKEN = 'lip_secret_token';
const BAND = ratingBandFor(DEFAULT_SETTINGS);
const ITALIAN = epdAfterLine(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'] as Uci[]) as Epd;

const servers: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('lichess explorer client', () => {
  it('should fetch band statistics with the token', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);

    const position = await client.lichess(START_EPD, BAND);

    expect(position).toEqual({
      results: { white: 60, draws: 10, black: 30 },
      moves: [
        {
          uci: 'e2e4',
          san: 'e4',
          results: { white: 40, draws: 5, black: 15 },
          openingName: "King's Pawn Game",
          eco: 'B00',
        },
      ],
      openingName: undefined,
      eco: undefined,
      topGames: [],
    });
    expect(server.requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      [
        `/lichess?variant=standard&fen=${encodeURIComponent(`${START_EPD} 0 1`)}&speeds=blitz,rapid&ratings=1400,1600&moves=30&topGames=0&recentGames=0`,
        `Bearer ${TOKEN}`,
      ],
    ]);
  });

  it('should fetch masters statistics with top games', async () => {
    const server = await start(() => ({ body: mastersResponse() }));
    const client = await createClient(server.baseUrl);

    const position = await client.masters(START_EPD);

    expect(position?.topGames).toEqual([
      {
        id: 'zEaZZlau',
        uci: 'e2e4',
        white: 'Nakamura, Hi',
        black: 'Carlsen, M.',
        whiteRating: 2816,
        blackRating: 2839,
        year: 2025,
        winner: 'black',
      },
    ]);
    expect(server.requests.map((request) => request.url)).toEqual([
      `/masters?fen=${encodeURIComponent(`${START_EPD} 0 1`)}&moves=30&topGames=15`,
    ]);
  });

  it('should keep top games with unknown ratings, year and winner and skip those without a move', async () => {
    const [game] = mastersResponse().topGames;
    const drawn = {
      ...game!,
      id: 'drawn001',
      winner: null,
      white: { name: 'Anon A', rating: null },
      black: { name: 'Anon B' },
      year: null,
    };
    const server = await start(() => ({
      body: { ...explorerResponse(), topGames: [drawn, { ...game!, id: 'nomove01', uci: null }] },
    }));
    const client = await createClient(server.baseUrl);

    const position = await client.masters(START_EPD);

    expect(position?.topGames).toEqual([
      {
        id: 'drawn001',
        uci: 'e2e4',
        white: 'Anon A',
        black: 'Anon B',
        whiteRating: undefined,
        blackRating: undefined,
        year: undefined,
        winner: undefined,
      },
    ]);
  });

  it('should read a response without top games as having none', async () => {
    const { topGames: _, ...withoutTopGames } = explorerResponse();
    const server = await start(() => ({ body: withoutTopGames }));
    const client = await createClient(server.baseUrl);

    const position = await client.masters(START_EPD);

    expect(position?.topGames).toEqual([]);
  });

  it('should share one request between concurrent lookups of a position', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);

    const [first, second] = await Promise.all([client.lichess(START_EPD, BAND), client.lichess(START_EPD, BAND)]);

    expect({ second, requests: server.requests.length }).toEqual({ second: first, requests: 1 });
  });

  it('should fail to look up a lichess position without a rating band', async () => {
    const client = await createClient('http://127.0.0.1:9');

    expect(() => client.prefetch([{ source: 'lichess', epd: START_EPD }])).toThrow(
      'lichess explorer request without a rating band',
    );
  });

  it('should convert king-to-rook castling to standard uci', async () => {
    const castling = { ...explorerMove('e1h1', 'O-O'), opening: null };
    const server = await start(() => ({ body: { ...explorerResponse(), moves: [castling] } }));
    const client = await createClient(server.baseUrl);

    const position = await client.lichess(ITALIAN, BAND);

    expect(position?.moves.map((move) => [move.uci, move.san])).toEqual([['e1g1', 'O-O']]);
  });

  it('should answer from the cache once fetched', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);

    const first = await client.lichess(START_EPD, BAND);
    const second = await client.lichess(START_EPD, BAND, { cacheOnly: true });

    expect({ second, requests: server.requests.length }).toEqual({ second: first, requests: 1 });
  });

  it('should keep a cache per rating band and source', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);
    await client.lichess(START_EPD, BAND);

    const otherBand = await client.lichess(START_EPD, ratingBandFor({ ...DEFAULT_SETTINGS, rating: 2000 }), {
      cacheOnly: true,
    });
    const masters = await client.masters(START_EPD, { cacheOnly: true });

    expect({ otherBand, masters, requests: server.requests.length }).toEqual({
      otherBand: undefined,
      masters: undefined,
      requests: 1,
    });
  });

  it('should skip the network if cache only', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);

    const position = await client.lichess(START_EPD, BAND, { cacheOnly: true });

    expect({ position, requests: server.requests.length }).toEqual({ position: undefined, requests: 0 });
  });

  it('should fetch positions prefetched while an earlier prefetch is still running', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);

    client.prefetch([{ source: 'masters', epd: START_EPD }]);
    client.prefetch([{ source: 'masters', epd: ITALIAN }]);
    await vi.waitFor(() => expect(client.pendingCount()).toEqual(0));

    const cached = await client.masters(ITALIAN, { cacheOnly: true });

    expect({ paths: server.requests.map((request) => request.url.split('?')[0]), cached }).toEqual({
      paths: ['/masters', '/masters'],
      cached: parseExplorerResponse(ITALIAN, explorerResponse()),
    });
  });

  it('should space requests', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const time = virtualTime();
    const client = await createClient(server.baseUrl, { limiter: createRateLimiter(300, time) });

    await client.lichess(START_EPD, BAND);
    await client.masters(START_EPD);
    await client.masters(ITALIAN);

    expect(time.sleeps).toEqual([300, 300]);
  });

  it('should pause a minute and retry if rate limited', async () => {
    let calls = 0;
    const server = await start(() => (++calls === 1 ? { status: 429 } : { body: explorerResponse() }));
    const time = virtualTime();
    const client = await createClient(server.baseUrl, { limiter: createRateLimiter(300, time) });

    const position = await client.lichess(START_EPD, BAND);

    expect({ games: position?.results.white, sleeps: time.sleeps, requests: server.requests.length }).toEqual({
      games: 60,
      sleeps: [60_000],
      requests: 2,
    });
  });

  it('should fail soft and log once without the token if lichess is unreachable', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    await server.close();
    const logs: string[] = [];
    const client = await createClient(server.baseUrl, { log: (message) => logs.push(message) });

    const first = await client.lichess(START_EPD, BAND);
    const second = await client.masters(START_EPD);

    expect({ first, second, logs: logs.length, leaked: logs.some((log) => log.includes(TOKEN)) }).toEqual({
      first: undefined,
      second: undefined,
      logs: 1,
      leaked: false,
    });
  });

  it('should fail soft if unauthorized', async () => {
    const server = await start(() => ({ status: 401, body: { error: 'unauthorized' } }));
    const logs: string[] = [];
    const client = await createClient(server.baseUrl, { log: (message) => logs.push(message) });

    const position = await client.lichess(START_EPD, BAND);

    expect({ position, logs }).toEqual({
      position: undefined,
      logs: ['lichess explorer answered 401 (check LICHESS_TOKEN)'],
    });
  });

  it('should prefetch in the background once per position', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const client = await createClient(server.baseUrl);
    await client.masters(ITALIAN);

    client.prefetch([
      { source: 'lichess', epd: START_EPD, band: BAND },
      { source: 'lichess', epd: START_EPD, band: BAND },
      { source: 'masters', epd: ITALIAN },
    ]);
    const pendingRightAway = client.isPending({ source: 'lichess', epd: START_EPD, band: BAND });
    await vi.waitFor(() => expect(client.pendingCount()).toEqual(0));

    expect({
      pendingRightAway,
      cached: (await client.lichess(START_EPD, BAND, { cacheOnly: true }))?.results,
      requests: server.requests.map((request) => request.url.split('?')[0]),
    }).toEqual({
      pendingRightAway: true,
      cached: { white: 60, draws: 10, black: 30 },
      requests: ['/masters', '/lichess'],
    });
  });

  it('should stop reporting a prefetch pending if the cache cannot be read', async () => {
    const server = await start(() => ({ body: explorerResponse() }));
    const db = await testDatabase();
    await db.schema.dropTable('explorer_cache').execute();
    const client = await createClient(server.baseUrl, { db });

    client.prefetch([{ source: 'lichess', epd: START_EPD, band: BAND }]);

    await vi.waitFor(() => expect(client.pendingCount()).toEqual(0));
    expect(client.isPending({ source: 'lichess', epd: START_EPD, band: BAND })).toBe(false);
  });

  it('should not ask lichess again for a minute after a failed fetch', async () => {
    const server = await start(() => ({ status: 503 }));
    const client = await createClient(server.baseUrl);
    const request = { source: 'lichess', epd: START_EPD, band: BAND } as const;

    await client.lichess(START_EPD, BAND);
    const again = await client.lichess(START_EPD, BAND);
    client.prefetch([request]);

    expect({ again, pending: client.isPending(request), requests: server.requests.length }).toEqual({
      again: undefined,
      pending: false,
      requests: 1,
    });
  });

  it('should skip a background fetch that failed in the last minute', async () => {
    const server = await start(() => ({ status: 503 }));
    const client = await createClient(server.baseUrl);
    const request = { source: 'masters', epd: ITALIAN } as const;

    client.prefetch([request]);
    await vi.waitFor(() => expect(client.pendingCount()).toEqual(0));
    client.prefetch([request]);
    const looked = await client.masters(ITALIAN);

    expect({ looked, pending: client.isPending(request), requests: server.requests.length }).toEqual({
      looked: undefined,
      pending: false,
      requests: 1,
    });
  });

  it('should ask lichess again once the minute after a failure has passed', async () => {
    let calls = 0;
    const server = await start(() => (++calls === 1 ? { status: 503 } : { body: explorerResponse() }));
    const clock = fixedClock('2026-11-30T10:00:00.000Z');
    const client = await createClient(server.baseUrl, { clock });

    await client.masters(START_EPD);
    clock.advance(EXPLORER_RETRY_AFTER_MS);
    const position = await client.masters(START_EPD);

    expect({ games: position?.results.white, requests: server.requests.length }).toEqual({ games: 60, requests: 2 });
  });

  it('should fetch and cache a masters game pgn', async () => {
    const server = await start(() => ({ body: '[White "Nakamura, Hi"]\n\n1. e4 d6 0-1' }));
    const client = await createClient(server.baseUrl);

    const pgn = await client.masterGamePgn('zEaZZlau');
    const cached = await client.masterGamePgn('zEaZZlau', { cacheOnly: true });

    expect({ pgn, cached, requests: server.requests.map((request) => request.url) }).toEqual({
      pgn: { kind: 'found', pgn: '[White "Nakamura, Hi"]\n\n1. e4 d6 0-1' },
      cached: { kind: 'found', pgn: '[White "Nakamura, Hi"]\n\n1. e4 d6 0-1' },
      requests: ['/masters/pgn/zEaZZlau'],
    });
  });

  it('should report unknown masters games', async () => {
    const server = await start(() => ({ status: 404, body: 'not found' }));
    const client = await createClient(server.baseUrl);

    expect(await client.masterGamePgn('unknown1')).toEqual({ kind: 'unknown' });
  });

  it('should report a masters game pgn as unavailable when lichess fails', async () => {
    const server = await start(() => ({ status: 500, body: 'oops' }));
    const client = await createClient(server.baseUrl);

    expect(await client.masterGamePgn('zEaZZlau')).toBeUndefined();
  });
});

async function start(respond: (url: string) => FakeResponse) {
  const server = await startFakeHttpServer(respond);
  servers.push(server);
  return server;
}

async function createClient(
  baseUrl: string,
  options: {
    limiter?: ReturnType<typeof createRateLimiter>;
    log?: (message: string) => void;
    db?: Awaited<ReturnType<typeof testDatabase>>;
    clock?: ReturnType<typeof fixedClock>;
  } = {},
) {
  const time = virtualTime();
  return createLichessExplorerClient({
    db: options.db ?? (await testDatabase()),
    rateLimiter: options.limiter ?? createRateLimiter(300, time),
    token: TOKEN,
    baseUrl,
    clock: options.clock ?? fixedClock('2026-11-30T10:00:00.000Z'),
    log: options.log ?? (() => undefined),
  });
}

function explorerMove(uci: string, san: string) {
  return { uci, san, averageRating: 1500, white: 40, draws: 5, black: 15, game: null };
}

function explorerResponse() {
  return {
    white: 60,
    draws: 10,
    black: 30,
    moves: [{ ...explorerMove('e2e4', 'e4'), opening: { eco: 'B00', name: "King's Pawn Game" } }],
    topGames: [],
    opening: null,
  };
}

function mastersResponse() {
  return {
    ...explorerResponse(),
    topGames: [
      {
        uci: 'e2e4',
        id: 'zEaZZlau',
        winner: 'black',
        white: { name: 'Nakamura, Hi', rating: 2816 },
        black: { name: 'Carlsen, M.', rating: 2839 },
        year: 2025,
        month: '2025-10',
      },
    ],
  };
}
