import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useLink, type ServerInfo } from '../../shared/link';
import { useToast } from '../../shared/ui/Toast';
import { MonitorAccess } from './MonitorAccess';

const urlWithToken = (base: string, token: string) => `${base}${base.includes('?') ? '&' : '?'}token=${token}`;

function Qr({ text }: { text: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(text, { margin: 1, width: 192 })
      .then((u) => live && setSrc(u))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [text]);
  return src ? <img src={src} alt={`QR code ${text}`} className="h-32 w-32 bg-white p-1" /> : <div className="h-32 w-32 bg-c-hover" />;
}

export function PhoneAccess() {
  const link = useLink();
  const toast = useToast();
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void link.server?.info().then(setInfo).catch(() => {});
  }, [link]);
  if (!link.server) return <p className="panel p-3 text-sm text-c-muted">L’accès téléphone se configure depuis l’application de bureau.</p>;
  const server = link.server;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(`Erreur : ${String((e as Error)?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Serveur">
        <h2 className="panel-header -mx-3">Accès téléphone</h2>
        <div className="flex items-center gap-2">
          {info ? (
            <button className="tbtn" disabled={busy} onClick={() => run(async () => (await server.stop(), setInfo(null)))}>
              Arrêter le serveur
            </button>
          ) : (
            <button className="tbtn-accent" disabled={busy} onClick={() => run(async () => setInfo(await server.start()))}>
              Démarrer le serveur
            </button>
          )}
          <span className="text-sm text-c-muted">{info ? `Actif sur le port ${info.port}` : 'Arrêté'}</span>
        </div>
        {info && (
          <ul className="flex flex-col gap-3">
            {info.urls.map((u) => {
              const full = urlWithToken(u, info.token);
              return (
                <li key={u} className="row flex flex-wrap items-center gap-3 p-3">
                  <Qr text={full} />
                  <div className="min-w-0 flex-1">
                    <a className="break-all text-sm text-c-accent underline" href={full} target="_blank" rel="noreferrer">
                      {full}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <MonitorAccess info={info} settings={server.settings} setAutostart={server.setAutostart} />
      <section className="panel flex flex-col gap-2 p-3 text-sm" aria-label="Aide">
        <h3 className="font-semibold">Comment se connecter</h3>
        <ul className="list-disc space-y-1 pl-5 text-c-muted">
          <li>Même wifi : scannez le QR code de l’adresse du réseau local.</li>
          <li>
            Partage de connexion USB : sur Android, « Partage de connexion USB » ; sur iPhone, point d’accès personnel branché en USB. Utilisez l’adresse de cette interface.
          </li>
          <li>
            Android avec adb : <code>adb reverse tcp:8765 tcp:8765</code>, puis ouvrez <code>http://localhost:8765/</code> (avec le jeton) sur le téléphone.
          </li>
        </ul>
        <p className="text-xs text-c-muted">Le jeton dans l’adresse protège l’accès : ne la partagez pas.</p>
      </section>
    </div>
  );
}
