import type { Discovery } from '../../shared/link';

/** Result of a network search: the machines to pick from, or why nothing was searched. */
export function Found({ found, onPick }: { found: Discovery; onPick: (m: { name: string; host: string }) => void }) {
  if (found.vpn) {
    return (
      <p className="text-sm text-c-warn" role="status">
        VPN actif ({found.vpn}) : la recherche sur le réseau est désactivée. Saisissez l’adresse IP de la machine.
      </p>
    );
  }
  if (found.machines.length === 0) {
    return (
      <p className="text-sm text-c-muted" role="status">
        Aucune machine trouvée. Vérifiez que le serveur est démarré sur l’ordinateur de la machine, ou saisissez son adresse IP.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1" aria-label="Machines trouvées">
      {found.machines.map((m) => (
        <li key={m.host} className="row flex flex-wrap items-center gap-2 p-2">
          <span className="font-semibold">{m.name}</span>
          <span className="font-mono text-xs text-c-muted">{m.host}</span>
          <button className="tbtn ml-auto" onClick={() => onPick(m)} aria-label={`Choisir ${m.name}`}>
            Choisir
          </button>
        </li>
      ))}
    </ul>
  );
}
