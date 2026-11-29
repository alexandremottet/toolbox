import type { CncData } from '@toolbox/cnc-core';
import { swatchUsage } from './keyState';

/** Swatches (colour + name) used by at least one bound key. */
export function PaletteLegend({ data, light }: { data: CncData; light?: boolean }) {
  const used = swatchUsage(data).filter((u) => u.codes.length > 0);
  if (used.length === 0) return null;
  const line = light ? '#b8bcc2' : 'var(--c-line)';
  return (
    <ul aria-label="Légende des couleurs" data-testid={light ? 'legend-print' : 'legend'} style={{ display: 'flex', flexWrap: 'wrap', gap: light ? '1mm 3mm' : '4px 12px', margin: light ? '2mm 0 0' : '8px 0 0', padding: 0, listStyle: 'none', fontSize: light ? '2.4mm' : 12 }}>
      {used.map(({ swatch }) => (
        <li key={swatch.id} style={{ display: 'flex', alignItems: 'center', gap: light ? '1mm' : 5 }}>
          <span aria-hidden style={{ width: light ? '3mm' : 12, height: light ? '3mm' : 12, background: swatch.color, border: `1px solid ${line}`, borderRadius: 2, display: 'inline-block' }} />
          {swatch.name}
        </li>
      ))}
    </ul>
  );
}
