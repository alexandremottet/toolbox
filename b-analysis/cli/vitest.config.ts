import { defineConfig } from "vitest/config";
import { timeouts } from "../../vitest.shared";

// picocolors reads CI / FORCE_COLOR when it loads: without this the CLI output carries ANSI codes on CI only.
export default defineConfig({ test: { ...timeouts, env: { NO_COLOR: "1" } } });
