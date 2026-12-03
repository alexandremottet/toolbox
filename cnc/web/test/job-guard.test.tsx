import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const running = { t: 'job', job: { state: 'running', name: 'a', acked: 1, total: 10 } } as const;

function setVisibility(v: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  setVisibility('visible');
  delete (navigator as { wakeLock?: unknown }).wakeLock;
});

describe('job guard', () => {
  it('protects a job streamed by the tab (Web Serial)', async () => {
    const request = vi.fn(async () => ({ release: vi.fn(async () => {}) }));
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    const f = fakeLink();
    render(<App link={{ ...f.link, kind: 'webserial' }} />);
    await screen.findByTestId('app-root');
    await screen.findByText('Idle');
    // The hub snapshot (idle job) must land first, or it overwrites the job emitted below.
    await screen.findByText('Idle');
    expect(screen.queryByText(/Job transmis par cet onglet/)).not.toBeInTheDocument();

    act(() => f.emit(running));
    expect(await screen.findByText(/Job transmis par cet onglet/)).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('screen');

    const ev = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);

    act(() => setVisibility('hidden'));
    expect(document.title).toContain('JOB EN COURS');
    act(() => setVisibility('visible'));
    expect(document.title).not.toContain('JOB EN COURS');
    expect(screen.getByText(/arrière-plan pendant le job/)).toBeInTheDocument();

    act(() => f.emit({ t: 'job', job: { state: 'done', name: 'a', acked: 10, total: 10 } }));
    const after = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it('desktop: explains a refused quit and can stop the job', async () => {
    const user = userEvent.setup();
    const f = fakeLink();
    let blocked = () => {};
    render(<App link={{ ...f.link, onCloseBlocked: (cb) => ((blocked = cb), () => {}) }} />);
    await screen.findByTestId('app-root');
    act(() => f.emit(running));
    expect(screen.queryByText(/Job transmis par cet onglet/)).not.toBeInTheDocument();
    act(() => blocked());
    await user.click(await screen.findByRole('button', { name: 'Arrêter le job' }));
    expect(f.sent).toContainEqual({ t: 'job.stop' });
  });
});
