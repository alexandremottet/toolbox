import { fmt, type Shape, type Template } from '../../sheet/model';

const W = 90;
const H = 120;
const ARM = 30;
const HOLES: [number, number][] = [
  [15, 15],
  [45, 15],
  [75, 15],
  [15, 45],
  [15, 75],
  [15, 105],
];
const OX = 70;
const OY = 85;

/** Flat Γ plate bridging n1 (30 × 90) stacked on n2 (60 × 90), on the 120 mm flush face. */
function plateShapes(mirror: boolean, holeDia: number, r: number): Shape[] {
  const X = (u: number) => OX + (mirror ? W - u : u);
  const Y = (v: number) => OY + v;
  const s: Shape[] = [];

  const corner = r > 0 ? `L${X(ARM + r)},${Y(ARM)} A${r},${r} 0 0 ${mirror ? 1 : 0} ${X(ARM)},${Y(ARM + r)}` : `L${X(ARM)},${Y(ARM)}`;
  s.push({
    kind: 'path',
    style: 'part',
    d: `M${X(0)},${Y(0)} L${X(W)},${Y(0)} L${X(W)},${Y(ARM)} ${corner} L${X(ARM)},${Y(H)} L${X(0)},${Y(H)} Z`,
  });
  for (const [u, v] of HOLES) s.push({ kind: 'hole', x: X(u), y: Y(v), d: holeDia });

  [15, 45, 75, W].forEach((u, i) => s.push({ kind: 'dim', axis: 'h', a: X(0), b: X(u), at: Y(0) - 7 - 7 * i, from: Y(0) - 1 }));
  const side = (k: number) => (mirror ? X(0) + 7 + 7 * k : X(0) - 7 - 7 * k);
  [15, 45, 75, 105, H].forEach((v, i) => s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(v), at: side(i), from: X(0) }));
  const far = (k: number) => (mirror ? X(W) - 7 - 7 * k : X(W) + 7 + 7 * k);
  s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(15), at: far(0), from: X(W) });
  s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(ARM), at: far(1), from: X(W) });
  s.push({ kind: 'dim', axis: 'h', a: X(0), b: X(15), at: Y(H) + 8, from: Y(H) + 1 });
  s.push({ kind: 'dim', axis: 'h', a: X(0), b: X(ARM), at: Y(H) + 15, from: Y(H) + 1 });

  if (r > 0) {
    const k = r * (1 - Math.SQRT1_2);
    const fx = X(ARM + k);
    const fy = Y(ARM + k);
    s.push({ kind: 'leader', x1: fx, y1: fy, x2: fx + (mirror ? -12 : 12), y2: fy + 12, text: `R${fmt(r)}` });
  }

  s.push({ kind: 'text', x: (X(ARM) + X(W)) / 2, y: Y(24), text: 'rainure n1', anchor: 'middle', tone: 'muted' });
  s.push({ kind: 'line', x1: X(0), y1: Y(ARM), x2: X(ARM), y2: Y(ARM), style: 'joint' });
  s.push({ kind: 'text', x: X(15), y: Y(ARM) - 1, text: 'n1', anchor: 'middle', tone: 'muted' });
  s.push({ kind: 'text', x: X(15), y: Y(ARM) + 4, text: 'n2', anchor: 'middle', tone: 'muted' });
  return s;
}

function plate(mirror: boolean): Template {
  return {
    id: mirror ? 'equerre-plate-sym' : 'equerre-plate',
    name: mirror ? 'Équerre plate (symétrique)' : 'Équerre plate',
    description: 'Plaque Γ 90 × 120, 6 trous, sur la face 120 de n1 + n2 (profilés 30, fente 8).',
    params: [
      { key: 'hole', label: 'Ø trous', unit: 'mm', default: 6.5, min: 3, max: 12, step: 0.1 },
      { key: 'r', label: 'Congé intérieur', unit: 'mm', default: 5, min: 0, max: 20, step: 0.5 },
    ],
    build: (p) => [
      {
        title: mirror ? 'Équerre plate SYMÉTRIQUE — bras horizontal à GAUCHE' : 'Équerre plate — bras horizontal à DROITE',
        intro: ['Vue côté face lisse (côté tête de vis). Cotes en mm, depuis le bord haut et le bord extérieur du bras vertical.'],
        shapes: plateShapes(mirror, p.hole!, p.r!),
        notes: [
          `6 trous Ø${fmt(p.hole!)}. Pointer chaque centre avant perçage.`,
          p.r! > 0 ? `Congé intérieur R${fmt(p.r!)} : percer Ø${fmt(2 * p.r!)} au coin, puis scier jusqu'au trou.` : 'Angle intérieur vif.',
          'Bras vertical : 1 trou dans n1, 3 trous dans n2. Bras horizontal : rainure de n1.',
        ],
        footer: 'Équerre plate n1/n2 — profilés 30 fente 8',
      },
    ],
  };
}

export const equerrePlate = plate(false);
export const equerrePlateSym = plate(true);
