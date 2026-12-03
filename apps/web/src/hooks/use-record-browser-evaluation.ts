import { useEffect, useRef } from 'react';
import { evaluationToRecord, type EngineSearch } from '../lib/evaluation-to-record';
import { useRecordEvaluation as useRecordEvaluationMutation } from '../queries/positions';

/**
 * Sends the browser engine's evaluation of `epd` to the server cache once it is deep enough and deeper than the one
 * the position report has (see `evaluationToRecord`). Each position is sent at most once per mount; nothing is sent
 * before the report is loaded.
 *
 * @example useRecordBrowserEvaluation(epd, report, useStockfish(epd));
 */
export function useRecordBrowserEvaluation(
  epd: string,
  report: { readonly evaluation?: { readonly depth: number } | undefined } | undefined,
  engine: EngineSearch,
): void {
  const record = useRecordEvaluationMutation().mutate;
  const recorded = useRef(new Set<string>());
  const loaded = report !== undefined;
  const cachedDepth = report?.evaluation?.depth ?? 0;
  const { thinking, depth, cp, mate, bestUci } = engine;
  useEffect(() => {
    if (!loaded || recorded.current.has(epd)) return;
    const evaluation = evaluationToRecord(epd, { thinking, depth, cp, mate, bestUci }, cachedDepth);
    if (!evaluation) return;
    recorded.current.add(epd);
    record(evaluation);
  }, [loaded, cachedDepth, thinking, depth, cp, mate, bestUci, epd, record]);
}
