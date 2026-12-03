import { newId } from '@toolbox/cnc-core';
import { bboxOfContours, holeContours, parseDxf, partFromContours, rectanglePart } from '@toolbox/cnc-stock';
import { useState } from 'react';
import type { PartInfo, PrepPart, PrepProject } from '../../shared/data';
import { ConfirmButton, Field, Section, useToast } from '../../shared/ui';
import { readStepPlate } from './step';

interface Props {
  project: PrepProject;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
}

const UNIT_NAMES: Record<number, string> = { 1: 'pouces', 2: 'pieds', 4: 'mm', 5: 'cm', 6: 'm', 8: 'µpouces', 9: 'mils', 10: 'yards', 13: 'µm', 14: 'dm' };

function readText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsText(file);
  });
}

const baseName = (f: string): string => f.replace(/\.[^.]+$/, '');

function unitsText(u: { code: number; scale: number; known: boolean }): string {
  if (!u.known) return 'non précisées, mm supposé';
  return `${UNIT_NAMES[u.code] ?? `code ${u.code}`} (×${u.scale})`;
}

export function infoLines(info: PartInfo | undefined): string[] {
  if (!info) return [];
  const out = [`Unités DXF : ${info.units}`];
  const ig = Object.entries(info.ignored);
  if (ig.length) out.push(`Entités ignorées : ${ig.map(([k, n]) => `${k} ×${n}`).join(', ')}`);
  return out;
}

export function PartsPanel({ project, onChange }: Props) {
  const toast = useToast();
  const [len, setLen] = useState(100);
  const [wid, setWid] = useState(50);

  const addPart = (p: PrepPart) => onChange((q) => ({ ...q, parts: [...q.parts, p] }));

  const importDxf = async (file: File) => {
    try {
      const r = parseDxf(await readText(file));
      if (!r.contours.length) return toast('Aucun contour fermé dans ce DXF.');
      const id = newId();
      const sp = partFromContours(r.contours, baseName(file.name) || 'Pièce', id);
      const b = bboxOfContours(r.contours);
      addPart({ id, name: sp.name, kind: 'dxf', contours: sp.contours, quantity: 1, info: { units: unitsText(r.units), ignored: r.ignored, openChains: r.open.length }, origin: { x: b.minX, y: b.minY } });
    } catch {
      toast('DXF illisible.');
    }
  };

  const [stepBusy, setStepBusy] = useState(false);
  const importStep = async (file: File) => {
    setStepBusy(true);
    try {
      const plate = await readStepPlate(new Uint8Array(await file.arrayBuffer()));
      if (!plate) return toast('Aucune plaque plane dans ce STEP.');
      const id = newId();
      const sp = partFromContours(plate.contours, baseName(file.name) || 'Pièce', id);
      const b = bboxOfContours(plate.contours);
      const thickness = Math.round(plate.thickness * 1000) / 1000;
      const part: PrepPart = { id, name: sp.name, kind: 'step', contours: sp.contours, quantity: 1, origin: { x: b.minX, y: b.minY }, thickness };
      // First part: the stock is the plate's material, so its thickness follows.
      onChange((q) => ({ ...q, parts: [...q.parts, part], ...(q.parts.length ? {} : { params: { ...q.params, thickness } }) }));
    } catch {
      toast('STEP illisible.');
    } finally {
      setStepBusy(false);
    }
  };

  const addRect = () => {
    if (!(len > 0 && wid > 0)) return toast('Dimensions invalides.');
    const id = newId();
    const sp = rectanglePart(len, wid, `Rectangle ${len} × ${wid}`, id);
    addPart({ id, name: sp.name, kind: 'rect', contours: sp.contours, quantity: 1 });
  };

  const setPart = (id: string, fn: (p: PrepPart) => PrepPart) => onChange((q) => ({ ...q, parts: q.parts.map((p) => (p.id === id ? fn(p) : p)) }));
  const remove = (id: string) => onChange((q) => ({ ...q, parts: q.parts.filter((p) => p.id !== id), instances: q.instances.filter((i) => i.partId !== id) }));

  return (
    <div className="flex flex-col gap-3">
      <Section title="Usinage">
        <Field
          label="Ø outil (bordure)"
          value={project.params.toolDiameter}
          min={0}
          max={50}
          onChange={(n) => onChange((q) => ({ ...q, params: { ...q.params, toolDiameter: n } }))}
        />
        <p className="text-xs text-c-muted">Largeur de la fraise : bande autour de chaque pièce, marges et vis comptent depuis elle. Les bordures peuvent se superposer, pas les pièces. 0 = aucune.</p>
      </Section>
      <Section title="Importer">
        <label className="flex flex-col gap-1 text-sm">
          <span>Importer un DXF</span>
          <input
            type="file"
            accept=".dxf"
            aria-label="Importer un DXF"
            className="text-xs"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importDxf(f);
            }}
          />
        </label>
        <label className="flex flex-col gap-1 border-t border-c-line pt-2 text-sm">
          <span>Importer un STEP (plaque){stepBusy ? ' : lecture…' : ''}</span>
          <input
            type="file"
            accept=".step,.stp"
            aria-label="Importer un STEP"
            className="text-xs"
            disabled={stepBusy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importStep(f);
            }}
          />
        </label>
        <div className="flex flex-col gap-1 border-t border-c-line pt-2">
          <Field label="Longueur L" value={len} onChange={setLen} min={0.1} />
          <Field label="Largeur l" value={wid} onChange={setWid} min={0.1} />
          <button className="tbtn self-start" onClick={addRect}>
            Ajouter le rectangle
          </button>
        </div>
      </Section>
      <Section title={`Pièces (${project.parts.length})`}>
        {project.parts.length === 0 && <p className="text-c-muted">Aucune pièce.</p>}
        <ul className="flex flex-col gap-2">
          {project.parts.map((p) => {
            const b = bboxOfContours(p.contours);
            return (
              <li key={p.id} className="flex flex-col gap-1 border border-c-line p-2">
                <div className="flex items-center gap-2">
                  <input className="tfield min-w-0 flex-1" aria-label={`Nom de la pièce ${p.name}`} value={p.name} onChange={(e) => setPart(p.id, (q) => ({ ...q, name: e.target.value }))} />
                  <ConfirmButton danger className="tbtn-danger" question="Supprimer la pièce ?" onConfirm={() => remove(p.id)}>
                    ×
                  </ConfirmButton>
                </div>
                <p className="text-xs text-c-muted">
                  {(b.maxX - b.minX).toFixed(1)} × {(b.maxY - b.minY).toFixed(1)} mm, {p.contours.length} contour(s)
                </p>
                {infoLines(p.info).map((l) => (
                  <p key={l} className="text-xs text-c-muted">
                    {l}
                  </p>
                ))}
                {p.kind === 'step' && (
                  <p className="text-xs text-c-muted">
                    STEP : épaisseur {p.thickness?.toFixed(2) ?? '?'} mm, {holeContours(p.contours).length} trou(s) traversant(s)
                  </p>
                )}
                {p.info && p.info.openChains > 0 && <p className="text-xs text-c-warn">Attention : {p.info.openChains} contour(s) ouvert(s) ignoré(s).</p>}
                <Field label={`Quantité de ${p.name}`} unit="" value={p.quantity} min={0} step={1} onChange={(n) => setPart(p.id, (q) => ({ ...q, quantity: Math.max(0, Math.round(n)) }))} />
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
