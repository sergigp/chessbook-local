import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import { RatingBand } from '../../domain/explorer/rating-band';
import { parseCloudEval } from '../repositories/lichess-cloud-eval-client';
import { parseExplorerResponse } from '../repositories/lichess-explorer-client';
import { fakeExplorerClient } from './fake-explorer-client';
import { fakeEvaluator } from './fake-evaluator';

/**
 * Real explorer / cloud-eval answers recorded by `scripts/record-explorer-fixtures.ts`: every position along
 * 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6 and after 1.e4 c5 (Lichess 1500 blitz band, masters, cloud eval), the most
 * played masters line (14 plies) from the start and from the end of the Italian line, and one masters game PGN.
 */
/** Recorded answers keyed by the position they answer. */
const RawPositions = z.record(Epd, z.unknown());

const DIRECTORY = resolve(import.meta.dirname, '../repositories/__fixtures__/explorer');

/** Band of the recorded `/lichess` answers (Lichess 1500, blitz → 1400,1600 | blitz,rapid). */
export const RECORDED_BAND: RatingBand = readFixture('lichess.json', z.object({ band: RatingBand })).band;

export function recordedLichessPositions(): Record<string, ExplorerPosition> {
  return parsePositions(readFixture('lichess.json', z.object({ positions: RawPositions })).positions);
}

export function recordedMastersPositions(): Record<string, ExplorerPosition> {
  return parsePositions(readFixture('masters.json', RawPositions));
}

export function recordedMasterGamePgns(): Record<string, string> {
  return readFixture('masters-pgn.json', z.record(z.string(), z.string()));
}

/** Cloud evaluations of the recorded positions plus those derived from their PVs (deepest wins). */
export function recordedEvaluations(): Record<string, Evaluation> {
  const recorded = Object.entries(readFixture('cloud-eval.json', RawPositions)).flatMap(([epd, raw]) => {
    if (raw === null) return [];
    const parsed = parseCloudEval(Epd.parse(epd), raw);
    return [...parsed.children.entries(), [epd, parsed.position] as const];
  });
  return recorded.reduce<Record<string, Evaluation>>((all, [epd, evaluation]) => {
    const current = all[epd];
    return current && current.depth >= evaluation.depth ? all : { ...all, [epd]: evaluation };
  }, {});
}

export function recordedExplorerClient() {
  return fakeExplorerClient({
    lichess: recordedLichessPositions(),
    masters: recordedMastersPositions(),
    masterGamePgns: recordedMasterGamePgns(),
  });
}

export function recordedEvaluator() {
  return fakeEvaluator(recordedEvaluations());
}

function parsePositions(raw: Record<Epd, unknown>): Record<string, ExplorerPosition> {
  return Object.fromEntries(
    Object.entries(raw).map(([epd, response]) => [epd, parseExplorerResponse(Epd.parse(epd), response)]),
  );
}

function readFixture<T>(name: string, schema: z.ZodType<T>): T {
  return schema.parse(JSON.parse(readFileSync(resolve(DIRECTORY, name), 'utf8')));
}
