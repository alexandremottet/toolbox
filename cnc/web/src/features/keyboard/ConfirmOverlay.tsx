import { CONFIRM_MS, type Pending } from './model';

export function ConfirmOverlay({
  body,
  pending,
  onClose,
}: {
  body: { title: string; details: string; combo: string };
  pending: Pending;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={() => onClose()}
      data-testid="confirm-overlay"
    >
      <div
        role="alertdialog"
        aria-label="Confirmation du raccourci"
        className="panel w-full max-w-2xl border-2 border-c-accent p-8 text-center shadow-2xl"
      >
        <p className="text-3xl font-bold">{body.title}</p>
        <p className="mt-3 break-words font-mono text-base text-c-muted">{body.details}</p>
        <p className="mt-6 text-xl">
          Appuyez encore sur <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{body.combo}</kbd> pour
          confirmer · Échap pour annuler
        </p>
        <div className="mt-6 h-2 overflow-hidden bg-c-hover" aria-hidden>
          <div key={pending.at} className="cnc-countdown h-full bg-c-accent" style={{ animationDuration: `${CONFIRM_MS}ms` }} />
        </div>
      </div>
    </div>
  );
}
