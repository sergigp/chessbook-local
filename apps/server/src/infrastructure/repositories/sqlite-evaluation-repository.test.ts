import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { fixedClock } from '../shared/clock';
import { testDatabase } from '../shared/test-database';
import { createSqliteEvaluationRepository } from './sqlite-evaluation-repository';

describe('sqlite evaluation repository', () => {
  it('should replace the stored evaluation of a position', async () => {
    const db = await testDatabase();
    const evaluations = createSqliteEvaluationRepository(db, fixedClock('2026-11-30T12:00:00.000Z'));
    await evaluations.save(START_EPD, Evaluation.parse({ cp: 20, depth: 30, bestUci: 'e2e4', source: 'cloud' }));

    await evaluations.save(START_EPD, Evaluation.parse({ mate: 3, depth: 12, source: 'browser' }));

    expect(await evaluations.find(START_EPD)).toEqual({ mate: 3, depth: 12, source: 'browser' });
  });

  it('should find nothing for a position never evaluated', async () => {
    const db = await testDatabase();
    const evaluations = createSqliteEvaluationRepository(db, fixedClock('2026-11-30T12:00:00.000Z'));

    expect(await evaluations.find(START_EPD)).toBeUndefined();
  });
});
