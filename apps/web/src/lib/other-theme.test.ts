import { describe, expect, it } from 'vitest';
import { otherTheme } from './other-theme';

describe('otherTheme', () => {
  it('should return the other theme', () => {
    expect({ dark: otherTheme('dark'), light: otherTheme('light') }).toEqual({ dark: 'light', light: 'dark' });
  });
});
