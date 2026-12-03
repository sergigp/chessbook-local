import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { assertOnlyDeclaredRequests } from './in-process-api';

afterEach(() => {
  cleanup();
  // `inProcessApi()` stubs fetch
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  assertOnlyDeclaredRequests();
});
