import { fileURLToPath } from 'node:url'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'
import { defineConfig } from 'vite'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// @vitejs/plugin-react 6 needs vite 8; esbuild's automatic runtime is enough for the preview.
export default defineConfig({
  root: here('./src/__preview__'),
  esbuild: { jsx: 'automatic' },
  css: {
    postcss: { plugins: [tailwindcss({ config: here('./tailwind.config.cjs') }), autoprefixer()] },
  },
  build: { outDir: here('./preview-dist'), emptyOutDir: true },
})
