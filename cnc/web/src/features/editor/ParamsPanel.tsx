import { useEffect, useState } from 'react';
import { BUILTIN_VARS, isParamKey, type TemplateParam } from '@toolbox/cnc-core';

/** Optional number: empty text = undefined. */
function OptNumber({ value, label, onChange }: { value: number | undefined; label: string; onChange: (n: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => {
    setText((t) => {
      const n = t.trim() === '' ? undefined : Number(t.replace(',', '.'));
      return n === value ? t : value === undefined ? '' : String(value);
    });
  }, [value]);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className="tfield w-full min-w-0 text-right"
      placeholder="—"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const t = e.target.value.trim().replace(',', '.');
        if (t === '') return onChange(undefined);
        const n = Number(t);
        if (Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

function KeyInput({ value, taken, onChange }: { value: string; taken: (k: string) => boolean; onChange: (k: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const bad = text !== value && (!isParamKey(text) || taken(text));
  return (
    <input
      aria-label={`Clé ${value}`}
      aria-invalid={bad}
      spellCheck={false}
      className={`tfield w-20 shrink-0 font-mono ${bad ? 'border-c-alarm' : ''}`}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (isParamKey(e.target.value) && !taken(e.target.value)) onChange(e.target.value);
      }}
      onBlur={() => setText(value)}
    />
  );
}

interface Props {
  params: TemplateParam[];
  onChange: (p: TemplateParam[]) => void;
}

/** Run-time inputs of the template, usable in block formulas. */
export function ParamsPanel({ params, onChange }: Props) {
  const set = (i: number, patch: Partial<TemplateParam>) => onChange(params.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const free = (k: string, except?: number) => (BUILTIN_VARS as readonly string[]).includes(k) || params.some((p, i) => p.key === k && i !== except);
  const add = () => {
    let n = params.length + 1;
    while (free(`p${n}`)) n++;
    onChange([...params, { key: `p${n}`, label: `Paramètre ${n}`, default: 0 }]);
  };
  return (
    <section className="flex max-h-64 shrink-0 flex-col bg-c-panel" aria-label="Paramètres">
      <h3 className="panel-header">
        Paramètres
        <button className="tbtn ml-auto !h-5 px-2 text-xs" onClick={add}>
          Ajouter un paramètre
        </button>
      </h3>
      <div className="min-h-0 flex-1 overflow-auto">
        {params.map((p, i) => (
          <div key={i} className="flex flex-col gap-1 border-b border-c-line px-2 py-1.5">
            <div className="flex items-center gap-1">
              <KeyInput value={p.key} taken={(k) => free(k, i)} onChange={(key) => set(i, { key })} />
              <input className="tfield min-w-0 flex-1" aria-label={`Libellé ${p.key}`} placeholder="Libellé" value={p.label} onChange={(e) => set(i, { label: e.target.value })} />
              <button className="tbtn !h-6 shrink-0 px-1.5" aria-label={`Supprimer le paramètre ${p.key}`} onClick={() => onChange(params.filter((_, k) => k !== i))}>
                ×
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1 text-xs text-c-muted">
              {(['default', 'min', 'max'] as const).map((f) => (
                <label key={f} className="flex min-w-0 items-center gap-1">
                  <span className="shrink-0">{f === 'default' ? 'Défaut' : f === 'min' ? 'Min' : 'Max'}</span>
                  <OptNumber
                    label={`${f === 'default' ? 'Défaut' : f === 'min' ? 'Min' : 'Max'} ${p.key}`}
                    value={p[f]}
                    onChange={(n) => set(i, f === 'default' ? { default: n ?? 0 } : { [f]: n })}
                  />
                </label>
              ))}
            </div>
          </div>
        ))}
        <p className="px-2 py-1.5 text-xs text-c-muted">
          Utilisables dans les formules des blocs, avec les variables {BUILTIN_VARS.join(', ')} (réglages machine).
        </p>
      </div>
    </section>
  );
}
