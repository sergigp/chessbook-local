import { join } from 'node:path';

export const SMOKE_DIR = join(import.meta.dirname, '..');
export const REPO_ROOT = join(SMOKE_DIR, '..');
export const WEB_DIR = join(REPO_ROOT, 'apps/web');
export const WEB_DIST_DIR = join(WEB_DIR, 'dist');
/** Playwright's outputDir; CI uploads it. */
export const TEST_RESULTS_DIR = join(SMOKE_DIR, 'test-results');
