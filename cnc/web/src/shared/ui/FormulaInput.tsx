import { useEffect, useState } from 'react';
import { resolveNumeric, type Numeric } from '@toolbox/cnc-core';

const PLAIN = /^-?(\d+\.?\d*|\.\d+)$/;

/** Number when the text is a plain number (comma decimal ok), else the formula string. */
export function parseNumeric(text: string): Numeric | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return undefined;
  return PLAIN.test(t) ? Number(t) : text.trim();
}

const same = (a: Numeric | undefined, b: Numeric | undefined) => a === b;

interface Props {
  value: Numeric;
  onChange: (v: Numeric) => void;
  scope: Record<string, number>;
  label?: string;
  className?: string;
  /** Show the resolved value / error under a formula. */
  hint?: boolean;
}

/** Text field accepting a number or a formula over params. */
export function FormulaInput({ value, onChange, scope, label, className = 'tfield w-24 text-right', hint = true }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((t) => (same(parseNumeric(t), value) ? t : String(value)));
  }, [value]);
  const parsed = parseNumeric(text);
  let note: { ok: boolean; text: string } | null = null;
  if (hint && typeof parsed === 'string') {
    try {
      note = { ok: true, text: `= ${resolveNumeric(parsed, scope)}` };
    } catch (e) {
      note = { ok: false, text: (e as Error).message };
    }
  }
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <input
        aria-label={label}
        inputMode="text"
        spellCheck={false}
        className={`${className} ${note && !note.ok ? 'border-c-alarm' : ''}`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseNumeric(e.target.value);
          if (v !== undefined) onChange(v);
        }}
      />
      {note && (
        <span className={`font-mono text-xs ${note.ok ? 'text-c-muted' : 'text-c-alarm'}`} role={note.ok ? undefined : 'alert'} data-testid="formula-note">
          {note.text}
        </span>
      )}
    </span>
  );
}
