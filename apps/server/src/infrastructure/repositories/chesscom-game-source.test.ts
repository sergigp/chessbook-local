import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import archive from './__fixtures__/chesscom-archive.json';
import stats from './__fixtures__/chesscom-stats.json';
import { createChesscomGameSource } from './chesscom-game-source';

interface Recorded {
  readonly url: string;
  readonly headers: IncomingHttpHeaders;
}

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

describe('chess.com game source', () => {
  it('should fetch recent standard games newest first from the last archives', async () => {
    const { baseUrl, requests } = await fakeChesscom((url, base) => {
      if (url === '/pub/player/hero/games/archives') {
        return { archives: ['2026/06', '2026/09', '2026/10', '2026/11'].map((m) => `${base}/archive/${m}`) };
      }
      if (url === '/archive/2026/11') return archive;
      if (url === '/archive/2026/10') return { games: [variantGame] };
      return { games: [] };
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('Hero', { max: 200 });

    expect(games.map(({ id, playedAt, result }) => ({ id, playedAt, result }))).toEqual([
      { id: 'chesscom:100000000003', playedAt: '2026-11-30T20:27:59.000Z', result: '0-1' },
      { id: 'chesscom:100000000002', playedAt: '2026-11-30T15:21:43.000Z', result: '0-1' },
      { id: 'chesscom:100000000001', playedAt: '2026-11-30T15:16:44.000Z', result: '1-0' },
    ]);
    expect(games[0]).toEqual({
      id: 'chesscom:100000000003',
      source: 'chesscom',
      url: 'https://www.chess.com/game/live/100000000003',
      playedAt: '2026-11-30T20:27:59.000Z',
      white: 'villain1',
      black: 'hero',
      whiteRating: 1164,
      blackRating: 1190,
      result: '0-1',
      timeClass: 'rapid',
      pgn: archive.games[2]?.pgn,
    });
    expect(requests.map((request) => request.url)).toEqual([
      '/pub/player/hero/games/archives',
      '/archive/2026/11',
      '/archive/2026/10',
      '/archive/2026/09',
    ]);
    expect(requests[0]?.headers['user-agent']).toEqual('chessbook-local (personal use)');
  });

  it('should only fetch archives since the given date', async () => {
    const { baseUrl, requests } = await fakeChesscom((url, base) => {
      if (url.endsWith('/games/archives')) {
        return { archives: ['2026/09', '2026/10', '2026/11'].map((m) => `${base}/archive/${m}`) };
      }
      return url === '/archive/2026/11' ? archive : { games: [] };
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('hero', { since: new Date('2026-11-30T20:00:00Z'), max: 10 });

    expect(games.map((game) => game.playedAt)).toEqual(['2026-11-30T20:27:59.000Z']);
    expect(requests.map((request) => request.url)).toEqual(['/pub/player/hero/games/archives', '/archive/2026/11']);
  });

  it('should stop paginating archives once enough games are fetched', async () => {
    const { baseUrl, requests } = await fakeChesscom((url, base) => {
      if (url.endsWith('/games/archives')) {
        return { archives: ['2026/10', '2026/11'].map((m) => `${base}/archive/${m}`) };
      }
      return archive;
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('hero', { max: 2 });

    expect(games.map((game) => game.playedAt)).toEqual(['2026-11-30T20:27:59.000Z', '2026-11-30T15:21:43.000Z']);
    expect(requests.map((request) => request.url)).toEqual(['/pub/player/hero/games/archives', '/archive/2026/11']);
  });

  it('should fetch the oldest games since the given date first', async () => {
    const { baseUrl, requests } = await fakeChesscom((url, base) => {
      if (url.endsWith('/games/archives')) {
        return { archives: ['2026/10', '2026/11', '2026/12'].map((m) => `${base}/archive/${m}`) };
      }
      return url === '/archive/2026/11' ? archive : { games: [] };
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('hero', { since: new Date('2026-11-01T00:00:00Z'), max: 2 });

    expect(games.map((game) => game.playedAt)).toEqual(['2026-11-30T15:16:44.000Z', '2026-11-30T15:21:43.000Z']);
    expect(requests.map((request) => request.url)).toEqual(['/pub/player/hero/games/archives', '/archive/2026/11']);
  });

  it('should fail to fetch games of an unknown player', async () => {
    const { baseUrl } = await fakeChesscom(() => undefined);
    const source = createChesscomGameSource({ baseUrl });

    await expect(source.recentGames('ghost', { max: 10 })).rejects.toThrow('Chess.com player ghost not found');
  });

  it('should fail to fetch games when chess.com errors', async () => {
    const source = createChesscomGameSource({
      baseUrl: 'https://chesscom.test',
      fetch: async () => new Response('oops', { status: 502 }),
    });

    await expect(source.recentGames('hero', { max: 10 })).rejects.toThrow(
      'Chess.com responded 502 for /pub/player/hero/games/archives',
    );
  });

  it('should skip a game in a shape it does not read', async () => {
    const { baseUrl } = await fakeChesscom((url, base) => {
      if (url === '/pub/player/hero/games/archives') return { archives: [`${base}/archive/2026/11`] };
      return { games: [{ url: 'https://www.chess.com/game/live/9', rules: 'bughouse' }, ...archive.games] };
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('hero', { max: 200 });

    expect(games.map((game) => game.id)).toEqual([
      'chesscom:100000000003',
      'chesscom:100000000002',
      'chesscom:100000000001',
    ]);
  });

  it('should skip a monthly archive that no longer exists', async () => {
    const { baseUrl } = await fakeChesscom((url, base) => {
      if (url === '/pub/player/hero/games/archives') {
        return { archives: ['2026/10', '2026/11'].map((m) => `${base}/archive/${m}`) };
      }
      return url === '/archive/2026/10' ? archive : undefined;
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('hero', { max: 200 });

    expect(games.map((game) => game.id)).toEqual([
      'chesscom:100000000003',
      'chesscom:100000000002',
      'chesscom:100000000001',
    ]);
  });

  it('should read draws and unfinished games from the result codes', async () => {
    const { baseUrl } = await fakeChesscom((url, base) => {
      if (url === '/pub/player/hero/games/archives') return { archives: [`${base}/archive/2026/11`] };
      return {
        games: [
          {
            ...drawnGame,
            url: 'https://www.chess.com/game/live/7',
            white: { ...drawnGame.white, result: 'stalemate' },
          },
          {
            ...drawnGame,
            url: 'https://www.chess.com/game/live/8',
            white: { ...drawnGame.white, result: 'abandoned' },
          },
        ],
      };
    });
    const source = createChesscomGameSource({ baseUrl });

    const games = await source.recentGames('hero', { max: 200 });

    expect(games.map(({ id, result }) => ({ id, result }))).toEqual([
      { id: 'chesscom:7', result: '1/2-1/2' },
      { id: 'chesscom:8', result: '*' },
    ]);
  });

  it('should read ratings from player stats', async () => {
    const { baseUrl } = await fakeChesscom((url) => (url === '/pub/player/hero/stats' ? stats : undefined));
    const source = createChesscomGameSource({ baseUrl });

    expect(await source.ratings('hero')).toEqual({
      bullet: undefined,
      blitz: 773,
      rapid: 1190,
      classical: 1298,
    });
  });

  it('should return no ratings for an unknown player', async () => {
    const { baseUrl } = await fakeChesscom(() => undefined);
    const source = createChesscomGameSource({ baseUrl });

    expect(await source.ratings('ghost')).toEqual(undefined);
  });
});

const variantGame = {
  url: 'https://www.chess.com/game/live/1',
  pgn: '1. e4 *',
  end_time: 1793000000,
  time_class: 'blitz',
  rules: 'chess960',
  white: { username: 'hero', rating: 1000, result: 'win' },
  black: { username: 'x', rating: 1000, result: 'resigned' },
};

const drawnGame = {
  url: 'https://www.chess.com/game/live/7',
  pgn: '1. e4 e5 *',
  end_time: 1793000000,
  time_class: 'blitz',
  rules: 'chess',
  white: { username: 'hero', rating: 1000, result: 'stalemate' },
  black: { username: 'x', rating: 1000, result: 'stalemate' },
};

/** Local Chess.com stand-in: `respond` returns the JSON body, undefined = 404. */
async function fakeChesscom(
  respond: (url: string, baseUrl: string) => unknown,
): Promise<{ baseUrl: string; requests: Recorded[] }> {
  const requests: Recorded[] = [];
  let baseUrl = '';
  const server = createServer((request, response) => {
    requests.push({ url: request.url ?? '', headers: request.headers });
    const body = respond(request.url ?? '', baseUrl);
    response.writeHead(body === undefined ? 404 : 200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body ?? { message: 'not found' }));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { baseUrl, requests };
}
