// Mutation testing (StrykerJS) over the pure logic: the shared domain package and the server's domain layer.
// Run it with `scripts/run-tests.sh --mutation` (or `pnpm exec stryker run`); reports land in reports/mutation/.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  // Listed explicitly: under pnpm, Stryker can't discover plugins next to its own package.
  plugins: ['@stryker-mutator/vitest-runner'],
  // forks, not Stryker's default threads: tests that set process.env.TZ only change the time zone in a process.
  vitest: { configFile: 'vitest.mutation.config.ts', related: false, pool: 'forks' },
  mutate: [
    'packages/domain/src/**/*.ts',
    'apps/server/src/domain/**/*.ts',
    '!**/*.test.ts',
    '!**/__fixtures__/**',
    // Error classes: tagged errors with a message, nothing to kill.
    '!**/errors.ts',
  ],
  coverageAnalysis: 'perTest',
  concurrency: 8,
  // Only mutants in changed code (or covered by changed tests) are rerun. The file is local (gitignored: 4 MB, rewritten
  // every run); the mutation workflow caches it between runs. `stryker run --force` reruns everything.
  incremental: true,
  incrementalFile: 'reports/stryker-incremental.json',
  reporters: ['html', 'clear-text', 'json', 'progress'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  clearTextReporter: { allowColor: false, logTests: false, reportScoreTable: true },
  // A ratchet: just below the measured score. Raise it as the score grows, never lower it.
  thresholds: { high: 90, low: 75, break: 85 },
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always',
};
