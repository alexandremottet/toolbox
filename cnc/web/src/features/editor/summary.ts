import type { GraphNode } from '@toolbox/cnc-core';

/** Short key params shown on a block. */
export function summarize(n: Pick<GraphNode, 'type' | 'data'>): string {
  const d = n.data as Record<string, any>;
  switch (n.type) {
    case 'start':
      return `Z sécurité ${d.safeZ} mm${d.comment ? ` · ${d.comment}` : ''}`;
    case 'holeGrid':
      return `${d.countX}×${d.countY} · pas ${d.pitchX}×${d.pitchY} · ${d.selection}`;
    case 'points':
      return `${d.points.length} point${d.points.length > 1 ? 's' : ''}`;
    case 'drill':
      return `${d.label || 'Perçage'} · prof. ${d.depth} mm · F${d.feed}${typeof d.peck === 'string' || d.peck > 0 ? ` · débourrage ${d.peck}` : ''}`;
    case 'spindle':
      return d.on ? `M3 · ${d.rpm} tr/min` : 'M5 · arrêt';
    case 'pause':
      return d.message || 'M0';
    case 'probeZ':
      return 'G38.2';
    case 'move':
      return (['x', 'y', 'z'] as const).map((a) => `${a.toUpperCase()}${d[a] ?? '·'}`).join(' ');
  }
}
