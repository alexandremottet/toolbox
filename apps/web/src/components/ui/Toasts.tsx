import { CheckCircle2, XCircle } from 'lucide-react';

export interface ToastItem {
  id: number;
  kind: 'ok' | 'error';
  text: string;
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="glass flex items-start gap-2 px-3 py-2 text-sm">
          {t.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          )}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
