import { useMemo } from 'react';
import type { CncData } from '@toolbox/cnc-core';
import { Keyboard } from './Keyboard';
import { PaletteLegend } from './PaletteLegend';
import { ActionIcon } from './icons';
import { buildStickers, fitFont } from './stickers';

export const SHEET_MM = 194;
export const GAP_MM = 2;

/** A4 sheet content (194 mm wide = A4 minus 2×8 mm margins): stickers at 1:1 in mm, then a placement overview. */
export function StickerSheet({ data, includeEmpty, testId }: { data: CncData; includeEmpty: boolean; testId?: string }) {
  const { w, h: baseH } = data.prefs.sticker;
  const stickers = useMemo(() => buildStickers(data, includeEmpty), [data, includeEmpty]);
  return (
    <div className="sticker-sheet" data-testid={testId} style={{ width: `${SHEET_MM}mm` }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${GAP_MM}mm` }}>
        {stickers.map((s) => {
          const h = baseH * s.hScale;
          const both = s.display === 'both';
          const fs = fitFont(s.lines, w, h, both ? 0.5 : 1);
          const iconMm = Math.min(w, h) * (both ? 0.45 : 0.65);
          return (
            <div
              key={s.code}
              data-testid="sticker"
              data-code={s.code}
              style={{
                position: 'relative',
                boxSizing: 'border-box',
                width: `${w}mm`,
                height: `${h}mm`,
                background: s.fill,
                color: s.fg,
                outline: '0.2mm solid #b8bcc2',
                outlineOffset: '0.4mm',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                fontFamily: 'system-ui, -apple-system, sans-serif',
              }}
            >
              <span style={{ position: 'absolute', top: '0.5mm', left: '0.7mm', fontSize: '1.7mm', lineHeight: 1, opacity: 0.75 }}>{s.legend}</span>
              {s.action && s.display !== 'text' && <ActionIcon action={s.action} size={`${iconMm}mm`} />}
              {s.lines.map((l, i) => (
                <span key={i} style={{ fontSize: `${fs}mm`, lineHeight: 1.1, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {l}
                </span>
              ))}
              {s.combos.length > 0 && (
                <span style={{ position: 'absolute', bottom: '0.5mm', left: '0.7mm', right: '0.7mm', fontSize: '1.5mm', lineHeight: 1.15, opacity: 0.85, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                  {s.combos.slice(0, 2).map((c, i) => (
                    <span key={i} style={{ display: 'block' }}>
                      {c}
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {stickers.length === 0 && <p style={{ fontSize: '3.5mm', margin: 0 }}>Aucune touche avec une action.</p>}
      <p style={{ fontSize: '2.8mm', margin: '6mm 0 2mm', color: '#444' }}>Plan de pose</p>
      <div style={{ breakInside: 'avoid' }}>
        <Keyboard data={data} light />
        <PaletteLegend data={data} light />
      </div>
    </div>
  );
}
