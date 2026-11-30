/**
 * Records real Lichess explorer / cloud-eval responses used as test fixtures.
 *
 *   pnpm --filter @chessbook/server exec tsx --env-file=../../.env.local scripts/record-explorer-fixtures.ts
 *
 * Positions: every position along 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6 and after 1.e4 c5 (Lichess 1500 blitz band +
 * masters + cloud eval), the most played masters line from the start and from the end of that line (plans), and the
 * PGN of the first masters top game at the start position (model games).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { epdToFen, START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, playLine, playUci } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { ratingBandFor } from '../src/domain/explorer/rating-band';

const EXPLORER = 'https://explorer.lichess.ovh';
const CLOUD_EVAL = 'https://lichess.org/api/cloud-eval';
const SPACING_MS = 1000;
const MAIN_LINE_PLIES = 14;
const OUT = resolve(import.meta.dirname, '../src/infrastructure/repositories/__fixtures__/explorer');

const ONBOARDING_LINE = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6'] as Uci[];
const SICILIAN_LINE = ['e2e4', 'c7c5'] as Uci[];

const token = process.env.LICHESS_TOKEN;
if (!token) throw new Error('LICHESS_TOKEN missing (run with --env-file=../../.env.local)');
const headers = { authorization: `Bearer ${token}` };
const band = ratingBandFor(DEFAULT_SETTINGS);

const lichess: Record<string, unknown> = {};
const masters: Record<string, unknown> = {};
const cloudEval: Record<string, unknown> = {};
const mastersPgn: Record<string, string> = {};

const linePositions = [...positionsAlong(ONBOARDING_LINE), ...positionsAlong(SICILIAN_LINE).slice(2)];
for (const epd of linePositions) {
  lichess[epd] = await getJson(
    `${EXPLORER}/lichess?variant=standard&fen=${fen(epd)}&speeds=${band.speeds.join(',')}&ratings=${band.ratings.join(',')}&moves=30&topGames=0&recentGames=0`,
  );
  masters[epd] = await mastersAt(epd);
  cloudEval[epd] = (await getJson(`${CLOUD_EVAL}?fen=${fen(epd)}&multiPv=5`)) ?? null;
}
await followMastersLine(START_EPD);
await followMastersLine(epdAfterLine(ONBOARDING_LINE) as Epd);

const firstGame = (masters[START_EPD] as { topGames: { id: string }[] }).topGames[0];
if (firstGame) mastersPgn[firstGame.id] = await getText(`${EXPLORER}/masters/pgn/${firstGame.id}`);

mkdirSync(OUT, { recursive: true });
write('lichess.json', { band, positions: lichess });
write('masters.json', masters);
write('cloud-eval.json', cloudEval);
write('masters-pgn.json', mastersPgn);
console.log(`recorded ${Object.keys(lichess).length} band, ${Object.keys(masters).length} masters positions`);

async function followMastersLine(from: Epd): Promise<void> {
  let epd = from;
  for (let ply = 0; ply < MAIN_LINE_PLIES; ply++) {
    const response = (masters[epd] ??= await mastersAt(epd)) as { moves: { uci: string }[] };
    const top = response.moves[0];
    const next = top && playUci(epd, top.uci);
    if (!next) return;
    epd = next.epdAfter;
  }
  masters[epd] ??= await mastersAt(epd);
}

function mastersAt(epd: Epd): Promise<unknown> {
  return getJson(`${EXPLORER}/masters?fen=${fen(epd)}&moves=30&topGames=15`);
}

function positionsAlong(line: Uci[]): Epd[] {
  return [START_EPD, ...(playLine(line) ?? []).map((move) => move.epdAfter)];
}

function fen(epd: Epd): string {
  return encodeURIComponent(epdToFen(epd));
}

async function getJson(url: string): Promise<unknown> {
  const response = await get(url);
  if (response.status === 404) return undefined;
  return response.json();
}

async function getText(url: string): Promise<string> {
  return (await get(url)).text();
}

async function get(url: string): Promise<Response> {
  await new Promise((done) => setTimeout(done, SPACING_MS));
  const response = await fetch(url, { headers });
  if (response.status === 429) {
    await new Promise((done) => setTimeout(done, 60_000));
    return get(url);
  }
  if (!response.ok && response.status !== 404) throw new Error(`${response.status} for ${url.split('?')[0]}`);
  return response;
}

function write(name: string, value: unknown): void {
  writeFileSync(resolve(OUT, name), `${JSON.stringify(value, null, 1)}\n`);
}
