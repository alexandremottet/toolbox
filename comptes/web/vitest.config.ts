import { defineConfig, mergeConfig } from 'vitest/config';
import vite from './vite.config';
import { timeouts } from '../../vitest.shared';

export default mergeConfig(
  vite,
  defineConfig({
    test: { environment: 'jsdom', ...timeouts, setupFiles: ['test/setup.ts'], include: ['test/**/*.test.{ts,tsx}'] },
  }),
);
