import { NumberInput, OptNumberInput } from '@toolbox/cnc-editor';
import type { ReactNode } from 'react';

interface Props {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
}

/** Labelled number field. */
export function Field({ label, value, onChange, min, max, step, unit = 'mm', hint }: Props) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm" title={hint}>
      <span className="min-w-0 flex-1">{label}</span>
      <NumberInput label={label} value={value} onChange={onChange} {...(min !== undefined ? { min } : {})} {...(max !== undefined ? { max } : {})} {...(step !== undefined ? { step } : {})} className="tfield w-20 text-right" />
      <span className="w-7 text-xs text-c-muted">{unit}</span>
    </div>
  );
}

/** Labelled number field that can stay empty. */
export function OptField({ label, value, onChange, placeholder, unit = 'mm', hint }: { label: string; value: number | null; onChange: (n: number | null) => void; placeholder?: string; unit?: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm" title={hint}>
      <span className="min-w-0 flex-1">{label}</span>
      <span className="flex w-20">
        <OptNumberInput label={label} value={value ?? undefined} onChange={(n) => onChange(n ?? null)} {...(placeholder !== undefined ? { placeholder } : {})} />
      </span>
      <span className="w-7 text-xs text-c-muted">{unit}</span>
    </div>
  );
}

export function Section({ title, children, ...rest }: { title: string; children: ReactNode; 'aria-label'?: string }) {
  return (
    <section className="panel flex flex-col gap-2 p-3 pt-0" {...rest}>
      <h2 className="panel-header -mx-3">{title}</h2>
      {children}
    </section>
  );
}
