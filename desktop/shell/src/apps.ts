export interface AppEntry {
  id: string;
  name: string;
  description: string;
  package: string;
  port: number;
}

interface WebPackage {
  name: string;
  toolbox?: { name: string; description: string; port: number };
}

const PACKAGES = import.meta.glob<WebPackage>('../../../*/web/package.json', { eager: true, import: 'default' });
const ICONS = import.meta.glob<string>('../../../*/web/public/favicon.svg', { eager: true, query: '?url', import: 'default' });

/** Every `<product>/web` package with a "toolbox" field in its package.json, discovered at build time. */
export const APPS: AppEntry[] = Object.entries(PACKAGES)
  .flatMap(([path, pkg]) => (pkg.toolbox ? [{ id: path.split('/').at(-3)!, package: pkg.name, ...pkg.toolbox }] : []))
  .sort((a, b) => a.id.localeCompare(b.id));

/** Dev: each app runs its own Vite server. Bundled desktop: each app is built under /<id>/. */
export function appUrl(app: AppEntry, dev = import.meta.env.DEV): string {
  return dev ? `http://localhost:${app.port}/` : `${import.meta.env.BASE_URL}${app.id}/index.html`;
}

export function appIcon(app: AppEntry): string | undefined {
  return ICONS[`../../../${app.id}/web/public/favicon.svg`];
}
