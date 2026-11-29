import { newTemplate, defaultSettings } from '@toolbox/cnc-core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TemplateEditor } from '../src';

describe('TemplateEditor', () => {
  it('calls onChange (debounced) after an edit and not on mount', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TemplateEditor template={newTemplate('T')} settings={defaultSettings()} onChange={onChange} onBack={() => {}} />);
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0]![0].nodes.some((n: { type: string }) => n.type === 'pause')).toBe(true);
  });

  it('flushes a pending edit when the editor closes before the debounce', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { unmount } = render(<TemplateEditor template={newTemplate('T')} settings={defaultSettings()} onChange={onChange} onBack={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    unmount();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0].nodes.some((n: { type: string }) => n.type === 'pause')).toBe(true);
  });
});
