import { comboLabel, type KeyBinding } from '@toolbox/cnc-core';

export function PauseOverlay({
  programPause,
  resumeKey,
  stopKey,
}: {
  programPause: { message: string };
  resumeKey?: KeyBinding;
  stopKey?: KeyBinding;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" data-testid="pause-overlay">
      <div
        role="alertdialog"
        aria-label="Programme en pause"
        className="panel w-full max-w-2xl border-2 border-c-accent p-8 text-center shadow-2xl"
      >
        <p className="text-3xl font-bold">{programPause.message || 'Programme en pause'}</p>
        <p className="mt-6 text-xl">
          Entrée
          {resumeKey ? (
            <>
              {' '}
              ou <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(resumeKey)}</kbd>
            </>
          ) : null}{' '}
          pour continuer
          {stopKey ? (
            <>
              {' '}
              · <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(stopKey)}</kbd> pour arrêter
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
