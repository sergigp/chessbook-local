import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { LichessStudy } from '../../domain/pgn/lichess-study';
import { createLichessStudyClient } from './lichess-study-client';

const STUDY_PGN = '[Event "Study: Chapter 1"]\n\n1. e4 e5 *\n';

let server: Server | undefined;

afterEach(async () => {
  await new Promise((resolve) => server?.close(resolve));
  server = undefined;
});

describe('lichess study client', () => {
  it('should fetch the pgn of a whole study with the token', async () => {
    const { baseUrl, requests } = await fakeLichess(200, STUDY_PGN);
    const client = createLichessStudyClient({ baseUrl, token: 'secret-token' });

    const pgn = await client.fetchPgn(LichessStudy.parse('https://lichess.org/study/AbCd1234'));

    expect(pgn).toEqual(STUDY_PGN);
    expect(requests).toEqual([
      { path: '/api/study/AbCd1234.pgn', authorization: 'Bearer secret-token', accept: 'application/x-chess-pgn' },
    ]);
  });

  it('should fetch the pgn of a chapter without a token', async () => {
    const { baseUrl, requests } = await fakeLichess(200, STUDY_PGN);
    const client = createLichessStudyClient({ baseUrl });

    const pgn = await client.fetchPgn(LichessStudy.parse('https://lichess.org/study/AbCd1234/XyZ98765'));

    expect(pgn).toEqual(STUDY_PGN);
    expect(requests).toEqual([
      { path: '/api/study/AbCd1234/XyZ98765.pgn', authorization: undefined, accept: 'application/x-chess-pgn' },
    ]);
  });

  it('should return nothing for an unknown study', async () => {
    const { baseUrl } = await fakeLichess(404, 'Not found');
    const client = createLichessStudyClient({ baseUrl });

    expect(await client.fetchPgn(LichessStudy.parse('https://lichess.org/study/AbCd1234'))).toBeUndefined();
  });

  it('should return nothing for a private study', async () => {
    const { baseUrl } = await fakeLichess(403, 'Forbidden');
    const client = createLichessStudyClient({ baseUrl });

    expect(await client.fetchPgn(LichessStudy.parse('https://lichess.org/study/AbCd1234'))).toBeUndefined();
  });

  it('should fail on a server error', async () => {
    const { baseUrl } = await fakeLichess(500, 'boom');
    const client = createLichessStudyClient({ baseUrl });

    await expect(client.fetchPgn(LichessStudy.parse('https://lichess.org/study/AbCd1234'))).rejects.toThrow(
      'Lichess study export failed with status 500',
    );
  });

  it('should fail when lichess does not answer in time', async () => {
    const { baseUrl } = await fakeLichess(200, STUDY_PGN, 1_000);
    const client = createLichessStudyClient({ baseUrl, timeoutMs: 50 });

    await expect(client.fetchPgn(LichessStudy.parse('https://lichess.org/study/AbCd1234'))).rejects.toThrow(
      'Lichess study export timed out',
    );
  });
});

interface RecordedRequest {
  readonly path: string | undefined;
  readonly authorization: string | undefined;
  readonly accept: IncomingHttpHeaders['accept'];
}

async function fakeLichess(
  status: number,
  body: string,
  delayMs = 0,
): Promise<{ baseUrl: string; requests: RecordedRequest[] }> {
  const requests: RecordedRequest[] = [];
  server = createServer((request, response) => {
    requests.push({ path: request.url, authorization: request.headers.authorization, accept: request.headers.accept });
    const timer = setTimeout(
      () => response.writeHead(status, { 'content-type': 'application/x-chess-pgn' }).end(body),
      delayMs,
    );
    response.on('close', () => clearTimeout(timer));
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}`, requests };
}
