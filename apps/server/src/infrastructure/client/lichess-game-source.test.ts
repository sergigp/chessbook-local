import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createLichessGameSource } from './lichess-game-source';

interface Recorded {
  readonly url: string;
  readonly headers: IncomingHttpHeaders;
}

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

describe('lichess game source', () => {
  it('should parse finished standard games from the ndjson export', async () => {
    const body = [standardGame, variantGame, fromPositionGame, drawGame].map((game) => JSON.stringify(game)).join('\n');
    const { baseUrl, requests } = await fakeLichess(() => ({ status: 200, body: `${body}\n` }));
    const source = createLichessGameSource({ baseUrl, token: 'secret' });

    const games = await source.recentGames('Me', { max: 100 });

    expect(games).toEqual([
      {
        id: 'lichess:abcd1234',
        source: 'lichess',
        url: 'https://lichess.org/abcd1234',
        playedAt: '2026-11-29T10:05:00.000Z',
        white: 'Me',
        black: 'Rival',
        whiteRating: 1500,
        blackRating: 1480,
        result: '0-1',
        timeClass: 'blitz',
        pgn: standardGame.pgn,
      },
      {
        id: 'lichess:draw0001',
        source: 'lichess',
        url: 'https://lichess.org/draw0001',
        playedAt: '2026-11-28T10:00:00.000Z',
        white: 'Rival',
        black: 'Me',
        whiteRating: undefined,
        blackRating: 1500,
        result: '1/2-1/2',
        timeClass: 'rapid',
        pgn: drawGame.pgn,
      },
    ]);
    expect(requests).toEqual([
      {
        url: '/api/games/user/Me?max=100&pgnInJson=true&opening=false&clocks=false&evals=false',
        headers: expect.objectContaining({ accept: 'application/x-ndjson', authorization: 'Bearer secret' }),
      },
    ]);
  });

  it('should only request games since the given date', async () => {
    const { baseUrl, requests } = await fakeLichess(() => ({ status: 200, body: JSON.stringify(standardGame) }));
    const source = createLichessGameSource({ baseUrl });

    const games = await source.recentGames('Me', { since: new Date('2026-11-29T10:05:00.000Z'), max: 5 });

    expect(games).toEqual([]);
    expect(requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      [
        '/api/games/user/Me?max=5&pgnInJson=true&opening=false&clocks=false&evals=false&since=1795946700000&sort=dateAsc',
        undefined,
      ],
    ]);
  });

  it('should fail to fetch games of an unknown player', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 404, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    await expect(source.recentGames('ghost', { max: 5 })).rejects.toThrow('Lichess player ghost not found');
  });

  it('should fail to fetch games when lichess errors', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 429, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    await expect(source.recentGames('me', { max: 5 })).rejects.toThrow('Lichess responded 429');
  });

  it('should read ratings from the user profile', async () => {
    const profile = { perfs: { blitz: { rating: 1550 }, rapid: { rating: 1620 }, puzzle: { rating: 2000 } } };
    const { baseUrl, requests } = await fakeLichess(() => ({ status: 200, body: JSON.stringify(profile) }));
    const source = createLichessGameSource({ baseUrl });

    expect(await source.ratings('me')).toEqual({ bullet: undefined, blitz: 1550, rapid: 1620, classical: undefined });
    expect(requests.map((request) => request.url)).toEqual(['/api/user/me']);
  });

  it('should return no ratings for an unknown player', async () => {
    const { baseUrl } = await fakeLichess(() => ({ status: 404, body: '' }));
    const source = createLichessGameSource({ baseUrl });

    expect(await source.ratings('ghost')).toEqual(undefined);
  });
});

const standardGame = {
  id: 'abcd1234',
  variant: 'standard',
  speed: 'blitz',
  status: 'resign',
  createdAt: Date.parse('2026-11-29T10:00:00.000Z'),
  lastMoveAt: Date.parse('2026-11-29T10:05:00.000Z'),
  winner: 'black',
  players: { white: { user: { name: 'Me' }, rating: 1500 }, black: { user: { name: 'Rival' }, rating: 1480 } },
  pgn: '[Event "Rated blitz game"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 0-1\n',
};

const variantGame = { ...standardGame, id: 'zh000001', variant: 'crazyhouse' };

const fromPositionGame = {
  ...standardGame,
  id: 'fp000001',
  variant: 'fromPosition',
  initialFen: '8/8/8/8/8/8/8/K6k w - - 0 1',
};

const drawGame = {
  id: 'draw0001',
  variant: 'standard',
  speed: 'rapid',
  status: 'draw',
  createdAt: Date.parse('2026-11-28T10:00:00.000Z'),
  players: { white: { user: { name: 'Rival' } }, black: { user: { name: 'Me' }, rating: 1500 } },
  pgn: '1. d4 d5 1/2-1/2\n',
};

async function fakeLichess(
  respond: (url: string) => { status: number; body: string },
): Promise<{ baseUrl: string; requests: Recorded[] }> {
  const requests: Recorded[] = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url ?? '', headers: request.headers });
    const { status, body } = respond(request.url ?? '');
    response.writeHead(status, { 'content-type': 'application/x-ndjson' });
    response.end(body);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests };
}
