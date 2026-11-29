// Launcher + every registered app on their own Vite dev servers (web, or `tauri dev` beforeDevCommand).
import { apps, run } from './lib.mjs';

const filters = ['@toolbox/desktop', ...apps.map((a) => a.package)].flatMap((p) => ['--filter', p]);
await run('pnpm', ['--parallel', ...filters, 'run', 'dev']);
