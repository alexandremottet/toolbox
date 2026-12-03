import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// One process and one worker pool for every package on vitest 5, so suites no longer compete for the CPU (pnpm -r ran four vitest pools at once).
// Packages still on vitest 2 (b-analysis) run on their own.
const onVitest5 = (dir: string): boolean => {
  try {
    const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
    return /^\^?5\./.test(pkg.devDependencies?.vitest ?? '') && !!pkg.scripts?.test;
  } catch {
    return false;
  }
};

const projects = readdirSync('.', { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
  .flatMap((d) => readdirSync(d.name, { withFileTypes: true }).filter((c) => c.isDirectory()).map((c) => `${d.name}/${c.name}`))
  .filter(onVitest5);

export default defineConfig({ test: { projects, passWithNoTests: true } });
