import { useEffect, useState } from 'react';
import type { ServerInfo, ServerSettings } from '../../shared/link';

interface Props {
  info: ServerInfo | null;
  settings(): Promise<ServerSettings>;
  setAutostart(on: boolean): Promise<void>;
}

/** Read-only access for another computer: the code to type there, and the server kept on between launches. */
export function MonitorAccess({ info, settings, setAutostart }: Props) {
  const [saved, setSaved] = useState<ServerSettings | null>(null);
  useEffect(() => {
    void settings()
      .then(setSaved)
      .catch(() => {});
  }, [settings]);
  const code = info?.monitorCode ?? saved?.monitorCode;
  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Moniteur">
      <h2 className="panel-header -mx-3">Suivi depuis un autre ordinateur</h2>
      <p className="text-sm text-c-muted">
        Lecture seule : programme en cours, avancement, temps, position, et un bouton d’arrêt. Aucun autre contrôle n’est possible avec ce code.
      </p>
      {code && (
        <p className="flex items-baseline gap-3">
          <span className="text-sm text-c-muted">Code</span>
          <span className="font-mono text-2xl tracking-widest" data-testid="monitor-code">
            {code}
          </span>
        </p>
      )}
      {info ? (
        <ul className="flex flex-col gap-1">
          {info.monitorUrls.map((u) => (
            <li key={u}>
              <a className="break-all text-sm text-c-accent underline" href={u} target="_blank" rel="noreferrer">
                {u}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-c-muted">Démarrez le serveur pour que cet ordinateur soit joignable.</p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={saved?.autostart ?? false}
          disabled={!saved}
          onChange={(e) => {
            const on = e.target.checked;
            setSaved((s) => s && { ...s, autostart: on });
            void setAutostart(on).catch(() => {});
          }}
        />
        Démarrer le serveur au lancement de l’application
      </label>
    </section>
  );
}
