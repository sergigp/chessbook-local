import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The Vitest projects StrykerJS runs per mutant (stryker.config.mjs): only the ones whose tests exercise the mutated
// code, so the web suite never runs for a mutant. `@chessbook/domain` is aliased to this checkout's sources: through
// node_modules it would resolve to the original, unmutated package outside Stryker's sandbox, and the server's tests
// would never see a mutant of the shared domain.
const domainSources = fileURLToPath(new URL('./packages/domain/src/', import.meta.url));
const resolve = { alias: [{ find: /^@chessbook\/domain\/(.*)$/, replacement: `${domainSources}$1.ts` }] };

export default defineConfig({
  test: {
    projects: [
      { extends: './packages/domain/vitest.config.ts', root: './packages/domain', resolve },
      { extends: './apps/server/vitest.config.ts', root: './apps/server', resolve },
    ],
  },
});
