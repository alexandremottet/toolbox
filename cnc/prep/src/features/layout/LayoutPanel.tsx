import { OptNumberInput } from '@toolbox/cnc-editor';
import { useState } from 'react';
import type { FillCount, VariantSummary } from '../../shared/compute';
import { type PrepProject, type StockParams, defaultFixing } from '../../shared/data';
import { type ClipItem, addInstance, copyOf, countByPart, derive, paste, removeInstance, rotateTo, rotationBlocked, screwKey, setParked } from '../../shared/prep';
import { Field, Section, useToast } from '../../shared/ui';

interface Props {
  project: PrepProject;
  busy: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
  onAuto: () => void;
  onFill: () => void;
  /** Parts placed by the last fill and their area bound, null before any. */
  fillCount: FillCount | null;
  /** Propositions of the last computation, null before any. */
  variants: VariantSummary[] | null;
  onVariant: (v: VariantSummary) => void;
  clip: ClipItem | null;
  onClip: (c: ClipItem | null) => void;
}

function OptField({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number | null) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="min-w-0 flex-1">{label}</span>
      <span className="flex w-28">
        <OptNumberInput label={label} value={value ?? undefined} placeholder="auto" onChange={(n) => onChange(n ?? null)} />
      </span>
      <span className="w-7 text-xs text-c-muted">mm</span>
    </div>
  );
}

