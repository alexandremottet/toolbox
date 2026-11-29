import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APPS, appUrl } from '../src/apps';
// @ts-expect-error plain ESM script without types
import { discoverApps } from '../scripts/lib.mjs';

const root = new URL('../../../', import.meta.url);

describe('app discovery', () => {
  it('finds every product web app with unique ids and dev ports', () => {
    expect(APPS.map((a) => a.id)).toEqual(expect.arrayContaining(['comptes', 'patrons']));
    expect(new Set(APPS.map((a) => a.id)).size).toBe(APPS.length);
    expect(new Set([5170, ...APPS.map((a) => a.port)]).size).toBe(APPS.length + 1);
    for (const app of APPS) {
      expect(readFileSync(new URL(`${app.id}/web/vite.config.ts`, root), 'utf8')).toContain('pkg.toolbox.port');
      expect(existsSync(new URL(`${app.id}/web/public/favicon.svg`, root))).toBe(true);
    }
  });

  it('agrees with the Node scripts', () => {
    const fromScripts = discoverApps().map(({ dir: _dir, ...app }: { dir: string }) => app);
    expect(fromScripts).toEqual(APPS);
  });

  it('builds dev and bundled URLs', () => {
    const app = APPS[0]!;
    expect(appUrl(app, true)).toBe(`http://localhost:${app.port}/`);
    expect(appUrl(app, false)).toBe(`/${app.id}/index.html`);
  });
});
