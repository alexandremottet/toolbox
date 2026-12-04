import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { timeouts } from '../../vitest.shared';

export default defineConfig({
  plugins: [react()],
  test: { ...timeouts, environment: 'jsdom', setupFiles: ['test/setup.ts'], include: ['test/**/*.test.{ts,tsx}'] },
});
