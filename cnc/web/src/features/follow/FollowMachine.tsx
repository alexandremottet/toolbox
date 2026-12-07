import { useState, type FormEvent } from 'react';
import { useLink, type Discovery } from '../../shared/link';
import { useToast } from '../../shared/ui/Toast';
import { Found } from './Found';
import { cleanCode, loadMachines, machineError, saveMachines, withMachine, type Machine } from './machines';

/** Follow the machine of another computer: its address and monitor code once, then one click. */
export function FollowMachine() {
  const link = useLink();
  const toast = useToast();
  const [machines, setMachines] = useState(loadMachines);
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Discovery | 'searching' | null>(null);
  const openMonitor = link.openMonitor;
  if (!openMonitor) return null;

  const store = (list: Machine[]) => {
    setMachines(list);
    saveMachines(list);
  };
  const open = (m: Machine) => void openMonitor(m).catch((e) => toast(`Erreur : ${String((e as Error)?.message ?? e)}`));
  const search = () => {
    if (!link.discover) return;
    setFound('searching');
    link.discover().then(setFound, (e) => {
      setFound(null);
      toast(`Erreur : ${String((e as Error)?.message ?? e)}`);
    });
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const m: Machine = { name: name.trim() || host.trim(), host: host.trim(), code: cleanCode(code) };
    const problem = machineError(m);
    setError(problem);
    if (problem) return;
    store(withMachine(machines, m));
    setName('');
    setHost('');
    setCode('');
    open(m);
  };

  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Suivre une machine">
      <h2 className="panel-header -mx-3">Suivre une machine</h2>
      <p className="text-sm text-c-muted">
        Voir le programme en cours sur la machine d’un autre ordinateur du même réseau : avancement, temps restant, position, et un bouton d’arrêt. Sur cet
        ordinateur-là : « Accès distant », démarrer le serveur, relever l’adresse et le code.
      </p>
      {machines.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Machines enregistrées">
          {machines.map((m) => (
            <li key={m.host} className="row flex flex-wrap items-center gap-2 p-2">
              <span className="font-semibold">{m.name}</span>
              <span className="font-mono text-xs text-c-muted">{m.host}</span>
              <span className="ml-auto flex gap-2">
                <button className="tbtn-accent" onClick={() => open(m)} aria-label={`Suivre ${m.name}`}>
                  Suivre
                </button>
                <button className="tbtn" onClick={() => store(machines.filter((x) => x.host !== m.host))} aria-label={`Oublier ${m.name}`}>
                  Oublier
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-end gap-2" onSubmit={add}>
        <label className="flex flex-col gap-1 text-xs text-c-muted">
          Nom
          <input className="tfield w-40" value={name} onChange={(e) => setName(e.target.value)} placeholder="Atelier" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-c-muted">
          Adresse IP
          <input className="tfield w-44 font-mono" value={host} onChange={(e) => setHost(e.target.value)} placeholder="192.168.1.20" inputMode="url" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-c-muted">
          Code
          <input className="tfield w-32 font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD2345" maxLength={12} />
        </label>
        <button className="tbtn-accent" type="submit">
          Enregistrer et suivre
        </button>
        {link.discover && (
          <button className="tbtn" type="button" disabled={found === 'searching'} onClick={search}>
            {found === 'searching' ? 'Recherche…' : 'Rechercher sur le réseau'}
          </button>
        )}
      </form>
      {found && found !== 'searching' && (
        <Found
          found={found}
          onPick={(m) => {
            setName(m.name);
            setHost(m.host);
          }}
        />
      )}
      {error && <p className="text-sm text-c-alarm">{error}</p>}
    </section>
  );
}
