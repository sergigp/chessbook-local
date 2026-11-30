import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import type { RatingBand } from '../../domain/explorer/rating-band';
import { parseCloudEval } from '../repositories/cloud-eval-evaluator';
import { parseExplorerResponse } from '../repositories/lichess-explorer-client';
import { fakeExplorerClient } from './fake-explorer-client';
import { fakeEvaluator } from './fake-evaluator';

/**
 * Real explorer / cloud-eval answers recorded by `scripts/record-explorer-fixtures.ts`: every position along
 * 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6 and after 1.e4 c5 (Lichess 1500 blitz band, masters, cloud eval), the most
 * played masters line (14 plies) from the start and from the end of the Italian line, and one masters game PGN.
 */
const DIRECTORY = resolve(import.meta.dirname, '../repositories/__fixtures__/explorer');

/** Band of the recorded `/lichess` answers (Lichess 1500, blitz → 1400,1600 | blitz,rapid). */
export const RECORDED_BAND: RatingBand = readFixture<{ band: RatingBand }>('lichess.json').band;

export function recordedLichessPositions(): Record<string, ExplorerPosition> {
  return parsePositions(readFixture<{ positions: Record<string, unknown> }>('lichess.json').positions);
}

export function recordedMastersPositions(): Record<string, ExplorerPosition> {
  return parsePositions(readFixture<Record<string, unknown>>('masters.json'));
}

export function recordedMasterGamePgns(): Record<string, string> {
  return readFixture<Record<string, string>>('masters-pgn.json');
}

/** Cloud evaluations of the recorded positions plus those derived from their PVs (deepest wins). */
export function recordedEvaluations(): Record<string, Evaluation> {
  const recorded = Object.entries(readFixture<Record<string, unknown>>('cloud-eval.json')).flatMap(([epd, raw]) => {
    if (raw === null) return [];
    const parsed = parseCloudEval(epd as Epd, raw);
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

function parsePositions(raw: Record<string, unknown>): Record<string, ExplorerPosition> {
  return Object.fromEntries(
    Object.entries(raw).map(([epd, response]) => [epd, parseExplorerResponse(epd as Epd, response)]),
  );
}

function readFixture<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(DIRECTORY, name), 'utf8')) as T;
}
