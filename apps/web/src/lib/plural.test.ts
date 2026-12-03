import { describe, expect, it } from 'vitest';
import { plural } from './plural';

describe('plural', () => {
  it('should add an s unless the count is one', () => {
    expect([plural(0, 'move'), plural(1, 'move'), plural(2, 'move')]).toEqual(['0 moves', '1 move', '2 moves']);
  });
});
