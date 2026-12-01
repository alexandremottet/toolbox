import type { SimFault } from '@toolbox/cnc-core';
import { useState } from 'react';
import { leaveSim } from '../../shared/link/sim';
import type { SimControl } from '../../shared/link/types';

const FAULTS: { kind: SimFault; label: string }[] = [
  { kind: 'limit', label: 'Fin de course X' },
  { kind: 'softLimit', label: 'Limite logicielle' },
  { kind: 'errorNext', label: 'error:20 prochaine ligne' },
  { kind: 'probeMiss', label: 'Palpage sans contact' },
  { kind: 'powerCycle', label: 'Coupure / reboot' },
];
const SPEEDS = [1, 5, 20, 100];

/** Dev only: marks the simulated machine and injects faults. */
export function SimPanel({ control }: { control: SimControl }) {
  const [open, setOpen] = useState(false);
  const [speed, setSpeed] = useState(control.sim.speed);
  return (
    <div className="fixed bottom-10 left-2 z-50 flex max-w-xs flex-col gap-1 border-2 border-amber-500 bg-amber-50 p-2 text-xs text-amber-900 shadow-lg dark:bg-amber-950 dark:text-amber-100">
      <button className="text-left font-bold tracking-wide" onClick={() => setOpen(!open)} aria-expanded={open}>
        SIMULATION — machine fictive {open ? '▾' : '▸'}
      </button>
      {open && (
        <>
          <label className="flex items-center gap-2">
            Vitesse
            <select
              className="tfield !h-7"
              value={speed}
              onChange={(e) => {
                const v = Number(e.target.value);
                control.sim.speed = v;
                setSpeed(v);
              }}
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  ×{s}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-1">
            {FAULTS.map((f) => (
              <button key={f.kind} className="tbtn !h-7" onClick={() => control.sim.fault(f.kind)}>
                {f.label}
              </button>
            ))}
            <button className="tbtn !h-7" onClick={() => control.unplug()}>
              Débrancher USB
            </button>
          </div>
          <button className="tbtn !h-7 self-start" onClick={leaveSim}>
            Quitter la simulation
          </button>
        </>
      )}
    </div>
  );
}
