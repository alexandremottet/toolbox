import { isDesktop, linkFromLauncher } from '@toolbox/platform';
import { ThemeSwitcher } from '@toolbox/theme/react';
import { APPS, appIcon, appUrl } from './apps';

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Toolbox</h1>
          <p className="text-sm text-muted">{isDesktop() ? 'Bouton retour ou menu Apps (⇧⌘H) pour revenir ici.' : 'Choisir une app.'}</p>
        </div>
        <ThemeSwitcher />
      </header>
      <ul className="grid gap-4 sm:grid-cols-2">
        {APPS.map((app) => (
          <li key={app.id}>
            <a
              href={linkFromLauncher(appUrl(app))}
              className="glass flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:ring-2 hover:ring-accent/40"
            >
              <img src={appIcon(app)} alt="" className="h-12 w-12 shrink-0" />
              <span>
                <span className="block text-base font-semibold">{app.name}</span>
                <span className="block text-sm text-muted">{app.description}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
