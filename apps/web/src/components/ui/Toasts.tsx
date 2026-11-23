import { AlertTriangle, CheckCircle2, XCircle, type LucideIcon } from 'lucide-react';

const ICON: Record<ToastItem['kind'], [LucideIcon, string]> = {
  ok: [CheckCircle2, 'text-emerald-500'],
  warn: [AlertTriangle, 'text-amber-500'],
  error: [XCircle, 'text-rose-500'],
};

export interface ToastItem {
  id: number;
  kind: 'ok' | 'warn' | 'error';
  text: string;
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
      {items.map((t) => {
        const [Icon, color] = ICON[t.kind];
        return (
          <div key={t.id} role={t.kind === 'ok' ? 'status' : 'alert'} className="glass flex items-start gap-2 px-3 py-2 text-sm">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
            <span>{t.text}</span>
          </div>
        );
      })}
    </div>
  );
}
