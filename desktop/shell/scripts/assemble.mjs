// Builds the all-in-one desktop frontend: launcher at dist/, each app at dist/<id>/ (base /<id>/).
import { join } from 'node:path';
import { apps, desktopDir, run } from './lib.mjs';

const dist = join(desktopDir, 'dist');
await run('pnpm', ['exec', 'vite', 'build', '--outDir', dist, '--emptyOutDir']);
for (const app of apps) {
  await run('pnpm', [
    '--filter',
    app.package,
    'exec',
    'vite',
    'build',
    '--base',
    `/${app.id}/`,
    '--outDir',
    join(dist, app.id),
    '--emptyOutDir',
  ]);
}
