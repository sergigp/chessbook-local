import { describe, expect, it } from 'vitest';
import { NoteText } from './note-text';

describe('NoteText', () => {
  it.each(['', 'Main line', 'x'.repeat(4000)])('should accept a text of %#', (value) => {
    expect(NoteText.safeParse(value)).toEqual({ success: true, data: value });
  });

  it('should reject a text longer than 4000 characters', () => {
    expect(NoteText.safeParse('x'.repeat(4001)).error?.issues.map((issue) => issue.message)).toEqual([
      'Too big: expected string to have <=4000 characters',
    ]);
  });
});
