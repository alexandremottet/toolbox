import { useState, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Question shown once armed. */
  question?: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
  danger?: boolean;
}

/** Two-step button: first click asks in place, second confirms. */
export function ConfirmButton({ children, question = 'Confirmer ?', onConfirm, className = "tbtn", disabled, danger }: Props) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" className={className} disabled={disabled} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 bg-c-hover px-2 py-0.5 text-sm" role="alertdialog" aria-label={question}>
      <span>{question}</span>
      <button
        type="button"
        className={danger ? "tbtn-danger" : "tbtn"}
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
      >
        Oui
      </button>
      <button type="button" className="tbtn" onClick={() => setArmed(false)}>
        Non
      </button>
    </span>
  );
}
