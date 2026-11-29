import { fmt, type Shape, type Template } from '../../sheet/model';

const WID = 60;
const A_MAX = 30;
const B_MAX = 90;
const OX = 50;
const FOLD = 105;
const SX = 162;

/** Unfolded drilling template + 1:1 side view envelope for the gusseted L bracket under n1's overhang. */
function shapes(hole: number, aNom: number, bNom: number, t: number): Shape[] {
  const X = (u: number) => OX + u;
  const Y = (v: number) => FOLD + v;
  const S = (x: number) => SX + x;
  const s: Shape[] = [];

  s.push({ kind: 'rect', x: X(0), y: Y(-A_MAX), w: WID, h: A_MAX + B_MAX, style: 'limit' });
  s.push({ kind: 'rect', x: X(0), y: Y(-aNom), w: WID, h: aNom, style: 'part' });
  s.push({ kind: 'rect', x: X(0), y: Y(0), w: WID, h: bNom, style: 'part' });
  s.push({ kind: 'line', x1: X(-4), y1: Y(0), x2: X(WID + 4), y2: Y(0), style: 'fold' });
  s.push({ kind: 'text', x: X(WID + 5), y: Y(0) + 1, text: 'PLI (arête ext.)' });
  for (const [u, v] of [
    [15, -15],
    [45, -15],
    [15, 15],
    [45, 15],
    [15, 45],
    [45, 45],
  ] as const)
    s.push({ kind: 'hole', x: X(u), y: Y(v), d: hole });

  s.push({ kind: 'text', x: X(WID / 2), y: Y(-24), text: 'AILE HAUTE (sous n1)', anchor: 'middle' });
  s.push({ kind: 'text', x: X(WID / 2), y: Y(31), text: 'AILE VERTICALE (contre n2)', anchor: 'middle' });
  s.push({ kind: 'text', x: X(WID / 2), y: Y(B_MAX - 3), text: 'limite : bas de n2', anchor: 'middle', tone: 'limit' });
  s.push({ kind: 'text', x: X(WID / 2), y: Y(-A_MAX) - 1, text: 'limite : bord de n1', anchor: 'middle', tone: 'limit' });

  [15, 45, WID].forEach((u, i) => s.push({ kind: 'dim', axis: 'h', a: X(0), b: X(u), at: Y(-A_MAX) - 7 - 7 * i, from: Y(-A_MAX) - 1 }));
  [15, aNom].forEach((v, i) => s.push({ kind: 'dim', axis: 'v', a: Y(-v), b: Y(0), at: X(0) - 7 - 7 * i, from: X(0) }));
  s.push({ kind: 'dim', axis: 'v', a: Y(-A_MAX), b: Y(0), at: X(0) - 21, from: X(0), text: `max ${A_MAX}`, tone: 'limit' });
  [15, 45, bNom].forEach((v, i) => s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(v), at: X(0) - 7 - 7 * i, from: X(0) }));
  s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(B_MAX), at: X(0) - 28, from: X(0), text: `max ${B_MAX}`, tone: 'limit' });

  s.push({ kind: 'text', x: S(-15), y: Y(-A_MAX) - 8, text: 'Vue de profil 1:1', tone: 'bold' });
  s.push({ kind: 'rect', x: S(-15), y: Y(-30), w: 45, h: 30, style: 'profile' });
  s.push({ kind: 'text', x: S(8), y: Y(-13), text: 'n1', anchor: 'middle', tone: 'muted' });
  s.push({ kind: 'rect', x: S(-15), y: Y(0), w: 15, h: 90, style: 'profile' });
  s.push({ kind: 'text', x: S(-7.5), y: Y(70), text: 'n2', anchor: 'middle', tone: 'muted' });
  s.push({ kind: 'rect', x: S(0), y: Y(0), w: A_MAX, h: B_MAX, style: 'limit' });
  s.push({
    kind: 'path',
    style: 'part',
    d: `M${S(0)},${Y(0)} H${S(aNom)} V${Y(t)} H${S(t)} V${Y(bNom)} H${S(0)} Z`,
  });
  const gx = Math.max(t, aNom - 5);
  const gy = Math.max(t, Math.min(bNom - 15, 40));
  if (gx > t && gy > t) s.push({ kind: 'path', style: 'gusset', d: `M${S(t)},${Y(t)} H${S(gx)} L${S(t)},${Y(gy)} Z` });
  s.push({ kind: 'text', x: S(A_MAX / 2), y: Y(B_MAX - 3), text: 'zone autorisée', anchor: 'middle', tone: 'limit' });
  s.push({ kind: 'dim', axis: 'h', a: S(0), b: S(A_MAX), at: Y(B_MAX) + 8, from: Y(B_MAX) + 1, text: `max ${A_MAX}`, tone: 'limit' });
  s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(B_MAX), at: S(A_MAX) + 14, from: S(A_MAX), text: `max ${B_MAX}`, tone: 'limit' });
  s.push({ kind: 'dim', axis: 'v', a: Y(0), b: Y(t), at: S(A_MAX) + 7, from: S(aNom) });
  return s;
}

export const gabaritGoussets: Template = {
  id: 'gabarit-goussets',
  name: 'Gabarit équerre à goussets',
  description: 'Feuille à plier sur l’angle extérieur du L : position des 6 trous et encombrement maxi.',
  params: [
    { key: 'hole', label: 'Ø trous', unit: 'mm', default: 6.5, min: 3, max: 12, step: 0.1 },
    { key: 'a', label: 'Aile haute', unit: 'mm', default: 29, min: 20, max: A_MAX, step: 0.5 },
    { key: 'b', label: 'Aile verticale', unit: 'mm', default: 55, min: 50, max: B_MAX, step: 0.5 },
    { key: 't', label: 'Épaisseur', unit: 'mm', default: 6, min: 2, max: 15, step: 0.5 },
  ],
  build: (p) => [
    {
      title: 'Gabarit équerre à goussets — perçage et encombrement',
      intro: [
        "Plier sur la ligne PLI, poser sur l'angle extérieur du L, bord gauche aligné sur le chant.",
        'Épaisseur du papier négligeable (≈0,1 mm).',
      ],
      shapes: shapes(p.hole!, p.a!, p.b!, p.t!),
      notes: [
        `Gris : forme nominale (aile haute ${fmt(p.a!)}, aile verticale ${fmt(p.b!)}, largeur ${WID}, épaisseur ${fmt(p.t!)}).`,
        `Pointillés rouges : limites (bord du débord de n1 à ${A_MAX} mm, bas de n2 à ${B_MAX} mm).`,
        `6 trous Ø${fmt(p.hole!)}. Cotes depuis le PLI et le bord gauche : indépendantes de l'épaisseur.`,
        "Vue de profil : poser l'équerre fabriquée dessus, rien (goussets compris) ne doit sortir de la zone.",
        `Têtes de vis : garder ≈Ø${fmt(p.hole! + 4.5)} dégagé autour de chaque trou, côté intérieur.`,
      ],
      footer: 'Équerre à goussets n1/n2 — profilés 30 fente 8',
    },
  ],
};
