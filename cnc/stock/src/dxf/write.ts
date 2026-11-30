// Minimal DXF writer (R12, mm): closed polylines, circles, lines and texts per layer.
import type { Contour, Vec2 } from '../geometry';

export interface DxfText {
  at: Vec2;
  height: number;
  /** ASCII only: R12 readers guess the code page. */
  text: string;
}

export interface DxfLayer {
  name: string;
  /** ACI colour index (1 red, 2 yellow, 3 green, 4 cyan, 5 blue, 6 magenta, 7 white). */
  color: number;
  contours?: Contour[];
  circles?: { c: Vec2; d: number }[];
  lines?: [Vec2, Vec2][];
  texts?: DxfText[];
}

const n = (v: number): string => {
  const r = Math.round(v * 1e4) / 1e4;
  return String(Object.is(r, -0) ? 0 : r);
};

const pair = (code: number, value: string | number): string => `${code}\n${typeof value === 'number' ? n(value) : value}`;

function entities(l: DxfLayer): string[] {
  const out: string[] = [];
  const head = (type: string) => out.push(pair(0, type), pair(8, l.name));
  for (const c of l.contours ?? []) {
    if (c.length < 2) continue;
    head('POLYLINE');
    out.push(pair(66, '1'), pair(10, 0), pair(20, 0), pair(30, 0), pair(70, '1'));
    for (const p of c) out.push(pair(0, 'VERTEX'), pair(8, l.name), pair(10, p.x), pair(20, p.y), pair(30, 0));
    out.push(pair(0, 'SEQEND'), pair(8, l.name));
  }
  for (const { c, d } of l.circles ?? []) {
    head('CIRCLE');
    out.push(pair(10, c.x), pair(20, c.y), pair(30, 0), pair(40, d / 2));
  }
  for (const [a, b] of l.lines ?? []) {
    head('LINE');
    out.push(pair(10, a.x), pair(20, a.y), pair(30, 0), pair(11, b.x), pair(21, b.y), pair(31, 0));
  }
  for (const t of l.texts ?? []) {
    head('TEXT');
    out.push(pair(10, t.at.x), pair(20, t.at.y), pair(30, 0), pair(40, t.height), pair(1, t.text.replace(/[^\x20-\x7e]/g, '?')));
  }
  return out;
}

export function writeDxf(layers: DxfLayer[]): string {
  const table = layers.flatMap((l) => [pair(0, 'LAYER'), pair(2, l.name), pair(70, '0'), pair(62, String(l.color)), pair(6, 'CONTINUOUS')]);
  return [
    pair(0, 'SECTION'),
    pair(2, 'HEADER'),
    pair(9, '$ACADVER'),
    pair(1, 'AC1009'),
    pair(9, '$INSUNITS'),
    pair(70, '4'),
    pair(0, 'ENDSEC'),
    pair(0, 'SECTION'),
    pair(2, 'TABLES'),
    pair(0, 'TABLE'),
    pair(2, 'LAYER'),
    pair(70, String(layers.length)),
    ...table,
    pair(0, 'ENDTAB'),
    pair(0, 'ENDSEC'),
    pair(0, 'SECTION'),
    pair(2, 'ENTITIES'),
    ...layers.flatMap(entities),
    pair(0, 'ENDSEC'),
    pair(0, 'EOF'),
    '',
  ].join('\n');
}
