import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// jsdom gap, not behaviour under test.
window.matchMedia ??= (query: string) =>
  ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, onchange: null }) as unknown as MediaQueryList;

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});
configure({ asyncUtilTimeout: 10000 });
afterEach(cleanup);

// React Flow needs these in jsdom.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
globalThis.DOMMatrixReadOnly ??= class {
  m22 = 1;
  constructor(_init?: string) {}
} as unknown as typeof DOMMatrixReadOnly;
