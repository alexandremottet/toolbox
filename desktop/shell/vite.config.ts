import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { toolboxTheme } from '@toolbox/theme/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss(), toolboxTheme()],
  server: { port: 5170, strictPort: true },
  clearScreen: false,
});
