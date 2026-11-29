import type { AppData } from '@toolbox/comptes-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { del, set } from 'idb-keyval';
import { App } from '../src/app/App';
import { I18nProvider } from '../src/shared/i18n';
import { renderCounts } from '../src/shared/lib/renderCount';
import { StoreProvider } from '../src/shared/state/store';

/** Full app on real providers and a real (in-memory) IndexedDB holding `data` ('keep': reload what is saved). */
export async function renderApp(data: AppData | null | 'keep', url = '/') {
  history.replaceState(null, '', url);
  if (data === null) await del('comptes-app-data');
  else if (data !== 'keep') await set('comptes-app-data', data);
  const user = userEvent.setup();
  const view = render(
    <I18nProvider>
      <StoreProvider>
        <App />
      </StoreProvider>
    </I18nProvider>,
  );
  if (data) await screen.findByRole('navigation', {}, { timeout: 5000 });
  return { user, ...view };
}

export const renders = (name: string) => renderCounts.get(name) ?? 0;

/** Render count of `name` caused by `action`. */
export async function rendersDuring(name: string, action: () => Promise<unknown> | unknown) {
  const before = renders(name);
  await action();
  return renders(name) - before;
}
