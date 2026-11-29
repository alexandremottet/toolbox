// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { launcherUrl, linkFromLauncher } from '../src';

describe('launcher link', () => {
  beforeEach(() => {
    sessionStorage.clear();
    history.replaceState(null, '', '/');
  });

  it('round-trips the launcher through the app URL and strips it', () => {
    const href = linkFromLauncher('/patrons/index.html?t=a', 'http://localhost:5170/');
    const url = new URL(href);
    history.replaceState(null, '', `${url.pathname}${url.search}`);
    expect(launcherUrl()).toBe('http://localhost:5170/');
    expect(location.search).toBe('?t=a');
    expect(launcherUrl()).toBe('http://localhost:5170/');
  });

  it('is undefined when opened on its own', () => {
    expect(launcherUrl()).toBeUndefined();
  });

  it('ignores foreign launchers', () => {
    history.replaceState(null, '', `/?launcher=${encodeURIComponent('https://evil.example/')}`);
    expect(launcherUrl()).toBeUndefined();
    history.replaceState(null, '', `/?launcher=${encodeURIComponent('javascript:alert(1)')}`);
    expect(launcherUrl()).toBeUndefined();
  });
});
