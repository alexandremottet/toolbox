import { NODE_SPECS, type FieldSpec, type GraphNode, type Numeric } from '@toolbox/cnc-core';
import { FormulaInput } from '../ui/FormulaInput';

type Data = Record<string, unknown>;
type Scope = Record<string, number>;
type Pt = { x: Numeric; y: Numeric };

function PointsEditor({ points, scope, onChange }: { points: Pt[]; scope: Scope; onChange: (p: Pt[]) => void }) {
  const set = (k: number, patch: Partial<Pt>) => onChange(points.map((p, i) => (i === k ? { ...p, ...patch } : p)));
  return (
    <div className="flex flex-col gap-1.5">
      {points.map((p, k) => (
        <div key={k} className="flex items-center gap-1.5">
          <span className="w-4 text-xs text-c-muted">{k + 1}</span>
          <FormulaInput className="tfield w-20 text-right" label={`X point ${k + 1}`} value={p.x} scope={scope} onChange={(x) => set(k, { x })} />
          <FormulaInput className="tfield w-20 text-right" label={`Y point ${k + 1}`} value={p.y} scope={scope} onChange={(y) => set(k, { y })} />
          <button className="tbtn px-2" aria-label={`Supprimer le point ${k + 1}`} onClick={() => onChange(points.filter((_, i) => i !== k))}>
            ×
          </button>
        </div>
      ))}
      <button className="tbtn self-start" onClick={() => onChange([...points, { x: 0, y: 0 }])}>
        Ajouter un point
      </button>
    </div>
  );
}

function Field({ spec, value, scope, files, onChange }: { spec: FieldSpec; value: unknown; scope: Scope; files: string[]; onChange: (v: unknown) => void }) {
  const unit = spec.unit ? <span className="w-10 shrink-0 text-xs text-c-muted">{spec.unit}</span> : null;
  switch (spec.kind) {
    case 'number':
      return (
        <div className="flex items-center gap-1.5">
          <FormulaInput label={spec.label} value={value as Numeric} scope={scope} step={spec.step} min={spec.min} max={spec.max} onChange={onChange} />
          {unit}
        </div>
      );
    case 'nullableNumber': {
      const v = value as Numeric | null;
      return (
        <div className="flex items-center gap-1.5">
          <input
            type="checkbox" className="accent-c-accent"
            aria-label={`${spec.label} actif`}
            checked={v !== null}
            onChange={(e) => onChange(e.target.checked ? 0 : null)}
          />
          {v === null ? (
            <span className="tfield flex w-24 items-center justify-center text-c-muted">inchangé</span>
          ) : (
            <FormulaInput label={spec.label} value={v} scope={scope} step={spec.step} min={spec.min} max={spec.max} onChange={onChange} />
          )}
          {unit}
        </div>
      );
    }
    case 'text':
      return <input className="tfield w-full" aria-label={spec.label} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
    case 'bool':
      return <input type="checkbox" className="accent-c-accent" aria-label={spec.label} checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />;
    case 'select':
      return (
        <select className="tfield w-full" aria-label={spec.label} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {spec.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'file': {
      const v = String(value ?? '');
      return (
        <select className="tfield w-full" aria-label={spec.label} value={v} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choisir…</option>
          {v !== '' && !files.includes(v) && <option value={v}>{v} (introuvable)</option>}
          {files.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      );
    }
    case 'points':
      return <PointsEditor points={(value as Pt[]) ?? []} scope={scope} onChange={onChange} />;
  }
}

interface Props {
  node: Pick<GraphNode, 'id' | 'type' | 'data'>;
  onChange: (id: string, patch: Data) => void;
  onDelete?: (id: string) => void;
  /** Variables formulas resolve against (built-ins + param defaults). */
  scope?: Scope;
  /** Names of the imported .nc files a block may run. */
  files?: string[];
}

/** Form generated from NODE_SPECS for the selected block. */
export function NodeForm({ node, onChange, onDelete, scope = {}, files = [] }: Props) {
  const spec = NODE_SPECS[node.type];
  const data = node.data as Data;
  return (
    <section className="flex flex-col gap-2 p-2" aria-label={`Bloc ${spec.label}`}>
      <div className="flex items-start gap-2">
        <span className="mt-1 h-2.5 w-2.5 shrink-0" style={{ background: spec.color }} aria-hidden />
        <div>
          <h3 className="text-sm font-semibold">{spec.label}</h3>
          <p className="text-xs text-c-muted">{spec.description}</p>
        </div>
      </div>
      {spec.fields.map((f) => (
        <div key={f.key} className={`flex gap-2 text-sm ${f.kind === 'points' ? 'flex-col' : 'items-center'}`}>
          <span className="w-28 shrink-0 text-xs text-c-muted">{f.label}</span>
          <div className="min-w-0 flex-1">
            <Field spec={f} value={data[f.key]} scope={scope} files={files} onChange={(v) => onChange(node.id, { [f.key]: v })} />
          </div>
        </div>
      ))}
      {onDelete && node.type !== 'start' && (
        <button className="tbtn-danger mt-1 self-start" onClick={() => onDelete(node.id)}>
          Supprimer le bloc
        </button>
      )}
    </section>
  );
}
