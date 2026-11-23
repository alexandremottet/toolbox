import { useState, type ReactNode } from 'react';

interface Props {
  label: ReactNode;
  question: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}

/** Two-step destructive button without browser dialogs. */
export function ConfirmButton({ label, question, confirmLabel, cancelLabel, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="btn text-rose-600!" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      {question}
      <button className="btn" onClick={() => setAsking(false)}>
        {cancelLabel}
      </button>
      <button
        className="btn text-rose-600!"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
    </span>
  );
}
