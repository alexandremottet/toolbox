import { defineConfig, mergeConfig } from 'vitest/config';
import vite from './vite.config';

export default mergeConfig(
  vite,
  defineConfig({
    test: { environment: 'jsdom', testTimeout: 15000, setupFiles: ['test/setup.ts'], include: ['test/**/*.test.{ts,tsx}'] },
  }),
);
