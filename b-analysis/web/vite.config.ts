import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import pkg from "./package.json" with { type: "json" };
import { dictionaryPlugin } from "./vite/dictionary";

const appDir = fileURLToPath(new URL(".", import.meta.url));

// @vitejs/plugin-react needs a newer vite; esbuild's automatic JSX runtime is enough (no fast refresh).
export default defineConfig({
	base: process.env.TOOLBOX_BASE ?? "/",
	esbuild: { jsx: "automatic" },
	plugins: [dictionaryPlugin(appDir)],
	server: { port: pkg.toolbox.port, strictPort: true },
	preview: { port: pkg.toolbox.port },
	build: {
		target: "es2022",
		rollupOptions: {
			onwarn(warning, warn) {
				if (warning.code === "MODULE_LEVEL_DIRECTIVE") return;
				warn(warning);
			},
		},
	},
});
