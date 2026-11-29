import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

describe('program pause (M0)', () => {
  it('can resume when GRBL holds on M0 while the job still runs', async () => {
    const user = userEvent.setup();
    const f = fakeLink();
    render(<App link={f.link} />);
    await screen.findByTestId('app-root');
    await user.click(screen.getByRole('button', { name: 'Machine' }));
    act(() => f.emit({ t: 'job', job: { state: 'running', name: 'a', acked: 5, total: 20 } }));
    act(() => f.emit({ t: 'status', raw: '<Hold:0|MPos:0.000,0.000,5.000|FS:0,0>' }));

    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Reprendre' }));
    expect(f.sent).toContainEqual({ t: 'realtime', cmd: 'resume' });

    f.sent.length = 0;
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard(' ');
    expect(f.sent).toContainEqual({ t: 'realtime', cmd: 'resume' });
    expect(f.sent).not.toContainEqual({ t: 'realtime', cmd: 'hold' });
  });
});
