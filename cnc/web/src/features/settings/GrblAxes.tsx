import { useMemo } from 'react';
import { AXIS_BIT, invertAxisCommands, parseGrblSettings, type Axis } from '@toolbox/cnc-core';
import { useMachine } from '../../shared/machine';

const AXES: Axis[] = ['x', 'y', 'z'];

/** Axis direction stored in GRBL's EEPROM ($3 / $23), read from the `$$` dump in the console. */
export function GrblAxes() {
  const m = useMachine();
  const grbl = useMemo(() => parseGrblSettings(m.lines.filter((l) => l.dir === 'rx').map((l) => l.text)), [m.lines]);
  const dir = grbl[3];
  const homing = grbl[23];
  const can = m.up && m.connected && m.job.state === 'idle';
  const known = dir !== undefined && homing !== undefined;
  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Sens des axes">
      <h2 className="panel-header -mx-3">Sens des axes (GRBL)</h2>
      <button className="tbtn self-start" disabled={!can} onClick={() => m.sendLines(['$$'])}>
        Lire depuis la machine
      </button>
      {!m.connected && <p className="text-xs text-c-muted">Connectez la machine pour lire ou changer ces réglages.</p>}
      {m.connected && !known && <p className="text-xs text-c-muted">Réglages pas encore lus.</p>}
      {known &&
        AXES.map((a) => (
          <label key={a} className="flex items-center justify-between gap-3 text-sm">
            <span>
              Inverser {a.toUpperCase()}
              <span className="ml-2 text-xs text-c-muted">home côté {homing & AXIS_BIT[a] ? '−' : '+'}</span>
            </span>
            <input
              type="checkbox"
              aria-label={`Inverser ${a.toUpperCase()}`}
              checked={(dir & AXIS_BIT[a]) !== 0}
              disabled={!can}
              onChange={() => m.sendLines(invertAxisCommands(a, dir, homing))}
            />
          </label>
        ))}
      <p className="text-xs text-c-muted">
        Inverse le sens moteur ($3) et le sens du home ($23) ensemble : le home cherche toujours le même capteur. Enregistré dans la machine. Testez avec un petit pas, main sur l’arrêt d’urgence.
      </p>
    </section>
  );
}
