import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultData, newProject } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { ConflictError, createRemoteLink } from '../src/shared/link';

class FakeWs {
  readyState = 0;
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (e: { data: string }) => void;
  send() {}
  close() {}
}

describe('remote adapter', () => {
  beforeEach(() => vi.stubGlobal('WebSocket', FakeWs));
  afterEach(() => vi.unstubAllGlobals());

  it('sends the bearer token and maps 409 to ConflictError', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    const link = createRemoteLink('tok');
    await expect(link.saveData(3, defaultData())).rejects.toBeInstanceOf(ConflictError);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/data');
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body as string).rev).toBe(3);
  });

  it('reloads server data and toasts on conflict', async () => {
    const server = { ...defaultData(), projects: [newProject('Venu du serveur')] };
    let gets = 0;
    const fetchMock = vi.fn(async (_u: string, init?: RequestInit) => {
      if (init?.method === 'PUT') return new Response('{}', { status: 409 });
      gets++;
      return Response.json(gets === 1 ? { rev: 1, data: null } : { rev: 2, data: server });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    render(<App link={createRemoteLink('tok')} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Local');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await waitFor(() => expect(screen.getByText('Modifié ailleurs, rechargé')).toBeInTheDocument(), { timeout: 3000 });
    expect(await screen.findByText('Venu du serveur')).toBeInTheDocument();
    expect(screen.queryByText('Local')).not.toBeInTheDocument();
  });
});
