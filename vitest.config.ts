import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The storefront is written with the automatic JSX runtime, so tests need the same transform.
  esbuild: { jsx: 'automatic' },
  test: {
    setupFiles: ['./tools/vitest-setup.ts'],
  },
});
