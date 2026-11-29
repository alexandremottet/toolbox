import { useMemo, useState, type DragEvent } from 'react';
import type { CncData } from '@toolbox/cnc-core';
import { isBindable, KBD_H, KBD_W, KEYS, keyTitle } from './layout';
import { ActionIcon } from './icons';
import { bindingLines, contrastText, keyFace, resolveFill, keyInfos } from './keyState';

interface Props {
  data: CncData;
  selected?: string | null;
  flash?: { code: string; n: number } | null;
  onSelect?: (code: string) => void;
  /** Static light palette for print. */
  light?: boolean;
  /** Key codes outlined (palette row hover). */
  highlight?: ReadonlySet<string>;
  /** Drag a bound key onto another key to swap them. */
  onMove?: (from: string, to: string) => void;
  /** Key being moved (dimmed). */
  moving?: string | null;
}

const DRAG_TYPE = 'application/x-cnc-key';

const bigSize = (len: number) => (len <= 3 ? 1.7 : len <= 6 ? 1.2 : 0.9);
const U = 100 / KBD_W;

/** Scaled drawing of the A1243 keyboard; bound keys show their action on their colour. */
export function Keyboard({ data, selected, flash, onSelect, light, highlight, onMove, moving }: Props) {
  const infos = useMemo(() => keyInfos(data.settings.keymap), [data.settings.keymap]);
  const [drag, setDrag] = useState<{ from: string; over: string | null } | null>(null);
  const dnd = (code: string, bindable: boolean, bound: boolean) =>
    !onMove || !bindable
      ? {}
      : {
          draggable: bound,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(DRAG_TYPE, code);
            e.dataTransfer.effectAllowed = 'move';
            setDrag({ from: code, over: null });
          },
          onDragEnd: () => setDrag(null),
          onDragOver: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (drag && drag.over !== code) setDrag({ ...drag, over: code });
          },
          onDragLeave: () => drag?.over === code && setDrag({ ...drag, over: null }),
          onDrop: (e: DragEvent) => {
            const from = e.dataTransfer.getData(DRAG_TYPE);
            e.preventDefault();
            setDrag(null);
            if (from && from !== code) onMove(from, code);
          },
        };
  return (
    <div className="kbd" data-light={light ? 'true' : undefined} style={{ aspectRatio: `${KBD_W} / ${KBD_H}` }} {...(light ? { 'aria-hidden': true } : { role: 'group', 'aria-label': 'Clavier Apple A1243 AZERTY' })}>
      {KEYS.map((d, i) => {
        const pos = { left: `${(d.x / KBD_W) * 100}%`, top: `${(d.y / KBD_H) * 100}%`, width: `${(d.w / KBD_W) * 100}%`, height: `${(d.h / KBD_H) * 100}%` };
        if (!d.code)
          return (
            <div key={i} className="kkey" style={pos} aria-hidden>
              <span className="kcap kcap-inert">
                <span className="klegend">{d.legend}</span>
              </span>
            </div>
          );
        const info = infos.get(d.code);
        const fill = info ? resolveFill(data, d.code, info.primary.action).color : undefined;
        const fg = fill ? contrastText(fill) : undefined;
        const face = info ? keyFace(d.code, data, info) : null;
        const label = face?.text ?? '';
        const both = face?.display === 'both';
        const iconCqw = Math.min(d.w, d.h) * U * (both ? 0.46 : 0.62);
        const tip = [`${keyTitle(d)} (${d.code})`, ...(info ? bindingLines([info.primary, ...info.others], data) : [])].join('\n');
        const Tag = light ? 'div' : 'button';
        return (
          <Tag
            key={d.code}
            {...(light ? {} : dnd(d.code, isBindable(d), !!info))}
            {...(light ? {} : { type: 'button' as const, onClick: () => onSelect?.(d.code!), 'data-testid': `key-${d.code}`, 'aria-label': `Touche ${keyTitle(d)} (${d.code})${info ? ` : ${label}` : ''}` })}
            className="kkey"
            style={pos}
            title={tip}
            data-bound={info ? 'true' : undefined}
            data-color={fill}
            data-conflict={info?.conflict ? 'true' : undefined}
            data-hl={highlight?.has(d.code) ? 'true' : undefined}
            data-selected={selected === d.code ? 'true' : undefined}
            data-drop={drag && drag.over === d.code && drag.from !== d.code ? 'true' : undefined}
            data-moving={(drag?.from ?? moving) === d.code ? 'true' : undefined}
          >
            <span className="kcap" style={fill ? { background: fill, color: fg, borderColor: 'transparent' } : undefined}>
              {info ? (
                <>
                  {/* With an icon the key's place identifies it; the corner legend would overlap. */}
                  {d.h >= 1 && face!.display === 'text' && <span className="klegend klegend-corner">{d.legend}</span>}
                  {face!.display !== 'text' && <ActionIcon action={face!.action} className="kicon" size={iconCqw} />}
                  {face!.display !== 'icon' && (
                    <span className="klabel" style={{ fontSize: `${both ? Math.max(0.75, bigSize([...label].length) * 0.55) : bigSize([...label].length)}cqw` }}>
                      {label}
                    </span>
                  )}
                  {info.others.length > 0 && <span className="kbadge">+{info.others.length}</span>}
                </>
              ) : (
                <span className="klegend">{d.legend}</span>
              )}
              {flash?.code === d.code && <span key={flash.n} className="kflash" />}
            </span>
          </Tag>
        );
      })}
    </div>
  );
}
