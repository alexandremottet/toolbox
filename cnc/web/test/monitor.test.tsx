import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HubSnapshot, JobSection, RunProfile } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { createLink, type Link } from '../src/shared/link';
import { fakeLink } from './helpers';

function monitor(snap?: Partial<HubSnapshot>, lines: string[] = [], profile?: RunProfile, sections?: JobSection[]) {
  const f = fakeLink(snap);
  const loadData = vi.fn(f.link.loadData);
  const link: Link = { ...f.link, kind: 'remote', role: 'monitor', loadData, jobProgram: async () => ({ lines, profile, sections }) };
  return { ...f, link, loadData };
}

describe('monitor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the running program, its progress and its time on the hub clock, and none of the app', async () => {
    // The hub clock is centuries ahead of this computer's: only the hub's own `now` gives the right time.
    const hubNow = 10_000_000_000_000;
    const m = monitor({ job: { state: 'running', name: 'poche.nc', acked: 25, total: 100, startedAt: hubNow - 3_723_000 }, now: hubNow });
    render(<App link={m.link} />);
    const prog = await screen.findByRole('region', { name: 'Programme' });
    expect(await within(prog).findByText('poche.nc')).toBeInTheDocument();
    expect(within(prog).getByTestId('job-state')).toHaveTextContent('En cours');
    expect(within(prog).getByText('25 %')).toBeInTheDocument();
    expect(within(prog).getByText('25/100')).toBeInTheDocument();
    expect(within(prog).getByText(/^1:02:0\d$/)).toBeInTheDocument();
    expect(screen.getByTestId('state')).toHaveTextContent('Idle');
    expect(screen.queryByRole('button', { name: 'Projets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Machine' })).not.toBeInTheDocument();
    expect(m.loadData).not.toHaveBeenCalled();
  });

  it('follows the job as the hub reports it', async () => {
    const m = monitor();
    render(<App link={m.link} />);
    expect(await screen.findByTestId('job-state')).toHaveTextContent('Aucun programme');
    act(() => m.emit({ t: 'job', job: { state: 'paused', name: 'a.nc', acked: 5, total: 10 } }));
    expect(screen.getByTestId('job-state')).toHaveTextContent('En pause');
    expect(screen.getByText('50 %')).toBeInTheDocument();
    act(() => m.emit({ t: 'status', raw: '<Hold:0|MPos:1.000,2.000,3.000|WCO:0.000,0.000,0.000|FS:0,0>' }));
    expect(screen.getByTestId('state')).toHaveTextContent('Hold');
  });

  it('stops the machine after a confirmation, and sends nothing else', async () => {
    const m = monitor({ job: { state: 'running', name: 'a.nc', acked: 1, total: 10 } });
    const user = userEvent.setup();
    render(<App link={m.link} />);
    await user.click(await screen.findByRole('button', { name: 'Arrêt d’urgence' }));
    expect(m.sent).toEqual([]);
    await user.click(within(screen.getByRole('alertdialog', { name: 'Arrêter la machine ?' })).getByRole('button', { name: 'Oui' }));
    expect(m.sent).toEqual([{ t: 'job.stop' }]);
  });

  it('cannot stop while the machine is unreachable', async () => {
    const m = monitor({ connected: false, lastStatus: undefined });
    render(<App link={m.link} />);
    expect(await screen.findByRole('button', { name: 'Arrêt d’urgence' })).toBeDisabled();
    expect(screen.getByText('Machine déconnectée')).toBeInTheDocument();
  });

  it('draws the program fetched from the hub', async () => {
    const m = monitor({ job: { state: 'running', name: 'a.nc', acked: 2, total: 4 } }, ['G21 G90', 'G0 X10 Y0', 'G1 X20 F300', 'G1 Y10']);
    render(<App link={m.link} />);
    expect(await screen.findByRole('region', { name: 'Vue 3D' })).toBeInTheDocument();
  });

  it('gives the time left from the last run of the same program', async () => {
    const profile = { total: 4, marks: [10_000, 20_000, 30_000, 40_000] };
    const m = monitor({ job: { state: 'running', name: 'a.nc', acked: 1, total: 4 } }, ['G0 X0 Y0 Z0', 'G1 X100 F600', 'G1 X200', 'G1 X300'], profile);
    render(<App link={m.link} />);
    expect(await screen.findByText('0:30')).toBeInTheDocument();
    expect(screen.getByText(/^d’après la dernière exécution · fin vers \d\d:\d\d$/)).toBeInTheDocument();
    act(() => m.emit({ t: 'job', job: { state: 'running', name: 'a.nc', acked: 3, total: 4 } }));
    expect(screen.getByText('0:10')).toBeInTheDocument();
  });

  it('marks the time left as an estimate for a program never run before', async () => {
    const m = monitor({ job: { state: 'running', name: 'a.nc', acked: 2, total: 4 } }, ['G0 X0 Y0 Z0', 'G1 X100 F600', 'G1 X200', 'G1 X300']);
    render(<App link={m.link} />);
    expect(await screen.findByText('≈ 0:20')).toBeInTheDocument();
    expect(screen.getByText(/^estimation · fin vers/)).toBeInTheDocument();
  });

  it('opens as a monitor from a ?monitor= address and identifies itself with the code', async () => {
    history.replaceState(null, '', '/?monitor=ABCD2345');
    const urls: string[] = [];
    class FakeWs {
      readyState = 0;
      constructor(url: string) {
        urls.push(url);
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', FakeWs);
    const fetchMock = vi.fn(async () => Response.json({ lines: ['G0 X1'] }));
    vi.stubGlobal('fetch', fetchMock);
    const link = createLink();
    expect(link.role).toBe('monitor');
    expect(location.search).toBe('');
    link.subscribe(() => {})();
    expect(urls[0]).toMatch(/\/api\/ws\?token=ABCD2345$/);
    expect(await link.jobProgram!()).toEqual({ lines: ['G0 X1'] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/job');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer ABCD2345');
    await waitFor(() => expect(createLink().role).toBe('monitor'));
  });

  it('is the monitor in the window the desktop app opens to follow another machine', () => {
    history.replaceState(null, '', '/?monitor=ABCD2345');
    vi.stubGlobal('__TAURI_INTERNALS__', { invoke: async () => undefined });
    vi.stubGlobal('WebSocket', class {});
    expect(createLink().role).toBe('monitor');
  });

  it('shows the file a grouped program is cutting, one file at a time', async () => {
    const lines = ['G21', 'G0 X0 Y0 Z5', 'G1 X10 F300', 'M0', 'G0 X0 Y0 Z5', 'G1 Y10 F300', 'M30'];
    const sections = [
      { name: 'a.nc', start: 1, count: 2 },
      { name: 'b.nc', start: 4, count: 2 },
    ];
    const m = monitor({ job: { state: 'running', name: 'Porte', acked: 5, total: 7 } }, lines, undefined, sections);
    render(<App link={m.link} />);
    const view = await screen.findByRole('group', { name: 'Fichiers du programme' });
    expect(within(view).getByTestId('section-shown')).toHaveTextContent('Fichier 2/2 · b.nc');
    expect(within(view).getByRole('button', { name: '1. a.nc · fait' })).toBeInTheDocument();
  });
});
