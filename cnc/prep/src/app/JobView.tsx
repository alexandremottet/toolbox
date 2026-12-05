import { newId } from '@toolbox/cnc-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PrepCanvas, type CanvasInstance } from '../shared/canvas';
import { compute, defaultVariant, type ComputeRequest, type FillCount, type ComputeResult, type VariantSummary } from '../shared/compute';
import { defaultFixing, useData, type PrepProject } from '../shared/data';
import { type ClipItem, constrainMove, derive, gaugeFor, moveInstance, rotateStock, screwKey, snapToAnchor, stockAnchor, workZero } from '../shared/prep';
import { useToast } from '../shared/ui';
import { GaugePanel } from '../features/gauge';
import { LayoutPanel } from '../features/layout';
import { PartsPanel } from '../features/parts';
import { PointingPanel } from '../features/pointing';
import { ProgramEditor, ProgramsPanel } from '../features/programs';
import { StockPanel } from '../features/stock';
import { DetailsPanel } from './DetailsPanel';
import type { Screw } from '@toolbox/cnc-stock';

type Step = 'parts' | 'layout' | 'stock' | 'gauge' | 'pointing' | 'programs';
const STEPS: [Step, string][] = [
  ['parts', '1 Pièces'],
  ['layout', '2 Agencement'],
  ['stock', '3 Brut'],
  ['gauge', '4 Patron'],
  ['pointing', '5 Travail'],
  ['programs', '6 Programmes'],
];

