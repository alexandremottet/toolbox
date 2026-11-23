import type { ReactNode } from 'react';

const TONES = { good: 'text-emerald-600 dark:text-emerald-400', bad: 'text-rose-600 dark:text-rose-400', neutral: '' };

interface Props {
  label: string;
  value: string;
  hint?: ReactNode;
  tone?: keyof typeof TONES;
}

export function Kpi({ label, value, hint, tone = 'neutral' }: Props) {
  return (
    <div className="glass p-4">
      <div className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}