function Propositions({ variants, current, fill, onPick }: { variants: VariantSummary[]; current: string; fill: boolean; onPick: (v: VariantSummary) => void }) {
  if (!variants.length) return null;
  return (
    <div className="flex flex-col gap-1" aria-label="Propositions">
      <p className="text-sm font-semibold">Propositions</p>
      <ul className="flex flex-col gap-1">
        {variants.map((v) => (
          <li key={v.id}>
            <button className="tbtn w-full text-left" aria-pressed={v.id === current} aria-label={`Proposition ${v.label}`} onClick={() => onPick(v)}>
              <span className="flex flex-wrap items-baseline justify-between gap-1">
                <span className="font-semibold">{v.label}</span>
                <span>{fill ? (v.target !== undefined ? `${v.count} / ${v.target}${v.parked ? ` · ${v.parked} hors brut` : ''}` : `${v.count} / ≤ ${v.upperBound}`) : `${v.stockRect.w.toFixed(0)} × ${v.stockRect.h.toFixed(0)} mm`}</span>
              </span>
              <span className="block text-xs text-c-muted">{v.notes.join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LayoutPanel({ project, busy, selectedId, onSelect, onChange, onAuto, onFill, fillCount, variants, onVariant, clip, onClip }: Props) {
  const [addId, setAddId] = useState('');
  const toast = useToast();
  const rotate = (id: string, rotation: number) => {
    if (rotationBlocked(project, id, rotation)) return toast('Rotation impossible : chevauchement');
    onChange((p) => rotateTo(p, id, rotation));
  };
  const sel = project.instances.find((i) => i.id === selectedId);
  const counts = countByPart(project);
  const parkedCounts = countByPart(project, true);
  const pasteClip = (c: ClipItem | null) => {
    if (!c) return;
    const r = paste(project, c, sel);
    if (!r) return;
    onChange(() => r.project);
    onSelect(r.id);
  };
  const part = addId || project.parts[0]?.id || '';
  const prm = project.params;
  const setP = <K extends keyof StockParams>(k: K) => (v: StockParams[K]) => onChange((p) => ({ ...p, params: { ...p.params, [k]: v } }));
  const mode = project.layoutMode;
  const fill = mode === 'fill';
  const grid = project.stockMode === 'grid';
  const toManual = () => onChange((p) => (p.layoutMode === 'manual' ? p : { ...p, layoutMode: 'manual', manualScrews: derive(p).chosen.map(screwKey), stockRect: p.stockRect ?? derive(p).stock, fixing: defaultFixing() }));
  const st = project.stockRect;
  const setStock = (patch: Partial<NonNullable<PrepProject['stockRect']>>) =>
    onChange((p) => {
      const d = derive(p);
      const base = p.stockRect ?? (d.bbox ? { x: d.bbox.minX - 10, y: d.bbox.minY - 10, w: d.bbox.maxX - d.bbox.minX + 20, h: d.bbox.maxY - d.bbox.minY + 20 } : { x: 0, y: 0, w: 300, h: 200 });
      const r = { ...base, ...patch };
      return { ...p, stockRect: r.w > 0 && r.h > 0 ? r : base };
    });
  const props = variants && mode !== 'manual' && grid ? <Propositions variants={variants} current={project.fixing.variantId} fill={fill} onPick={onVariant} /> : null;

  return (
    <div className="flex flex-col gap-3">
      <Section title="Agencement automatique">
        <div className="seg" role="group" aria-label="Mode d’agencement">
          <button aria-current={mode === 'quantity'} onClick={() => onChange((p) => ({ ...p, layoutMode: 'quantity' }))}>
            Quantité → brut minimum
          </button>
          <button aria-current={fill} onClick={() => onChange((p) => ({ ...p, layoutMode: 'fill' }))}>
            Brut donné → max de pièces
          </button>
          <button aria-current={mode === 'manual'} onClick={toManual}>
            Libre
          </button>
        </div>
        <Field label="Écart entre pièces" value={prm.partGap} min={0} onChange={setP('partGap')} />
        <label className="flex items-center gap-2 text-sm" title="Rectangles seulement : glisser s’arrête au contact (écart + bordure outil), copie posée à la première place libre, rotation refusée si elle chevauche. Pièces DXF : alertes seulement.">
          <input type="checkbox" checked={prm.blockOverlap} onChange={(e) => setP('blockOverlap')(e.target.checked)} />
          Bloquer le chevauchement
        </label>
        {fill ? (
          <>
            <Field label="Brut donné largeur (X)" value={prm.fillW} min={1} onChange={setP('fillW')} />
            <Field label="Brut donné hauteur (Y)" value={prm.fillH} min={1} onChange={setP('fillH')} />
            <OptField label="Position X du brut" value={prm.fillX} onChange={setP('fillX')} />
            <OptField label="Position Y du brut" value={prm.fillY} onChange={setP('fillY')} />
            <p className="text-xs text-c-muted">
              {prm.fillX !== null && prm.fillY !== null ? 'Position fixe (coin avant gauche, repère grille).' : grid ? 'Position auto : cherchée sur la grille.' : 'Position auto : sur la référence.'}
            </p>
            <label className="flex items-center gap-2 text-sm" title="Chaque quantité est une cible : ce qui ne tient pas est rangé hors du brut (sans règle ni vis).">
              <input type="checkbox" checked={prm.fillTarget} onChange={(e) => setP('fillTarget')(e.target.checked)} />
              Viser les quantités
            </label>
            <button className="tbtn-accent self-start" disabled={busy || project.parts.length === 0} onClick={onFill}>
              Remplir ce brut
            </button>
            {fillCount !== null && !busy && (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold" data-testid="fill-count">
                  {fillCount.count} pièces
                </span>
                {fillCount.target !== undefined && (
                  <span data-testid="fill-target">
                    / {fillCount.target} visées{fillCount.parked ? `, ${fillCount.parked} hors brut` : ''}
                  </span>
                )}
                {fillCount.bound !== null && <span data-testid="fill-bound">(max théorique ≤ {fillCount.bound})</span>}
                {fillCount.bound !== null && fillCount.count >= fillCount.bound && (
                  <span className="rounded bg-c-accent-soft px-1 text-xs font-semibold text-c-accent" data-testid="fill-optimal">
                    optimal
                  </span>
                )}
              </p>
            )}
            {props}
            <p className="text-xs text-c-muted">Met le plus de pièces possible (ordre de la liste = priorité, quantité 0 = exclue), vis valides, brut forcé.</p>
          </>
        ) : mode === 'manual' ? (
          <>
            <p className="text-xs text-c-muted">Rien n’est calculé : place les pièces, le brut et les vis toi-même. Les règles non tenues s’affichent en alerte (en rouge sur le plan).</p>
            <p className="text-sm font-semibold">Brut</p>
            <Field label="Brut libre largeur (X)" value={st?.w ?? 0} min={1} onChange={(n) => setStock({ w: n })} />
            <Field label="Brut libre hauteur (Y)" value={st?.h ?? 0} min={1} onChange={(n) => setStock({ h: n })} />
            <Field label="Brut libre X" value={st?.x ?? 0} onChange={(n) => setStock({ x: n })} />
            <Field label="Brut libre Y" value={st?.y ?? 0} onChange={(n) => setStock({ y: n })} />
            <p className="text-xs text-c-muted">Glisse le bord du brut sur le plan pour le déplacer.</p>
            {grid && (
              <>
                <p className="text-xs text-c-muted">Clique un trou de la grille pour mettre ou retirer une vis ({project.manualScrews.length} vis).</p>
                <button className="tbtn self-start" disabled={project.manualScrews.length === 0} onClick={() => onChange((p) => ({ ...p, manualScrews: [] }))}>
                  Retirer toutes les vis
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <button className="tbtn-accent self-start" disabled={busy || project.parts.length === 0} onClick={onAuto}>
              Agencer auto
            </button>
            <p className="text-xs text-c-muted">Place les quantités demandées, cherche le plus petit brut sur la grille (ou la boîte englobante sans grille).</p>
            {props}
          </>
        )}
        <ul className="text-xs text-c-muted">
          {project.parts.map((p) => (
            <li key={p.id}>
              {p.name} : {counts.get(p.id) ?? 0}
              {mode === 'quantity' || (fill && prm.fillTarget) ? ` / ${p.quantity}` : ''}
              {parkedCounts.get(p.id) ? ` (${parkedCounts.get(p.id)} hors brut)` : ''}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Agencement manuel">
        <p className="text-xs text-c-muted">Clique une pièce sur le plan pour la choisir, glisse pour la déplacer.</p>
        <div className="flex flex-wrap items-center gap-1">
          <select className="tfield" aria-label="Pièce à ajouter" value={part} onChange={(e) => setAddId(e.target.value)}>
            {project.parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            className="tbtn"
            disabled={!part}
            onClick={() => {
              const r = addInstance(project, part);
              onChange(() => r.project);
              onSelect(r.id);
            }}
          >
            Ajouter une instance
          </button>
        </div>
        {sel ? (
          <div className="flex flex-col gap-2 border-t border-c-line pt-2" aria-label="Pièce choisie">
            <p className="text-sm font-semibold">{project.parts.find((p) => p.id === sel.partId)?.name}</p>
            <div className="flex flex-wrap gap-1">
              <button className="tbtn" onClick={() => rotate(sel.id, sel.rotation - 90)}>
                −90°
              </button>
              <button className="tbtn" onClick={() => rotate(sel.id, sel.rotation + 90)}>
                +90°
              </button>
            </div>
            <Field label="Angle" unit="°" value={sel.rotation} step={1} onChange={(n) => rotate(sel.id, n)} />
            {sel.parked && <p className="text-xs text-c-muted">Hors brut : aucune règle ne s’applique. Glisse-la dans le brut pour la remettre.</p>}
            <button className="tbtn self-start" onClick={() => onChange((p) => setParked(p, sel.id, !sel.parked))}>
              {sel.parked ? 'Remettre' : 'Mettre hors brut'}
            </button>
            <div className="flex flex-wrap gap-1">
              <button className="tbtn" onClick={() => onClip(copyOf(project, sel.id))}>
                Copier
              </button>
              <button className="tbtn" disabled={!clip} onClick={() => pasteClip(clip)}>
                Coller
              </button>
              <button className="tbtn" onClick={() => pasteClip(copyOf(project, sel.id))}>
                Dupliquer
              </button>
              <button
                className="tbtn-danger"
                onClick={() => {
                  onChange((p) => removeInstance(p, sel.id));
                  onSelect(null);
                }}
              >
                Supprimer
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">
            <button className="tbtn" disabled={!clip} onClick={() => pasteClip(clip)}>
              Coller
            </button>
          </div>
        )}
      </Section>
    </div>
  );
}
