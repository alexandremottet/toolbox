import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { toolboxTheme } from '@toolbox/theme/vite';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: process.env.TOOLBOX_BASE ?? '/',
  plugins: [react(), tailwindcss(), toolboxTheme({ legacyModeKey: 'comptes-theme' })],
  server: { port: pkg.toolbox.port, strictPort: true },
});