export function JobView({ project, onBack }: { project: PrepProject; onBack: () => void }) {
  const { patch, data } = useData();
  const partner = project.sharedWith && data.projects.find((p) => p.id === project.sharedWith!.projectId);
  const toast = useToast();
  const [step, setStep] = useState<Step>('parts');
  const [selected, setSelected] = useState<string | null>(null);
  const [clip, setClip] = useState<ClipItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fitN, setFitN] = useState(0);
  const [fillCount, setFillCount] = useState<FillCount | null>(null);
  const [variants, setVariants] = useState<{ kind: ComputeRequest['kind']; list: VariantSummary[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const change = (fn: (p: PrepProject) => PrepProject) => patch(project.id, fn);
  const d = useMemo(() => derive(project), [project]);
  const gauge = useMemo(() => gaugeFor(project, d.stock), [project, d.stock]);
  const origin = useMemo(() => workZero(project, d.stock), [project, d.stock]);
  const anchor = stockAnchor(project);

  const instances = useMemo<CanvasInstance[]>(
    () => [
      ...d.instances.map((inst, k) => ({ id: d.instanceIds[k]!, name: inst.part.name, inst, bad: d.badInstances.has(k) })),
      ...d.parked.map((x) => ({ id: x.id, name: x.inst.part.name, inst: x.inst, parked: true })),
    ],
    [d],
  );

  const applyVariant = (v: VariantSummary) => {
    change((p) => ({
      ...p,
      instances: v.placed.map((x) => ({ id: newId(), ...x })),
      stockRect: v.stockRect,
      disabledScrews: [],
      fixing: { kind: v.fixing, minTotal: v.minTotal, variantId: v.id, label: v.label },
    }));
    setFillCount({ count: v.count, bound: v.upperBound, ...(v.target !== undefined ? { target: v.target, parked: v.parked ?? 0 } : {}) });
    setSelected(null);
    setFitN((n) => n + 1);
  };

  const run = async (req: ComputeRequest) => {
    setBusy(true);
    setMessage('');
    try {
      const r: ComputeResult = await compute(req);
      if (!alive.current) return;
      setFillCount(req.kind === 'fill' ? { count: r.count ?? 0, bound: r.upperBound ?? null, ...(r.target !== undefined ? { target: r.target, parked: r.parked ?? 0 } : {}) } : null);
      setVariants(r.variants ? { kind: req.kind, list: r.variants } : null);
      const def = r.variants ? defaultVariant(r.variants) : undefined;
      const fixMsg = def && def.fixing !== 'full' ? `Vis complètes impossibles : proposition « ${def.label} » appliquée.` : '';
      setMessage([fixMsg, r.message ?? ''].filter(Boolean).join(' '));
      if (def) return applyVariant(def);
      if (!r.placed) return;
      const placed = r.placed;
      change((p) => ({ ...p, instances: placed.map((x) => ({ id: newId(), ...x })), stockRect: r.stockRect, disabledScrews: [], fixing: defaultFixing() }));
      setSelected(null);
      setFitN((n) => n + 1);
    } catch (e) {
      if (alive.current) toast(`Calcul impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const manual = project.layoutMode === 'manual';
  // Stock dragged on the plan: forced at the drop point, parts stay put.
  const stockDraggable = !!d.stock && !!project.stockRect && (step === 'layout' || step === 'stock') && (project.stockMode === 'grid' || manual || project.layoutMode === 'fill');
  const moveStock = (dx: number, dy: number, snap: boolean) =>
    change((p) => {
      if (!p.stockRect) return p;
      const q = snap ? p.params.pitch / 2 : 0.5;
      const r = (v: number) => +(Math.round(v / q) * q).toFixed(3);
      const moved = { ...p.stockRect, x: r(p.stockRect.x + dx), y: r(p.stockRect.y + dy) };
      const a = snap ? stockAnchor(p) : null;
      const stockRect = a ? { ...moved, ...snapToAnchor(moved, a, p.params.pitch) } : moved;
      return { ...p, stockRect, ...(p.layoutMode === 'fill' ? { params: { ...p.params, fillX: stockRect.x, fillY: stockRect.y } } : {}) };
    });
  const turnStock = () => {
    change((p) => rotateStock(p, derive(p).stock));
    setFitN((n) => n + 1);
  };
  const toggle = (s: Screw) => {
    const key = screwKey(s);
    if (manual) {
      if (step !== 'stock' && step !== 'layout' && step !== 'pointing') return;
      change((p) => ({ ...p, manualScrews: p.manualScrews.includes(key) ? p.manualScrews.filter((k) => k !== key) : [...p.manualScrews, key] }));
      return;
    }
    if (step !== 'stock' && step !== 'pointing') return;
    change((p) => ({ ...p, disabledScrews: p.disabledScrews.includes(key) ? p.disabledScrews.filter((k) => k !== key) : [...p.disabledScrews, key] }));
  };

  if (editing) return <ProgramEditor project={project} templateId={editing} onChange={change} onBack={() => setEditing(null)} />;

  const grid = project.stockMode === 'grid';
  const bboxRect = d.bbox ? { x: d.bbox.minX, y: d.bbox.minY, w: d.bbox.maxX - d.bbox.minX, h: d.bbox.maxY - d.bbox.minY } : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <button className="tbtn" onClick={onBack}>
          ← Projets
        </button>
        <input className="tfield min-w-0 flex-1 text-lg font-semibold" aria-label="Nom du projet" value={project.name} onChange={(e) => change((p) => ({ ...p, name: e.target.value }))} />
        {partner && (
          <span className="text-xs text-c-accent" data-testid="shared-with">
            {project.sharedWith!.sameDrilling ? 'Patron et perçage communs' : 'Brut commun'} avec {partner.name}
          </span>
        )}
        <nav className="seg max-w-full overflow-x-auto" aria-label="Étapes">
          {STEPS.map(([id, label]) => (
            <button key={id} aria-current={step === id} onClick={() => setStep(id)}>
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[320px_minmax(0,1fr)_280px]">
        <div className="min-h-0 overflow-auto">
          {step === 'parts' && <PartsPanel project={project} onChange={change} />}
          {step === 'layout' && (
            <LayoutPanel
              project={project}
              busy={busy}
              selectedId={selected}
              onSelect={setSelected}
              onChange={change}
              clip={clip}
              onClip={setClip}
              onAuto={() => void run({ kind: 'auto', mode: project.stockMode, parts: project.parts, params: project.params, anchor })}
              onFill={() => void run({ kind: 'fill', mode: project.stockMode, parts: project.parts, params: project.params, anchor })}
              fillCount={fillCount}
              variants={variants && (variants.kind === 'fill') === (project.layoutMode === 'fill') ? variants.list : null}
              onVariant={(v) => {
                applyVariant(v);
                if (v.message) setMessage(v.message);
              }}
            />
          )}
          {step === 'stock' && (
            <StockPanel
              project={project}
              busy={busy}
              bbox={bboxRect}
              onChange={change}
              onMinimum={() => void run({ kind: 'minimum', instances: d.instances, params: project.params, anchor })}
              onSnap={() => void run({ kind: 'snap', instances: d.instances, params: project.params })}
              onRotate={d.stock ? turnStock : undefined}
            />
          )}
          {step === 'gauge' && <GaugePanel project={project} projects={data.projects} result={gauge} onChange={change} />}
          {step === 'pointing' && <PointingPanel project={project} screws={d.chosen} stock={d.stock} onChange={change} onEdit={setEditing} />}
          {step === 'programs' && <ProgramsPanel project={project} onChange={change} onEdit={setEditing} />}
        </div>
        <div className="panel min-h-72 overflow-hidden">
          <PrepCanvas
            instances={instances}
            selectedId={selected}
            onSelect={setSelected}
            onMove={(id, dx, dy) => change((p) => moveInstance(p, id, dx, dy))}
            constrainMove={(id, dx, dy) => constrainMove(project, id, dx, dy)}
            stock={d.stock}
            bbox={d.bbox}
            pitch={grid ? project.params.pitch : null}
            headDiameter={project.params.headDiameter}
            toolDiameter={project.params.toolDiameter}
            candidates={d.candidates}
            disabled={manual ? new Set() : new Set(project.disabledScrews)}
            onToggleScrew={toggle}
            allHoles={manual && grid && (step === 'layout' || step === 'stock' || step === 'pointing')}
            bad={d.badScrews}
            onMoveStock={stockDraggable ? moveStock : undefined}
            gauge={step === 'gauge' && gauge ? gauge.pieces : []}
            origin={origin}
            fitKey={`${project.id}:${fitN}`}
          />
        </div>
        <div className="min-h-0 overflow-auto">
          <DetailsPanel project={project} d={d} gauge={step === 'gauge' ? gauge : null} busy={busy} message={message} />
        </div>
      </div>
    </div>
  );
}
