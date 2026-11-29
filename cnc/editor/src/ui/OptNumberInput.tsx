import { useEffect, useState } from 'react';
import { StepButtons, arrowDir, stepValue } from './StepButtons';

/** Optional number: empty text = undefined. */
export function OptNumberInput({ value, label, onChange, className = 'tfield w-full min-w-0 text-right', step, placeholder = '—' }: { value: number | undefined; label: string; onChange: (n: number | undefined) => void; className?: string; step?: number; placeholder?: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => {
    setText((t) => {
      const n = t.trim() === '' ? undefined : Number(t.replace(',', '.'));
      return n === value ? t : value === undefined ? '' : String(value);
    });
  }, [value]);
  const bump = (dir: number) => {
    const n = stepValue(value ?? 0, dir, step);
    setText(String(n));
    onChange(n);
  };
  return (
    <span className="flex min-w-0 flex-1 items-stretch">
      <input
        aria-label={label}
        inputMode="decimal"
        className={className}
        placeholder={placeholder}
        value={text}
        onKeyDown={(e) => {
          const dir = arrowDir(e);
          if (!dir) return;
          e.preventDefault();
          bump(dir);
        }}
        onChange={(e) => {
          setText(e.target.value);
          const t = e.target.value.trim().replace(',', '.');
          if (t === '') return onChange(undefined);
          const n = Number(t);
          if (Number.isFinite(n)) onChange(n);
        }}
      />
      <StepButtons label={label} onStep={bump} />
    </span>
  );
}
