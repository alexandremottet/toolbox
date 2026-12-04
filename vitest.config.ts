import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { timeouts } from './vitest.shared';

// One process and one worker pool for every package, so suites do not compete for the CPU (pnpm -r ran one vitest pool per package).
const pkgOf = (dir: string): { name?: string; scripts?: { test?: string } } | undefined => {
  try {
    return JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  } catch {
    return undefined;
  }
};

const projects = readdirSync('.', { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
  .flatMap((d) =>
    readdirSync(d.name, { withFileTypes: true })
      .filter((c) => c.isDirectory())
      .map((c) => `${d.name}/${c.name}`),
  )
  .filter((dir) => !!pkgOf(dir)?.scripts?.test)
  .map((dir) => (existsSync(`${dir}/vitest.config.ts`) ? dir : { test: { name: pkgOf(dir)!.name, root: dir, ...timeouts } }));

export default defineConfig({ test: { projects, passWithNoTests: true } });
