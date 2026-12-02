import { describe, expect, it } from 'vitest';
import { RepertoireName } from './repertoire-name';

describe('RepertoireName', () => {
  it('should trim a name', () => {
    expect(RepertoireName.safeParse('  Sicilian  ')).toEqual({ success: true, data: 'Sicilian' });
  });

  it.each(['', '   ', 'x'.repeat(81)])('should reject %j', (value) => {
    expect(RepertoireName.safeParse(value).success).toEqual(false);
  });
});
