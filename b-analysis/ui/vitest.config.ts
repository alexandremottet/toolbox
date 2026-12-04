import { defineConfig } from 'vitest/config'
import { timeouts } from '../../vitest.shared'

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    ...timeouts,
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
  },
})
