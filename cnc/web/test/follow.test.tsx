import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import type { Discovery, Link } from '../src/shared/link';
import { fakeLink } from './helpers';

function desktop(found: Discovery = { machines: [] }) {
  const f = fakeLink();
  const discover = vi.fn(async () => found);
  const openMonitor = vi.fn(async () => {});
  const link: Link = {
    ...f.link,
    openMonitor,
    discover,
    server: {
      start: async () => ({ port: 8765, token: 't', urls: [], monitorCode: 'WXYZ6789', monitorUrls: ['http://192.168.1.9:8765/?monitor=WXYZ6789'] }),
      stop: async () => {},
      info: async () => null,
      settings: async () => ({ monitorCode: 'WXYZ6789', autostart: false }),
      setAutostart: vi.fn(async () => {}),
    },
  };
  return { link, openMonitor, discover };
}

async function openRemote(link: Link) {
  const user = userEvent.setup();
  render(<App link={link} />);
  await user.click(await screen.findByRole('button', { name: 'Accès distant' }));
  return { user, follow: await screen.findByRole('region', { name: 'Suivre une machine' }) };
}

describe('follow a machine', () => {
  it('opens the monitor of a machine from its address and code, and remembers it', async () => {
    const d = desktop();
    const { user, follow } = await openRemote(d.link);
    await user.type(within(follow).getByLabelText('Nom'), 'Atelier');
    await user.type(within(follow).getByLabelText('Adresse IP'), '192.168.1.20');
    await user.type(within(follow).getByLabelText('Code'), 'abcd2345');
    await user.click(within(follow).getByRole('button', { name: 'Enregistrer et suivre' }));
    expect(d.openMonitor).toHaveBeenCalledWith({ name: 'Atelier', host: '192.168.1.20', code: 'ABCD2345' });

    await user.click(within(follow).getByRole('button', { name: 'Suivre Atelier' }));
    expect(d.openMonitor).toHaveBeenCalledTimes(2);
    expect(JSON.parse(localStorage.getItem('cnc-machines')!)).toEqual([{ name: 'Atelier', host: '192.168.1.20', code: 'ABCD2345' }]);
  });

  it('refuses an address or a code that cannot be one', async () => {
    const d = desktop();
    const { user, follow } = await openRemote(d.link);
    await user.type(within(follow).getByLabelText('Adresse IP'), 'evil.example/x');
    await user.type(within(follow).getByLabelText('Code'), 'ABCD2345');
    await user.click(within(follow).getByRole('button', { name: 'Enregistrer et suivre' }));
    expect(within(follow).getByText(/^Adresse invalide/)).toBeInTheDocument();
    await user.clear(within(follow).getByLabelText('Adresse IP'));
    await user.type(within(follow).getByLabelText('Adresse IP'), '192.168.1.20');
    await user.clear(within(follow).getByLabelText('Code'));
    await user.type(within(follow).getByLabelText('Code'), 'ABC');
    await user.click(within(follow).getByRole('button', { name: 'Enregistrer et suivre' }));
    expect(within(follow).getByText(/^Code invalide/)).toBeInTheDocument();
    expect(d.openMonitor).not.toHaveBeenCalled();
  });

  it('finds the machines of the network and fills the address of the one chosen', async () => {
    const d = desktop({ machines: [{ name: 'PC-Atelier', host: '192.168.1.20' }] });
    const { user, follow } = await openRemote(d.link);
    await user.click(within(follow).getByRole('button', { name: 'Rechercher sur le réseau' }));
    await user.click(await within(follow).findByRole('button', { name: 'Choisir PC-Atelier' }));
    expect(within(follow).getByLabelText('Adresse IP')).toHaveValue('192.168.1.20');
    expect(within(follow).getByLabelText('Nom')).toHaveValue('PC-Atelier');
    expect(d.openMonitor).not.toHaveBeenCalled();
  });

  it('says the search is off while a VPN is up', async () => {
    const d = desktop({ vpn: 'utun4', machines: [] });
    const { user, follow } = await openRemote(d.link);
    await user.click(within(follow).getByRole('button', { name: 'Rechercher sur le réseau' }));
    expect(await within(follow).findByText(/^VPN actif \(utun4\) : la recherche sur le réseau est désactivée/)).toBeInTheDocument();
  });

  it('does not search the network until asked', async () => {
    const d = desktop();
    await openRemote(d.link);
    expect(d.discover).not.toHaveBeenCalled();
  });

  it('forgets a machine', async () => {
    localStorage.setItem('cnc-machines', JSON.stringify([{ name: 'Atelier', host: '192.168.1.20', code: 'ABCD2345' }]));
    const d = desktop();
    const { user, follow } = await openRemote(d.link);
    await user.click(within(follow).getByRole('button', { name: 'Oublier Atelier' }));
    expect(within(follow).queryByText('Atelier')).not.toBeInTheDocument();
    expect(localStorage.getItem('cnc-machines')).toBe('[]');
  });

  it('shows the monitor code of this computer and keeps the server on between launches', async () => {
    const d = desktop();
    const { user } = await openRemote(d.link);
    expect(await screen.findByTestId('monitor-code')).toHaveTextContent('WXYZ6789');
    await user.click(await screen.findByRole('checkbox', { name: 'Démarrer le serveur au lancement de l’application' }));
    expect(d.link.server!.setAutostart).toHaveBeenCalledWith(true);
  });
});
