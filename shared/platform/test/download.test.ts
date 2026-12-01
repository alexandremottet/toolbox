// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadText } from '../src';

const g = globalThis as { __TAURI_INTERNALS__?: unknown };

describe('downloadText', () => {
  afterEach(() => {
    delete g.__TAURI_INTERNALS__;
    vi.restoreAllMocks();
  });

  it('asks the desktop shell to save the file instead of using a download link', () => {
    const invoke = vi.fn().mockResolvedValue(true);
    g.__TAURI_INTERNALS__ = { invoke };
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click');
    downloadText('cnc-data.json', '{}', 'application/json');
    expect(invoke).toHaveBeenCalledWith('save_text_file', { filename: 'cnc-data.json', text: '{}' });
    expect(click).not.toHaveBeenCalled();
  });

  it('uses a download link on the web', () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadText('a.txt', 'hi');
    expect(click).toHaveBeenCalledOnce();
  });
});
