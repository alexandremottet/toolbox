import { useState } from 'react';
import { useData } from '../../shared/data';
import { useLink } from '../../shared/link';
import { useMachine } from '../../shared/machine';

export function Connection() {
  const m = useMachine();
  const link = useLink();
  const { data } = useData();
  const [port, setPort] = useState('');
  const chosen = port || m.ports[0]?.name || '';
  const [permError, setPermError] = useState('');
  const authorize = () => {
    setPermError('');
    link.requestPort?.().catch((e: Error) => {
      if (e?.name !== 'NotFoundError') setPermError(e?.message ?? 'Autorisation impossible');
    });
  };
  return (
    <section className="panel flex flex-wrap items-center gap-2 p-2" aria-label="Connexion">
      {!m.up && (
        <p role="alert" className="w-full border border-c-alarm bg-c-alarm/10 px-2 py-1 text-sm text-c-alarm">
          Connexion perdue — reconnexion en cours…
        </p>
      )}
      {m.connected ? (
        <>
          <span className="text-sm">Connecté à {m.port}</span>
          <button className="tbtn ml-auto" disabled={!m.up} onClick={() => m.send({ t: 'disconnect' })}>
            Déconnecter
          </button>
        </>
      ) : (
        <>
          <select className="tfield min-w-0 flex-1" aria-label="Port série" value={chosen} onChange={(e) => setPort(e.target.value)}>
            {m.ports.length === 0 && <option value="">Aucun port</option>}
            {m.ports.map((p) => (
              <option key={p.name} value={p.name}>
                {p.label || p.name}
              </option>
            ))}
          </select>
          <button className="tbtn" disabled={!m.up} onClick={() => m.send({ t: 'ports' })}>
            Actualiser
          </button>
          {link.requestPort && (
            <button className="tbtn" onClick={authorize}>
              Autoriser un port USB…
            </button>
          )}
          <button
            className="tbtn-accent"
            disabled={!m.up || !chosen}
            onClick={() => m.send({ t: 'connect', port: chosen, baud: data.settings.baud })}
          >
            Connecter
          </button>
          {(m.error || permError) && <p className="w-full text-sm text-c-alarm">{m.error || permError}</p>}
        </>
      )}
      {link.kind === 'webserial' && (
        <p className="w-full text-xs text-c-muted">
          Liaison USB directe depuis le navigateur : le programme s’exécute dans cet onglet. Gardez-le ouvert et au premier plan pendant
          l’usinage.
        </p>
      )}
    </section>
  );
}
