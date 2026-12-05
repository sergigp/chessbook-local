import { describe, expect, it } from 'vitest';
import { LineEnd } from './line-end';

describe('LineEnd', () => {
  it.each([
    ['at the initial position', { ply: 0, evaluation: evaluation() }],
    [
      'with an assessment',
      {
        ply: 5,
        evaluation: evaluation(),
        assessment: {
          material: 'You are up 1 point of material',
          mine: { strengths: ['Passed pawn on d5'], weaknesses: [] },
          theirs: { strengths: [], weaknesses: ['Isolated pawn on e6'] },
        },
      },
    ],
  ])('should accept a line end %s', (_, lineEnd) => {
    expect(LineEnd.safeParse(lineEnd)).toEqual({ success: true, data: lineEnd });
  });

  it.each([
    ['a negative ply', { ply: -1, evaluation: evaluation() }, 'Too small: expected number to be >=0'],
    ['a fractional ply', { ply: 1.5, evaluation: evaluation() }, 'Invalid input: expected int, received number'],
    [
      'an assessment without their side',
      { ply: 5, evaluation: evaluation(), assessment: { material: 'Material is level', mine: sideAssessment() } },
      'Invalid input: expected object, received undefined',
    ],
    [
      'a side assessment without weaknesses',
      {
        ply: 5,
        evaluation: evaluation(),
        assessment: { material: 'Material is level', mine: { strengths: [] }, theirs: sideAssessment() },
      },
      'Invalid input: expected array, received undefined',
    ],
  ])('should reject %s', (_, lineEnd, message) => {
    expect(LineEnd.safeParse(lineEnd).error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});

function evaluation() {
  return { cp: 180, depth: 30, source: 'cloud' };
}

function sideAssessment() {
  return { strengths: [], weaknesses: [] };
}
