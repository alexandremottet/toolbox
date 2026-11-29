import { useState } from 'react';
import { autoSwatchId, comboLabel, describeAction, keyActionSpec, shortActionLabel, type KeyBinding, type KeyDisplay } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { AddForm } from './KeymapSettings';
import { DisplaySeg } from './DisplaySeg';
import { ActionIcon, ICON_GALLERY } from './icons';
import { keyInfos, NEUTRAL_BOUND, resolveFill } from './keyState';
import { isBindable, keyLabel, keyTitle, type KeyDef } from './layout';

/** Side panel of the selected physical key: its bindings, a form to add one, its sticker colour. */
export function KeyPanel({ def, onStartMove }: { def: KeyDef; onStartMove?: () => void }) {
  const { data, update } = useData();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const code = def.code!;
  const own = data.settings.keymap.filter((b) => b.code === code);
  const setMap = (fn: (k: KeyBinding[]) => KeyBinding[]) => update((d) => ({ ...d, settings: { ...d.settings, keymap: fn(d.settings.keymap) } }));
  const setColor = (c: string | null) =>
    update((d) => {
      const { [code]: _old, ...rest } = d.prefs.keyColors;
      return { ...d, prefs: { ...d.prefs, keyColors: c ? { ...rest, [code]: c } : rest } };
    });
  const setSwatch = (id: string | null) =>
    update((d) => {
      const { [code]: _s, ...ks } = d.prefs.keySwatch;
      const { [code]: _c, ...kc } = d.prefs.keyColors;
      return { ...d, prefs: { ...d.prefs, keyColors: kc, keySwatch: id ? { ...ks, [code]: id } : ks } };
    });
  const pickCustom = (c: string) =>
    update((d) => {
      const { [code]: _s, ...ks } = d.prefs.keySwatch;
      return { ...d, prefs: { ...d.prefs, keySwatch: ks, keyColors: { ...d.prefs.keyColors, [code]: c } } };
    });
  const setLabel = (patch: { text?: string; display?: KeyDisplay | undefined }) =>
    update((d) => {
      const { [code]: old, ...rest } = d.prefs.keyLabels;
      const next = { ...old, ...patch };
      if (!next.text) delete next.text;
      if (!next.display) delete next.display;
      return { ...d, prefs: { ...d.prefs, keyLabels: next.text || next.display ? { ...rest, [code]: next } : rest } };
    });
  const primary = keyInfos(data.settings.keymap).get(code)?.primary;
  const label = data.prefs.keyLabels[code];

  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Touche sélectionnée">
      <h2 className="panel-header -mx-3 normal-case">
        Touche {keyTitle(def)} ({code})
      </h2>
      {own.length === 0 ? (
        <p className="text-sm text-c-muted">Aucune action sur cette touche.</p>
      ) : (
        <ul className="flex flex-col">
          {own.map((b) =>
            editing === b.id ? (
              <li key={b.id} className="flex flex-col gap-1 py-1">
                <AddForm
                  fixed={{ code, label: b.label }}
                  initial={b}
                  onAdd={(nb) => {
                    setMap((k) => k.map((x) => (x.id === b.id ? nb : x)));
                    setEditing(null);
                  }}
                />
                <button className="tbtn self-start" onClick={() => setEditing(null)}>
                  Annuler
                </button>
              </li>
            ) : (
            <li key={b.id} className="row flex items-center gap-2 py-1 text-sm">
              <kbd className="border border-c-line bg-c-raised px-1.5 py-0.5 font-mono text-xs">{comboLabel(b)}</kbd>
              <button className="min-w-0 flex-1 truncate text-left underline decoration-dotted underline-offset-2 hover:text-c-accent" title="Modifier l’action" onClick={() => setEditing(b.id)}>
                {describeAction(b.action, data)}
              </button>
              <label className="flex items-center gap-1 text-xs text-c-muted">
                <input
                  type="checkbox"
                  className="accent-c-accent"
                  aria-label={`Confirmer ${comboLabel(b)} (touche)`}
                  disabled={!keyActionSpec(b.action.kind).confirmAllowed}
                  checked={b.confirm}
                  onChange={(e) => setMap((k) => k.map((x) => (x.id === b.id ? { ...x, confirm: e.target.checked } : x)))}
                />
                conf.
              </label>
              <button className="tbtn" aria-label={`Modifier ${comboLabel(b)}`} onClick={() => setEditing(b.id)}>
                Modifier
              </button>
              <button className="tbtn-danger" aria-label={`Retirer ${comboLabel(b)} de cette touche`} onClick={() => setMap((k) => k.filter((x) => x.id !== b.id))}>
                ×
              </button>
            </li>
            ),
          )}
        </ul>
      )}
      {own.length > 0 && onStartMove && (
        <button className="tbtn self-start" onClick={onStartMove} title="Ou glissez la touche sur le clavier">
          Déplacer vers une autre touche…
        </button>
      )}
      {!isBindable(def) ? (
        <p className="text-xs text-c-muted">Touche modificatrice : elle ne peut pas porter d’action seule.</p>
      ) : open ? (
        <>
          <AddForm
            key={code}
            fixed={{ code, label: keyLabel(def) }}
            onAdd={(b) => {
              setMap((k) => [...k, b]);
              setOpen(false);
            }}
          />
          <ul className="flex flex-wrap gap-1" aria-label="Icônes des actions">
            {ICON_GALLERY.map((g) => (
              <li key={g.label} title={g.label} className="flex h-9 w-9 items-center justify-center border border-c-line p-1.5 text-c-fg">
                <ActionIcon action={g.action} className="h-full w-full" />
              </li>
            ))}
          </ul>
          <button className="tbtn self-start" onClick={() => setOpen(false)}>
            Fermer
          </button>
        </>
      ) : (
        <button className="tbtn self-start" onClick={() => setOpen(true)}>
          Ajouter une action sur cette touche
        </button>
      )}
      {primary && (
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex flex-wrap items-center gap-2">
            <span>Texte de la touche</span>
            <input
              className="tfield w-40"
              aria-label="Texte de la touche"
              maxLength={16}
              placeholder={shortActionLabel(primary.action, data)}
              value={label?.text ?? ''}
              onChange={(e) => setLabel({ text: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span>Affichage</span>
            <DisplaySeg label="Affichage de la touche" inherit value={label?.display} onChange={(v) => setLabel({ display: v })} />
          </div>
        </div>
      )}
      <ColorChooser code={code} primary={primary} onSwatch={setSwatch} onCustom={pickCustom} />
    </section>
  );
}

const chip = 'flex items-center gap-1.5 border border-c-line bg-c-panel2 px-2 py-1 text-xs aria-[pressed=true]:border-c-accent aria-[pressed=true]:font-semibold';

function ColorChooser({ code, primary, onSwatch, onCustom }: { code: string; primary: KeyBinding | undefined; onSwatch: (id: string | null) => void; onCustom: (c: string) => void }) {
  const { data } = useData();
  const { palette, keySwatch, keyColors } = data.prefs;
  const action = primary?.action;
  const fill = resolveFill(data, code, action);
  const autoSw = action ? palette.find((s) => s.id === autoSwatchId(action)) : undefined;
  const custom = fill.source.kind === 'custom';
  const explicit = !custom && palette.some((s) => s.id === keySwatch[code]);
  const square = (c: string) => <span aria-hidden className="inline-block h-3 w-3 border border-c-line" style={{ background: c }} />;
  const text =
    fill.source.kind === 'custom'
      ? 'personnalisée'
      : fill.source.kind === 'swatch'
        ? `${fill.source.swatch.name} (${fill.source.auto ? 'auto' : 'choisie'})`
        : 'aucune';
  return (
    <div className="flex flex-col gap-1.5 text-sm" role="group" aria-label="Couleur de la touche">
      <span>Couleur</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={chip} aria-pressed={!custom && !explicit} onClick={() => onSwatch(null)}>
          {square(autoSw?.color ?? NEUTRAL_BOUND)}
          Auto{autoSw ? ` (${autoSw.name})` : ''}
        </button>
        {palette.map((s) => (
          <button key={s.id} type="button" className={chip} aria-pressed={explicit && keySwatch[code] === s.id} onClick={() => onSwatch(s.id)}>
            {square(s.color)}
            {s.name}
          </button>
        ))}
        <span className={`${chip} cursor-pointer`} aria-pressed={custom} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.click()}>
          <input
            type="color"
            className="h-4 w-5 cursor-pointer border border-c-line bg-c-panel2 p-0"
            aria-label="Couleur personnalisée"
            value={keyColors[code] ?? fill.color}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onCustom(e.target.value)}
          />
          Personnalisée
        </span>
      </div>
      <p className="text-xs text-c-muted">Couleur : {text}</p>
    </div>
  );
}
