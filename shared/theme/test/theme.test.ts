// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { bootScript } from '../src/boot';
import { STORAGE_KEY, THEMES, nextMode, readPrefs, setLegacyModeKey, setPrefs } from '../src/index';

const root = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  root.className = '';
  delete root.dataset.theme;
});

describe('prefs', () => {
  it('defaults to system mode and the first palette', () => {
    expect(readPrefs()).toEqual({ mode: 'system', theme: THEMES[0]!.id });
  });

  it('persists and applies mode + palette', () => {
    setPrefs({ mode: 'dark', theme: 'ember' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ mode: 'dark', theme: 'ember' });
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.dataset.theme).toBe('ember');
    setPrefs({ mode: 'light' });
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.dataset.theme).toBe('ember');
  });

  it('ignores unknown values', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: 'sepia', theme: 'nope' }));
    expect(readPrefs()).toEqual({ mode: 'system', theme: THEMES[0]!.id });
  });

  it('reads a legacy per-app mode key', () => {
    localStorage.setItem('old-theme', 'dark');
    setLegacyModeKey('old-theme');
    expect(readPrefs().mode).toBe('dark');
  });

  it('cycles modes', () => {
    expect(nextMode('system')).toBe('light');
    expect(nextMode('light')).toBe('dark');
    expect(nextMode('dark')).toBe('system');
  });
});

describe('boot script', () => {
  it('applies saved prefs before the app runs', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: 'dark', theme: 'ocean' }));
    new Function(bootScript())();
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.dataset.theme).toBe('ocean');
  });

  it('falls back to the legacy key', () => {
    localStorage.setItem('comptes-theme', 'dark');
    new Function(bootScript({ legacyModeKey: 'comptes-theme' }))();
    expect(root.classList.contains('dark')).toBe(true);
  });
});

describe('themes.css', () => {
  it('defines a light and a dark block for every non-default palette', () => {
    const css = readFileSync(join(import.meta.dirname, '../src/themes.css'), 'utf8');
    for (const t of THEMES.slice(1)) {
      expect(css).toContain(`:root[data-theme='${t.id}']`);
      expect(css).toContain(`:root.dark[data-theme='${t.id}']`);
    }
  });
});
