import type { KeyDisplay } from '@toolbox/cnc-core';

const OPTS: { v: KeyDisplay; label: string }[] = [
  { v: 'text', label: 'Texte' },
  { v: 'icon', label: 'Icône' },
  { v: 'both', label: 'Les deux' },
];

/** Segmented choice of key content; `inherit` adds a "Hérité" first option (value undefined). */
export function DisplaySeg({ value, onChange, label, inherit }: { value: KeyDisplay | undefined; onChange: (v: KeyDisplay | undefined) => void; label: string; inherit?: boolean }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {inherit && (
        <button type="button" aria-current={value === undefined} onClick={() => onChange(undefined)}>
          Hérité
        </button>
      )}
      {OPTS.map((o) => (
        <button key={o.v} type="button" aria-current={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
