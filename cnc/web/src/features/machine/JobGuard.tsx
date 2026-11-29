import { useEffect, useState } from 'react';
import { useLink } from '../../shared/link';
import { useMachine } from '../../shared/machine';

interface WakeLockLike {
  release(): Promise<void>;
}
type WakeNavigator = Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockLike> } };

/** Protects a running job: tab streaming (Web Serial) or desktop quit while streaming. */
export function JobGuard() {
  const link = useLink();
  const { job, send } = useMachine();
  const active = job.state === 'running' || job.state === 'paused';
  const tabStreams = link.kind === 'webserial';
  const [wasHidden, setWasHidden] = useState(false);
  const [closeBlocked, setCloseBlocked] = useState(false);

  // Browser close / reload while the tab streams the job.
  useEffect(() => {
    if (!tabStreams || !active) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [tabStreams, active]);

  // Screen wake lock; the browser drops it when hidden, so re-acquire on return.
  useEffect(() => {
    const wl = (navigator as WakeNavigator).wakeLock;
    if (!tabStreams || !active || !wl) return;
    let lock: WakeLockLike | null = null;
    let done = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      void wl
        .request('screen')
        .then((l) => (done ? void l.release() : (lock = l)))
        .catch(() => {});
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release().catch(() => {});
    };
  }, [tabStreams, active]);

  // Tab hidden during a job: alarm in the tab title, banner on return.
  useEffect(() => {
    if (!tabStreams || !active) return;
    const title = document.title;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        setWasHidden(true);
        document.title = '⚠ JOB EN COURS — revenir sur cet onglet';
      } else document.title = title;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.title = title;
    };
  }, [tabStreams, active]);

  useEffect(() => link.onCloseBlocked?.(() => setCloseBlocked(true)), [link]);
  useEffect(() => {
    if (!active) setCloseBlocked(false);
  }, [active]);

  return (
    <>
      {tabStreams && active && (
        <div role="alert" className="shrink-0 border-b border-c-warn bg-c-warn/15 px-3 py-1.5 text-sm text-c-warn">
          Job transmis par cet onglet : ne pas fermer, recharger ni laisser l’ordinateur se mettre en veille.
          {wasHidden && (
            <>
              {' '}
              <strong>L’onglet est passé en arrière-plan pendant le job : vérifier la machine.</strong>{' '}
              <button className="underline" onClick={() => setWasHidden(false)}>
                OK
              </button>
            </>
          )}
        </div>
      )}
      {closeBlocked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="alertdialog" aria-label="Fermeture bloquée">
          <div className="panel flex max-w-md flex-col gap-3 border-c-alarm p-5">
            <h2 className="text-lg font-semibold text-c-alarm">Job en cours</h2>
            <p className="text-sm">Quitter maintenant couperait la transmission en plein usinage. Arrêtez le job avant de fermer l’application.</p>
            <div className="flex justify-end gap-2">
              <button className="tbtn-danger" onClick={() => send({ t: 'job.stop' })}>
                Arrêter le job
              </button>
              <button className="tbtn" onClick={() => setCloseBlocked(false)}>
                Continuer le job
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
