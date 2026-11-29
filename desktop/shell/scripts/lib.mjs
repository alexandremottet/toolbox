import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const desktopDir = fileURLToPath(new URL('..', import.meta.url));
export const rootDir = fileURLToPath(new URL('../../..', import.meta.url));

/** Every `<product>/web` package with a "toolbox" field in its package.json is a desktop app. */
export function discoverApps(root = rootDir) {
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
    .map((d) => join(root, d.name, 'web'))
    .filter((dir) => existsSync(join(dir, 'package.json')))
    .map((dir) => ({ dir, pkg: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) }))
    .filter(({ pkg }) => pkg.toolbox)
    .map(({ dir, pkg }) => ({ id: dir.split(/[\\/]/).at(-2), package: pkg.name, dir, ...pkg.toolbox }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export const apps = discoverApps();

export function findApp(id) {
  const app = apps.find((a) => a.id === id);
  if (!app) {
    console.error(`Unknown app "${id}". Known: ${apps.map((a) => a.id).join(', ')}`);
    process.exit(1);
  }
  return app;
}

/** Runs a command, inheriting stdio; resolves on success, exits the process on failure. */
export function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    // Windows: pnpm is pnpm.cmd, which Node only spawns through a shell; keep args shell-safe (no quotes/spaces).
    const child = spawn(cmd, args, { stdio: 'inherit', cwd: desktopDir, shell: process.platform === 'win32', ...opts });
    child.on('exit', (code) => (code === 0 ? resolve() : process.exit(code ?? 1)));
  });
}
