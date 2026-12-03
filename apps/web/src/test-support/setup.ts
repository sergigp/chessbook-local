import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  // `inProcessApi()` stubs fetch
  vi.unstubAllGlobals();
});
