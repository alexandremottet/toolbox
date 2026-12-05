import { useEffect, useState } from 'react';
import { homingSpeedCommands, homingSpeedError } from '@toolbox/cnc-core';
import { useMachine } from '../../shared/machine';

const toNum = (s: string) => (s.trim() === '' ? Number.NaN : Number(s.trim().replace(',', '.')));

/** Homing speeds stored in GRBL's EEPROM ($25 seek, $24 feed), read from the `$$` dump. */
export function GrblHoming() {
  const m = useMachine();
  const seek = m.grbl[25];
  const feed = m.grbl[24];
  const can = m.up && m.connected && m.job.state === 'idle';
  const known = seek !== undefined && feed !== undefined;
  const [fast, setFast] = useState('');
  const [slow, setSlow] = useState('');
  useEffect(() => {
    if (seek !== undefined) setFast(String(seek));
    if (feed !== undefined) setSlow(String(feed));
  }, [seek, feed]);
  const error = known ? homingSpeedError(toNum(fast), toNum(slow)) : undefined;
  const dirty = known && (toNum(fast) !== seek || toNum(slow) !== feed);
  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Vitesses de prise d’origine">
      <h2 className="panel-header -mx-3">Vitesses de prise d’origine (GRBL)</h2>
      {!m.connected && <p className="text-xs text-c-muted">Connectez la machine pour lire ou changer ces réglages.</p>}
      {m.connected && !known && (
        <p className="text-xs text-c-muted">Réglages pas encore lus : « Lire depuis la machine », dans « Sens des axes ».</p>
      )}
      {known && (
        <>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              Recherche (rapide)<span className="ml-2 text-xs text-c-muted">$25, mm/min</span>
            </span>
            <input
              className="tfield w-24 text-right"
              inputMode="decimal"
              aria-label="Recherche (rapide)"
              value={fast}
              disabled={!can}
              onChange={(e) => setFast(e.target.value)}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              Approche (lente)<span className="ml-2 text-xs text-c-muted">$24, mm/min</span>
            </span>
            <input
              className="tfield w-24 text-right"
              inputMode="decimal"
              aria-label="Approche (lente)"
              value={slow}
              disabled={!can}
              onChange={(e) => setSlow(e.target.value)}
            />
          </label>
          {error && <p className="text-xs text-c-alarm">{error}</p>}
          <button
            className="tbtn self-start"
            disabled={!can || !!error || !dirty}
            onClick={() => m.sendLines(homingSpeedCommands(toNum(fast), toNum(slow)))}
          >
            Enregistrer dans la machine
          </button>
        </>
      )}
      <p className="text-xs text-c-muted">
        Recherche : première passe rapide vers le capteur. Approche : seconde passe lente, plus précise. Enregistré dans la machine ; la
        valeur affichée est celle relue après l’écriture.
      </p>
    </section>
  );
}
