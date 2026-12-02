import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/domain', 'apps/server', 'apps/web'],
    coverage: {
      provider: 'v8',
      include: ['apps/*/src/**/*.{ts,tsx}', 'packages/*/src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/__fixtures__/**',
        '**/*.d.ts',
        'apps/*/src/**/testing/**',
        'apps/web/src/main.tsx',
        'apps/web/src/test-setup.ts',
      ],
      reporter: ['text-summary', 'html', 'json-summary'],
      // A ratchet: just below the measured numbers. Raise them as coverage grows, never lower them.
      thresholds: { lines: 70, branches: 56, functions: 68, statements: 69 },
    },
  },
});
