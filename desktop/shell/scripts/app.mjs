// One standalone desktop app per web app: same Rust shell, config overridden from the app's package.json "toolbox" field.
// Usage: pnpm app <dev|build> <id> [extra tauri args]
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { desktopDir, findApp, run } from './lib.mjs';

const [cmd, id, ...extra] = process.argv.slice(2);
if (!['dev', 'build'].includes(cmd) || !id) {
  console.error('Usage: pnpm app <dev|build> <id> [tauri args]');
  process.exit(1);
}
const app = findApp(id);

const config = {
  productName: app.name,
  mainBinaryName: `toolbox-${app.id}`,
  identifier: `dev.toolbox.${app.id}`,
  build: {
    devUrl: `http://localhost:${app.port}`,
    // Relative: Tauri parses an absolute Windows path (C:\...) as a URL with scheme "c" and loads nothing.
    frontendDist: relative(join(desktopDir, 'src-tauri'), join(app.dir, 'dist')).replaceAll('\\', '/'),
    beforeDevCommand: `pnpm --filter ${app.package} dev`,
    beforeBuildCommand: `pnpm --filter ${app.package} build`,
  },
  app: {
    windows: [{ label: 'main', title: app.name, width: 1280, height: 860, minWidth: 800, minHeight: 600 }],
  },
};

// Passed as a file: inline JSON would be mangled by cmd.exe on Windows.
const configFile = join(tmpdir(), `toolbox-${app.id}.tauri.json`);
writeFileSync(configFile, JSON.stringify(config));
await run('pnpm', ['exec', 'tauri', cmd, '--config', configFile, ...extra]);
