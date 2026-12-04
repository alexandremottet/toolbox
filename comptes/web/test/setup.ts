import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { renderCounts } from '../src/shared/lib/renderCount';

// jsdom lacks these browser APIs; they are environment gaps, not behaviour under test.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia ??= (query: string) =>
  ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, onchange: null }) as unknown as MediaQueryList;

beforeEach(() => {
  localStorage.setItem('comptes-lang', 'en');
  history.replaceState(null, '', '/');
  renderCounts.clear();
});
configure({ asyncUtilTimeout: 10000 });
afterEach(cleanup);
