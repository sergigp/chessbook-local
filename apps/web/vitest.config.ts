import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    name: 'web',
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    // React only ships `act` in its development build; a shell with NODE_ENV=production would load the other one.
    env: { NODE_ENV: 'test' },
    setupFiles: ['src/test-support/setup.ts'],
  },
});
