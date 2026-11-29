import { useEffect, useState } from 'react';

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

/** Number field that keeps what is typed (e.g. "-" or "1.") until it parses. */
export function NumberInput({ value, onChange, className = 'tfield w-24 text-right', min, max, step, label, id }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((t) => (Number(t) === value && t.trim() !== '' ? t : String(value)));
  }, [value]);
  return (
    <input
      id={id}
      aria-label={label}
      type="number"
      inputMode="decimal"
      className={className}
      min={min}
      max={max}
      step={step}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n)) onChange(n);
      }}
    />
  );
}
