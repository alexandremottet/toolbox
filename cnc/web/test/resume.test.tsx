import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const op = `(T14 D=4 CR=0 - fraise deux tailles)
G90 G94
G17
G21
T14
S10000 M3
G54
G0 X10 Y0
Z5
G1 Z-1 F300
X20
G0 Z5
M5
M30
`;

describe('resume a program from a point of its timeline', () => {
  it('scrubs the 3D timeline, shows the preamble and the tool, then starts from there', async () => {
    const h = fakeLink();
    const user = userEvent.setup();
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    await user.click(screen.getByRole('button', { name: 'Fichiers .nc' }));
    await user.upload(screen.getByLabelText('Choisir des fichiers G-code'), [new File([op], 'op.nc', { type: 'text/plain' })]);
    await user.click(within(await screen.findByTestId('nc-row')).getByRole('button', { name: 'Préparer le lancement' }));
    const job = await screen.findByRole('region', { name: 'Travail' });
    await within(job).findByText(/13 lignes de G-code/);

    await user.click(within(job).getByRole('button', { name: 'Reprendre à partir d’ici…' }));
    const slider = await within(job).findByRole('slider', { name: 'Point de reprise' });
    fireEvent.change(slider, { target: { value: '2' } });
    expect(within(job).getByTestId('resume-line')).toHaveTextContent('Ligne 10/13 · fraise X10 Y0 Z-1 mm (G54)');
    expect(within(job).getByText(/Outil à monter : T14 Ø4/)).toBeInTheDocument();
    expect(within(job).getByTestId('resume-preamble').textContent!.split('\n')).toEqual([
      'G21 G90',
      'G53 G0 Z-1',
      'G21 G17 G54 G90 G94',
      'G0 X10 Y0',
      'S10000 M3',
      'G4 P4',
      'G0 Z1',
      'G1 Z-1 F100',
      'F300',
    ]);

    act(() => void fireEvent.keyDown(slider, { key: 'ArrowRight' }));
    act(() => void fireEvent.keyDown(slider, { key: 'ArrowLeft' }));
    expect(within(job).getByTestId('resume-line')).toHaveTextContent('Ligne 10/13');

    await user.click(within(job).getByRole('button', { name: 'Reprendre ici' }));
    expect(within(job).getByText('Reprendre à la ligne 10 avec T14 montée ?')).toBeInTheDocument();
    await user.click(within(job).getByRole('button', { name: 'Oui' }));
    await waitFor(() => expect(h.sent.some((m) => m.t === 'job.start')).toBe(true));
    const start = h.sent.find((m) => m.t === 'job.start')!;
    expect(start).toMatchObject({ t: 'job.start', name: 'op.nc', startLine: 9, preamble: 9 });
    expect((start as { gcode: string }).gcode.split('\n').slice(9)).toEqual(['X20', 'G0 Z5', 'M5', 'M30']);

    act(() => h.emit({ t: 'job', job: { state: 'running', name: 'op.nc', acked: 10, total: 13, startLine: 9, preamble: 9 } }));
    expect(await within(job).findByText(/reprise ligne 10/)).toBeInTheDocument();
    expect(within(job).getByRole('button', { name: 'Reprendre à partir d’ici…' })).toBeDisabled();
  });
});
