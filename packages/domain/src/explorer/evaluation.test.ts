import { describe, expect, it } from 'vitest';
import { Evaluation, evaluationCp } from './evaluation';

describe('Evaluation', () => {
  it.each(['cloud', 'local', 'browser'])('should accept an evaluation from the %s engine', (source) => {
    const evaluation = { cp: 25, depth: 20, bestUci: 'e2e4', source };

    expect(Evaluation.safeParse(evaluation)).toEqual({ success: true, data: evaluation });
  });

  it.each([
    ['a negative depth', { cp: 25, depth: -1, source: 'cloud' }],
    ['an unknown source', { cp: 25, depth: 20, source: 'oracle' }],
    ['a fractional centipawn value', { cp: 2.5, depth: 20, source: 'cloud' }],
  ])('should reject %s', (_, evaluation) => {
    expect(Evaluation.safeParse(evaluation).success).toEqual(false);
  });
});

describe('evaluationCp', () => {
  it.each([
    ['centipawns as they are', { cp: -35 }, -35],
    ['no score as level', {}, 0],
    ['a mate for white close to +10000', { mate: 3 }, 9997],
    ['a mate for black close to -10000', { mate: -3 }, -9997],
  ])('should read %s', (_, score, cp) => {
    expect(evaluationCp({ ...score, depth: 20, source: 'cloud' })).toEqual(cp);
  });
});
