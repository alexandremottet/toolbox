import { type Contour, type Rect, placedContours } from '@toolbox/cnc-stock';
import type { SharedMode } from '@toolbox/cnc-stock';
import { useMemo, useState } from 'react';
import { useData, type PrepProject } from '../../shared/data';
import { applyShared, compareProjects, jobOf, paramsDiff, sameGauge, sharedFor } from '../../shared/prep';
import { ConfirmButton, Section, useToast } from '../../shared/ui';

interface Props {
  a: PrepProject;
  b: PrepProject;
  onBack: () => void;
}

const path = (cs: Contour[]): string => cs.map((c) => `M${c.map((p) => `${+p.x.toFixed(3)} ${+p.y.toFixed(3)}`).join('L')}Z`).join('');
const yes = (v: boolean | null): string => (v === null ? '—' : v ? 'oui' : 'non');
const rectText = (r: Rect | null): string => (r ? `${+r.w.toFixed(1)} × ${+r.h.toFixed(1)} en (${+r.x.toFixed(1)}, ${+r.y.toFixed(1)})` : 'aucun');
const INK_A = 'var(--c-accent)';
const INK_B = 'var(--c-run)';

/** Both jobs on one grid: A and B tints, both stocks, screws common / only A / only B. */
function Overlay({ a, b, head }: { a: PrepProject; b: PrepProject; head: number }) {
  const ja = useMemo(() => jobOf(a), [a]);
  const jb = useMemo(() => jobOf(b), [b]);
  const c = useMemo(() => compareProjects(a, b), [a, b]);
  const all = [ja.stock, jb.stock].filter((r): r is Rect => !!r);
  if (!all.length) return <p className="p-3 text-c-muted">Aucun brut à afficher.</p>;
  const x0 = Math.min(0, ...all.map((r) => r.x)) - 30;
  const y0 = Math.min(0, ...all.map((r) => r.y)) - 30;
  const x1 = Math.max(...all.map((r) => r.x + r.w)) + 30;
  const y1 = Math.max(...all.map((r) => r.y + r.h)) + 30;
  const p = a.params.pitch;
  const dots: [number, number][] = [];
  for (let i = Math.ceil(x0 / p); i <= Math.floor(x1 / p); i++) for (let j = Math.ceil(y0 / p); j <= Math.floor(y1 / p); j++) dots.push([i * p, j * p]);
  const r = head / 2;
  return (
    <svg viewBox={`${x0} ${-y1} ${x1 - x0} ${y1 - y0}`} className="h-full max-h-[60vh] w-full bg-c-canvas" role="img" aria-label="Superposition des deux projets">
      <g transform="scale(1 -1)">
        {dots.map(([x, y]) => (
          <circle key={`${x},${y}`} cx={x} cy={y} r={1.2} fill="var(--c-dot)" />
        ))}
        {ja.stock && <rect x={ja.stock.x} y={ja.stock.y} width={ja.stock.w} height={ja.stock.h} fill="none" stroke={INK_A} strokeWidth={1.5} vectorEffect="non-scaling-stroke" data-testid="stock-a" />}
        {jb.stock && <rect x={jb.stock.x} y={jb.stock.y} width={jb.stock.w} height={jb.stock.h} fill="none" stroke={INK_B} strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" data-testid="stock-b" />}
        {ja.instances.map((i, k) => (
          <path key={`a${k}`} d={path(placedContours(i))} fillRule="evenodd" fill={INK_A} fillOpacity={0.18} stroke={INK_A} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {jb.instances.map((i, k) => (
          <path key={`b${k}`} d={path(placedContours(i))} fillRule="evenodd" fill={INK_B} fillOpacity={0.18} stroke={INK_B} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {c.common.map((s) => (
          <circle key={`c${s.i},${s.j}`} cx={s.x} cy={s.y} r={r} fill="var(--c-fg)" fillOpacity={0.5} stroke="var(--c-fg)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" data-kind="common" />
        ))}
        {c.onlyA.map((s) => (
          <circle key={`oa${s.i},${s.j}`} cx={s.x} cy={s.y} r={r} fill={INK_A} fillOpacity={0.5} stroke={INK_A} strokeWidth={1.5} vectorEffect="non-scaling-stroke" data-kind="onlyA" />
        ))}
        {c.onlyB.map((s) => (
          <circle key={`ob${s.i},${s.j}`} cx={s.x} cy={s.y} r={r} fill={INK_B} fillOpacity={0.5} stroke={INK_B} strokeWidth={1.5} vectorEffect="non-scaling-stroke" data-kind="onlyB" />
        ))}
        <circle cx={0} cy={0} r={4} fill="none" stroke="var(--c-alarm)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

function Legend() {
  const item = (color: string, label: string) => (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block h-3 w-3" style={{ background: color, opacity: 0.7 }} />
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-3 p-2 text-xs" aria-label="Légende">
      {item(INK_A, 'Projet A')}
      {item(INK_B, 'Projet B')}
      {item('var(--c-fg)', 'Vis communes')}
    </div>
  );
}

export function ComparePage({ a, b, onBack }: Props) {
  const { patch } = useData();
  const toast = useToast();
  const [mode, setMode] = useState<SharedMode>('used');
  const [program, setProgram] = useState(true);
  const c = useMemo(() => compareProjects(a, b), [a, b]);
  const diffs = useMemo(() => paramsDiff(a, b), [a, b]);
  const ja = useMemo(() => jobOf(a), [a]);
  const jb = useMemo(() => jobOf(b), [b]);
  const aligned = c.compatible && !!c.sameSize && !!c.samePosition;
  const shared = useMemo(() => (aligned ? sharedFor(a, b, mode) : null), [aligned, a, b, mode]);
  const crossA = c.holes.filter((h) => h.usedB && !h.validA).length;
  const crossB = c.holes.filter((h) => h.usedA && !h.validB).length;

  const apply = () => {
    if (!shared?.ok) return;
    const [na, nb] = applyShared(a, b, shared.screws, program);
    patch(a.id, () => na);
    patch(b.id, () => nb);
    toast(`Perçage commun appliqué : ${shared.screws.length} vis.`);
  };

  const row = (label: string, va: string, vb: string, same?: string) => (
    <tr className="border-t border-c-line">
      <th className="p-1 text-left font-normal">{label}</th>
      <td className="p-1">{va}</td>
      <td className="p-1">{vb}</td>
      <td className="p-1">{same ?? ''}</td>
    </tr>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <button className="tbtn" onClick={onBack}>
          ← Projets
        </button>
        <h2 className="text-lg font-semibold">
          Comparer <span style={{ color: INK_A }}>{a.name}</span> et <span style={{ color: INK_B }}>{b.name}</span>
        </h2>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="panel min-h-72 overflow-hidden">
          <Overlay a={a} b={b} head={a.params.headDiameter} />
          <Legend />
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-auto">
          <Section title="Résumé">
            <table className="w-full text-sm" aria-label="Comparaison">
              <thead>
                <tr>
                  <th />
                  <th className="p-1 text-left">A</th>
                  <th className="p-1 text-left">B</th>
                  <th className="p-1 text-left">Pareil ?</th>
                </tr>
              </thead>
              <tbody>
                {row('Brut', rectText(ja.stock), rectText(jb.stock))}
                {row('Taille du brut', '', '', yes(c.sameSize))}
                {row('Position du brut', '', '', yes(c.samePosition))}
                {row('Patron', '', '', yes(sameGauge(a, b, c)))}
                {row('Vis', String(ja.screws.length), String(jb.screws.length))}
                {row('Vis communes', '', '', String(c.common.length))}
                {row('Vis seulement A / B', String(c.onlyA.length), String(c.onlyB.length))}
                {row('Trous valides pour les deux', '', '', String(c.validBoth.length))}
              </tbody>
            </table>
            <ul className="flex flex-col gap-1 text-xs" aria-label="Alertes">
              {c.notes.map((n) => (
                <li key={n} className="text-c-warn">
                  {n}
                </li>
              ))}
              {crossA > 0 && <li className="text-c-warn">{crossA} vis de B ne vont pas sur A (dans une pièce ou trop près).</li>}
              {crossB > 0 && <li className="text-c-warn">{crossB} vis de A ne vont pas sur B (dans une pièce ou trop près).</li>}
            </ul>
          </Section>
          <Section title="Paramètres">
            {diffs.length === 0 ? (
              <p className="text-sm" data-testid="same-params">
                Mêmes paramètres.
              </p>
            ) : (
              <table className="w-full text-sm" aria-label="Paramètres différents">
                <tbody>{diffs.map((d) => row(d.label, d.a, d.b))}</tbody>
              </table>
            )}
          </Section>
          <Section title="Même perçage">
            {!aligned ? (
              <p className="text-sm text-c-warn" data-testid="not-aligned">
                Les bruts n’ont pas la même taille ou la même position : pas de perçage commun. Aligner les bruts dans chaque projet.
              </p>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="shared-mode" checked={mode === 'used'} onChange={() => setMode('used')} />
                  Vis utilisées, valides pour les deux
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="shared-mode" checked={mode === 'all'} onChange={() => setMode('all')} />
                  Toutes les vis valides pour les deux
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={program} onChange={(e) => setProgram(e.target.checked)} />
                  Programme de pointage commun
                </label>
                {shared && (
                  <>
                    <p className="text-sm" data-testid="shared-count">
                      {shared.notes.join(' ')}
                    </p>
                    {[...shared.violationsA.map((v) => `A : ${v.message}`), ...shared.violationsB.map((v) => `B : ${v.message}`)].map((m) => (
                      <p key={m} className="text-xs text-c-alarm">
                        {m}
                      </p>
                    ))}
                    <ConfirmButton className="tbtn-accent self-start" disabled={!shared.ok} question="Remplacer les vis des deux projets ?" onConfirm={apply}>
                      Appliquer aux deux projets
                    </ConfirmButton>
                  </>
                )}
              </>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
