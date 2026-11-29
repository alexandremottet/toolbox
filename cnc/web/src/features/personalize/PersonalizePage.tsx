import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_HIGHLIGHT, swapKeys } from '@toolbox/cnc-core';
import { printPage } from '@toolbox/platform';
import { useData } from '../../shared/data';
import { setKeyCapture } from '../../shared/machine';
import { NumberInput } from '../../shared/ui/NumberInput';
import { DisplaySeg } from './DisplaySeg';
import { Keyboard } from './Keyboard';
import { PaletteLegend } from './PaletteLegend';
import { PalettePanel } from './PalettePanel';
import { KeyPanel } from './KeyPanel';
import { KeymapSettings } from './KeymapSettings';
import { StickerSheet } from './StickerSheet';
import { isBindable, KEY_BY_CODE, keyLabel, keyTitle } from './layout';

const MM_MIN = 5;
const MM_MAX = 40;
const PREVIEW_ZOOM = 0.8;

/** Identify mode: global shortcuts are suspended and each physical key press is flashed and selected. */
function useIdentify(on: boolean, onKey: (code: string) => void) {
  useEffect(() => {
    if (!on) return;
    setKeyCapture(true);
    const h = (e: KeyboardEvent) => {
      setKeyCapture(true);
      e.preventDefault();
      e.stopPropagation();
      if (KEY_BY_CODE.has(e.code)) onKey(e.code);
    };
    window.addEventListener('keydown', h, true);
    return () => {
      window.removeEventListener('keydown', h, true);
      setTimeout(() => setKeyCapture(false), 0);
    };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function PersonalizePage() {
  const { data, update } = useData();
  const [selected, setSelected] = useState<string | null>(null);
  const [identify, setIdentify] = useState(false);
  const [flash, setFlash] = useState<{ code: string; n: number } | null>(null);
  const [hl, setHl] = useState<ReadonlySet<string> | undefined>();
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const st = data.prefs.sticker;
  const def = selected ? KEY_BY_CODE.get(selected) : undefined;
  const [moving, setMoving] = useState<string | null>(null);
  const movingDef = moving ? KEY_BY_CODE.get(moving) : undefined;

  const moveKey = (from: string, to: string) => {
    const a = KEY_BY_CODE.get(from);
    const b = KEY_BY_CODE.get(to);
    setMoving(null);
    if (!a || !b || from === to || !isBindable(a) || !isBindable(b)) return;
    update((d) => swapKeys(d, { code: from, label: keyLabel(a) }, { code: to, label: keyLabel(b) }));
    setSelected(to);
  };
  const onKeyClick = (code: string) => (moving ? moveKey(moving, code) : setSelected(code));

  useIdentify(identify, (code) => {
    setSelected(code);
    setFlash((f) => ({ code, n: (f?.n ?? 0) + 1 }));
  });

  const setSticker = (patch: Partial<typeof st>) => update((d) => ({ ...d, prefs: { ...d.prefs, sticker: { ...d.prefs.sticker, ...patch } } }));
  const mm = (key: 'w' | 'h') => (n: number) => {
    if (n >= MM_MIN && n <= MM_MAX) setSticker({ [key]: n });
  };

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <section className="panel flex flex-col gap-2 p-3 pt-0 md:col-span-2" aria-label="Clavier Apple">
        <h2 className="panel-header -mx-3">Clavier Apple A1243 (AZERTY)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button className={identify ? 'tbtn-accent' : 'tbtn'} aria-pressed={identify} onClick={() => setIdentify((v) => !v)}>
            Identifier les touches
          </button>
          <span className="text-xs text-c-muted">
            {identify ? 'Appuyez sur une touche du clavier : elle est repérée ici. Les raccourcis sont suspendus.' : 'Cliquez une touche pour voir ou modifier son action et sa couleur. Glissez une touche sur une autre pour les échanger.'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Affichage des touches</span>
          <DisplaySeg label="Affichage des touches" value={data.prefs.keyDisplay} onChange={(v) => v && update((d) => ({ ...d, prefs: { ...d.prefs, keyDisplay: v } }))} />
        </div>
        {movingDef && (
          <div className="flex flex-wrap items-center gap-2 border border-c-accent px-2 py-1 text-sm" role="status">
            <span>Cliquez la touche de destination pour « {keyTitle(movingDef)} » (les deux touches sont échangées).</span>
            <button className="tbtn" onClick={() => setMoving(null)}>
              Annuler
            </button>
          </div>
        )}
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <Keyboard data={data} selected={selected} flash={flash} onSelect={onKeyClick} highlight={hl} onMove={moveKey} moving={moving} />
          </div>
        </div>
        <PaletteLegend data={data} />
      </section>

      <PalettePanel onHighlight={setHl} />

      {def ? (
        <KeyPanel key={def.code} def={def} onStartMove={() => setMoving(def.code!)} />
      ) : (
        <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Touche sélectionnée">
          <h2 className="panel-header -mx-3">Touche</h2>
          <p className="text-sm text-c-muted">Aucune touche sélectionnée.</p>
        </section>
      )}

      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Étiquettes">
        <h2 className="panel-header -mx-3">Étiquettes à imprimer</h2>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            Largeur (mm)
            <NumberInput label="Largeur étiquette (mm)" className="tfield w-20 text-right" value={st.w} min={MM_MIN} max={MM_MAX} onChange={mm('w')} />
          </label>
          <label className="flex items-center gap-1.5">
            Hauteur (mm)
            <NumberInput label="Hauteur étiquette (mm)" className="tfield w-20 text-right" value={st.h} min={MM_MIN} max={MM_MAX} onChange={mm('h')} />
          </label>
        </div>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" className="accent-c-accent" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
          Inclure les touches sans action
        </label>
        <p className="text-xs text-c-muted">Une étiquette par touche, à la couleur choisie. Format A4, échelle 1:1 : imprimez sans mise à l’échelle.</p>
        <button className="tbtn-accent self-start" onClick={() => void printPage()}>
          Imprimer les étiquettes
        </button>
      </section>

      <section className="panel flex flex-col gap-2 p-3 pt-0 md:col-span-2" aria-label="Aperçu des étiquettes">
        <h2 className="panel-header -mx-3">Aperçu</h2>
        <div className="overflow-auto bg-c-canvas p-3">
          <div className="mx-auto" style={{ width: `${210 * PREVIEW_ZOOM}mm` }}>
            <div className="sheet-paper" style={{ zoom: PREVIEW_ZOOM }} data-testid="sticker-preview">
              <StickerSheet data={data} includeEmpty={includeEmpty} />
            </div>
          </div>
        </div>
      </section>

      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Affichage">
        <h2 className="panel-header -mx-3">Affichage</h2>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>Couleur d’accent</span>
          <span className="flex items-center gap-1.5">
            <input
              type="color"
              className="h-7 w-10 cursor-pointer border border-c-line bg-c-panel2 p-0.5"
              aria-label="Couleur d’accent"
              value={data.prefs.highlight}
              onChange={(e) => update((d) => ({ ...d, prefs: { ...d.prefs, highlight: e.target.value } }))}
            />
            <button className="tbtn" onClick={() => update((d) => ({ ...d, prefs: { ...d.prefs, highlight: DEFAULT_HIGHLIGHT } }))}>
              Réinitialiser la couleur
            </button>
          </span>
        </div>
        <p className="text-xs text-c-muted">Couleur de toute l’interface : boutons principaux, onglet actif, sélection (aperçu, G-code, blocs, séquence).</p>
      </section>

      <KeymapSettings />

      {createPortal(
        <div className="print-only">
          <StickerSheet data={data} includeEmpty={includeEmpty} />
        </div>,
        document.body,
      )}
    </div>
  );
}
