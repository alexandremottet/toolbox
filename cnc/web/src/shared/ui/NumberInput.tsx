import { useEffect, useState } from 'react';
import { StepButtons, arrowDir, stepValue } from './StepButtons';

interface Props {
  value: number;
  onChange: (n: number) => void;
  className?: string;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  id?: string;
}

/** Number field that keeps what is typed (e.g. "-" or "1.") until it parses; ▲/▼ and arrow keys step it (Shift ×10). */
export function NumberInput({ value, onChange, className = 'tfield w-24 text-right', min, max, step, label, id }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((t) => (Number(t) === value && t.trim() !== '' ? t : String(value)));
  }, [value]);
  const bump = (dir: number) => {
    const n = stepValue(value, dir, step ?? 1, min, max);
    setText(String(n));
    onChange(n);
  };
  return (
    <span className="inline-flex items-stretch">
      <input
        id={id}
        aria-label={label}
        type="number"
        inputMode="decimal"
        className={`${className} no-spin`}
        min={min}
        max={max}
        step={step}
        value={text}
        onKeyDown={(e) => {
          const dir = arrowDir(e);
          if (!dir) return;
          e.preventDefault();
          bump(dir);
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n)) onChange(n);
        }}
      />
      <StepButtons label={label} onStep={bump} />
    </span>
  );
}
