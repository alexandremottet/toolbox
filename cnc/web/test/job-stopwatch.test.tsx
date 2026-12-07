import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

async function openMachine(f: ReturnType<typeof fakeLink>) {
  const user = userEvent.setup();
  render(<App link={f.link} />);
  await user.click(await screen.findByRole('button', { name: 'Machine' }));
  await screen.findByText('Idle');
}

describe('job stopwatch', () => {
  it('shows how long a finished program took, from the hub times', async () => {
    const f = fakeLink();
    await openMachine(f);
    act(() =>
      f.emit({ t: 'job', job: { state: 'done', name: 'a', acked: 10, total: 10, startedAt: 1_000_000, endedAt: 1_000_000 + 247_000 } }),
    );
    expect(await screen.findByText(/a · 10\/10 .* · done · 4:07/)).toBeInTheDocument();
  });

  it('keeps the time of a stopped program', async () => {
    const f = fakeLink();
    await openMachine(f);
    act(() =>
      f.emit({ t: 'job', job: { state: 'stopped', name: 'a', acked: 3, total: 10, startedAt: 5_000, endedAt: 5_000 + 3_725_000 } }),
    );
    expect(await screen.findByText(/stopped · 1:02:05/)).toBeInTheDocument();
  });

  it('shows the time left when the hub has a previous run of the program', async () => {
    const f = fakeLink();
    f.link.jobProgram = async () => ({ lines: [], profile: { total: 4, marks: [10_000, 20_000, 30_000, 40_000] } });
    await openMachine(f);
    act(() => f.emit({ t: 'job', job: { state: 'running', name: 'a', acked: 1, total: 4, startedAt: Date.now() } }));
    expect(await screen.findByText(/running · \d:\d\d · reste 0:30$/)).toBeInTheDocument();
  });

  it('shows no time when the hub sent none', async () => {
    const f = fakeLink();
    await openMachine(f);
    act(() => f.emit({ t: 'job', job: { state: 'done', name: 'a', acked: 10, total: 10 } }));
    expect(await screen.findByText(/a · 10\/10 .* · done$/)).toBeInTheDocument();
  });
});
