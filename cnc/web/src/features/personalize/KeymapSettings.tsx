import { useEffect, useState } from 'react';
import {
  bindingFromEvent,
  comboLabel,
  defaultKeymap,
  describeAction,
  GRID_HOLE_MODE_LABEL,
  KEY_ACTIONS,
  keymapConflicts,
  newId,
  type Axis,
  type GridHoleMode,
  type KeyAction,
  type KeyActionKind,
  type KeyBinding,
} from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { setKeyCapture } from '../../shared/machine';
import { useNc } from '../../shared/nc';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { NumberInput, OptNumberInput } from '@toolbox/cnc-editor';

type Captured = Pick<KeyBinding, 'code' | 'label' | 'ctrl' | 'shift' | 'alt' | 'meta'>;

/** Capture mode: the next keydown is reported (Échap cancels), global shortcuts stay quiet meanwhile. */
function useCapture(onKey: (k: Captured) => void) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    setKeyCapture(true);
    const h = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') return setOn(false);
      const b = bindingFromEvent(e);
      if (!b) return;
      setOn(false);
      onKey(b);
    };
    window.addEventListener('keydown', h, true);
    return () => {
      window.removeEventListener('keydown', h, true);
      setTimeout(() => setKeyCapture(false), 0);
    };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return { on, start: () => setOn(true), cancel: () => setOn(false) };
}

const AXES: Axis[] = ['x', 'y', 'z'];
const LIB = '__library';
const PTS = '__pointings';

const MODS = [
  ['ctrl', 'Ctrl'],
  ['alt', 'Alt'],
  ['shift', 'Maj'],
  ['meta', 'Cmd'],
] as const;

/** Binding form; with `fixed` the physical key is given and only modifiers are chosen; with `initial` it edits that binding. */
export function AddForm({ onAdd, fixed, initial }: { onAdd: (b: KeyBinding) => void; fixed?: Pick<KeyBinding, 'code' | 'label'>; initial?: KeyBinding }) {
  const { data } = useData();
  const a0 = initial?.action;
  const [kind, setKind] = useState<KeyActionKind>(a0?.kind ?? 'jog');
  const [axis, setAxis] = useState<Axis>(a0?.kind === 'jog' ? a0.axis : 'x');
  const [dir, setDir] = useState<1 | -1>(a0?.kind === 'jog' || a0?.kind === 'step' ? a0.dir : 1);
  const axes0: Axis[] | 'ask' = a0?.kind === 'zero' || a0?.kind === 'gotoZero' ? a0.axes : ['x', 'y'];
  const [axes, setAxes] = useState<Axis[]>(axes0 === 'ask' ? ['x', 'y'] : axes0);
  const [ask, setAsk] = useState(axes0 === 'ask');
  const { files } = useNc();
  const [fileId, setFileId] = useState(a0?.kind === 'runProgram' ? (files.find((f) => f.id === a0.fileId || f.name === a0.name)?.id ?? '') : '');
  const file = files.find((f) => f.id === fileId) ?? files[0];
  const [coords, setCoords] = useState<Partial<Record<Axis, number>>>(a0?.kind === 'goto' ? a0.to : a0?.kind === 'setWork' ? a0.values : {});
  const g0 = a0?.kind === 'gridHole' ? a0 : { i: data.settings.grid.indexBase, j: data.settings.grid.indexBase, fixtureId: null, mode: 'both' as GridHoleMode };
  const [hole, setHole] = useState({ i: g0.i, j: g0.j, fixtureId: g0.fixtureId ?? '', mode: g0.mode });
  const [projectId, setProjectId] = useState(a0?.kind === 'runTemplate' ? (a0.scope === 'pointings' ? PTS : (a0.projectId ?? LIB)) : '');
  const [templateId, setTemplateId] = useState(a0?.kind === 'runTemplate' ? a0.templateId : '');
  const [confirm, setConfirm] = useState(initial?.confirm ?? false);
  const [picked, setKey] = useState<Captured | null>(initial ?? null);
  const [mods, setMods] = useState(initial ? { ctrl: initial.ctrl, alt: initial.alt, shift: initial.shift, meta: initial.meta } : { ctrl: false, alt: false, shift: false, meta: false });
  const cap = useCapture(setKey);
  const key: Captured | null = fixed ? { ...fixed, ...mods } : picked;
  const spec = KEY_ACTIONS.find((k) => k.kind === kind)!;
  const pts = projectId === PTS;
  const lib = !pts && (projectId === LIB || (projectId === '' && data.projects.length === 0));
  const project = lib || pts ? undefined : (data.projects.find((p) => p.id === projectId) ?? data.projects[0]);
  const templates = pts ? data.pointings : lib ? data.library : (project?.templates ?? []);
  const template = templates.find((t) => t.id === templateId) ?? templates[0];

  const pickKind = (k: KeyActionKind) => {
    setKind(k);
    setConfirm(KEY_ACTIONS.find((x) => x.kind === k)?.confirmDefault ?? false);
  };

  const action = ((): KeyAction | null => {
    switch (kind) {
      case 'jog':
        return { kind, axis, dir };
      case 'step':
        return { kind, dir };
      case 'zero':
      case 'gotoZero':
        if (ask) return { kind, axes: 'ask' };
        return axes.length ? { kind, axes } : null;
      case 'runProgram':
        return file ? { kind, fileId: file.id, name: file.name } : null;
      case 'goto':
        return AXES.some((a) => coords[a] !== undefined) ? { kind, to: coords } : null;
      case 'setWork':
        return AXES.some((a) => coords[a] !== undefined) ? { kind, values: coords } : null;
      case 'gridHole':
        return { kind, i: hole.i, j: hole.j, fixtureId: hole.fixtureId || null, mode: hole.mode };
      case 'runTemplate':
        if (template && pts) return { kind, projectId: null, templateId: template.id, scope: 'pointings' };
        return template && (lib || project) ? { kind, projectId: lib ? null : project!.id, templateId: template.id } : null;
      default:
        return { kind } as KeyAction;
    }
  })();
  const ready = !!key && !!action;

  return (
    <div className="flex flex-col gap-2 border border-c-line p-2" aria-label="Ajouter un raccourci">
      <div className="flex flex-wrap items-center gap-2">
        <select className="tfield" aria-label="Action" value={kind} onChange={(e) => pickKind(e.target.value as KeyActionKind)}>
          {KEY_ACTIONS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
        {kind === 'jog' && (
          <>
            <select className="tfield" aria-label="Axe" value={axis} onChange={(e) => setAxis(e.target.value as Axis)}>
              {AXES.map((a) => (
                <option key={a} value={a}>
                  {a.toUpperCase()}
                </option>
              ))}
            </select>
            <select className="tfield" aria-label="Sens" value={dir} onChange={(e) => setDir(Number(e.target.value) as 1 | -1)}>
              <option value={1}>+</option>
              <option value={-1}>−</option>
            </select>
          </>
        )}
        {kind === 'step' && (
          <select className="tfield" aria-label="Sens du pas" value={dir} onChange={(e) => setDir(Number(e.target.value) as 1 | -1)}>
            <option value={1}>Pas suivant</option>
            <option value={-1}>Pas précédent</option>
          </select>
        )}
        {(kind === 'goto' || kind === 'setWork') &&
          AXES.map((a) => (
            <label key={a} className="flex items-center gap-1 text-sm uppercase">
              {a}
              <OptNumberInput
                className="tfield w-20 text-right"
                label={`${kind === 'goto' ? 'Aller à' : 'Coordonnée'} ${a.toUpperCase()}`}
                value={coords[a]}
                step={1}
                onChange={(n) => setCoords({ ...coords, [a]: n })}
              />
            </label>
          ))}
        {kind === 'gridHole' && (
          <>
            <label className="flex items-center gap-1 text-sm">
              Trou X
              <NumberInput className="tfield w-16" label="Indice trou X" value={hole.i} step={1} onChange={(i) => setHole({ ...hole, i })} />
            </label>
            <label className="flex items-center gap-1 text-sm">
              Trou Y
              <NumberInput className="tfield w-16" label="Indice trou Y" value={hole.j} step={1} onChange={(j) => setHole({ ...hole, j })} />
            </label>
            <select className="tfield" aria-label="Équerre" value={hole.fixtureId} onChange={(e) => setHole({ ...hole, fixtureId: e.target.value })}>
              <option value="">Sans équerre</option>
              {data.settings.fixtures.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <select className="tfield" aria-label="Effet" value={hole.mode} onChange={(e) => setHole({ ...hole, mode: e.target.value as GridHoleMode })}>
              {(Object.keys(GRID_HOLE_MODE_LABEL) as GridHoleMode[]).map((m) => (
                <option key={m} value={m}>
                  {GRID_HOLE_MODE_LABEL[m]}
                </option>
              ))}
            </select>
          </>
        )}
        {kind === 'runProgram' &&
          (files.length === 0 ? (
            <span className="text-sm text-c-muted">Aucun programme importé.</span>
          ) : (
            <select className="tfield" aria-label="Programme" value={file?.id ?? ''} onChange={(e) => setFileId(e.target.value)}>
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ))}
        {(kind === 'zero' || kind === 'gotoZero') && (
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" className="accent-c-accent" checked={ask} onChange={(e) => setAsk(e.target.checked)} />
            Choisir à l’appui
          </label>
        )}
        {(kind === 'zero' || kind === 'gotoZero') &&
          !ask &&
          AXES.map((a) => (
            <label key={a} className="flex items-center gap-1 text-sm uppercase">
              <input
                type="checkbox"
                className="accent-c-accent"
                aria-label={`${kind === 'zero' ? 'Zéro' : 'Aller au zéro'} ${a.toUpperCase()}`}
                checked={axes.includes(a)}
                onChange={(e) => setAxes(AXES.filter((x) => (x === a ? e.target.checked : axes.includes(x))))}
              />
              {a}
            </label>
          ))}
        {kind === 'runTemplate' && (
          <>
            <select className="tfield" aria-label="Projet" value={pts ? PTS : lib ? LIB : (project?.id ?? '')} onChange={(e) => (setProjectId(e.target.value), setTemplateId(''))}>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value={LIB}>Bibliothèque</option>
              <option value={PTS}>Pointages</option>
            </select>
            {templates.length === 0 ? (
              <span className="text-sm text-c-muted">Aucun modèle.</span>
            ) : (
              <select className="tfield" aria-label="Modèle" value={template?.id ?? ''} onChange={(e) => setTemplateId(e.target.value)}>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {fixed ? (
          MODS.map(([m, name]) => (
            <label key={m} className="flex items-center gap-1 text-sm">
              <input type="checkbox" className="accent-c-accent" aria-label={`Modificateur ${name}`} checked={mods[m]} onChange={(e) => setMods({ ...mods, [m]: e.target.checked })} />
              {name}
            </label>
          ))
        ) : (
          <button className={cap.on ? 'tbtn-accent' : 'tbtn'} onClick={cap.on ? cap.cancel : cap.start}>
            {cap.on ? 'Appuyez sur une touche… (Échap : annuler)' : 'Assigner une touche'}
          </button>
        )}
        {key && !cap.on && <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono text-sm">{comboLabel(key)}</kbd>}
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" className="accent-c-accent" disabled={!spec.confirmAllowed} checked={spec.confirmAllowed && confirm} onChange={(e) => setConfirm(e.target.checked)} />
          Confirmation
        </label>
        <button
          className="tbtn-accent ml-auto"
          disabled={!ready}
          onClick={() => {
            if (!key || !action) return;
            onAdd({ id: initial?.id ?? newId(), ...key, action, confirm: spec.confirmAllowed && confirm });
            setKey(null);
            setMods({ ctrl: false, alt: false, shift: false, meta: false });
          }}
        >
          {initial ? 'Enregistrer' : 'Ajouter'}
        </button>
      </div>
    </div>
  );
}

function Combo({ b, onKey }: { b: KeyBinding; onKey: (k: Captured) => void }) {
  const cap = useCapture(onKey);
  return (
    <button className={`tbtn font-mono ${cap.on ? '!border-c-accent' : ''}`} aria-label={`Changer la touche ${comboLabel(b)}`} onClick={cap.on ? cap.cancel : cap.start}>
      {cap.on ? 'Appuyez…' : comboLabel(b)}
    </button>
  );
}

export function KeymapSettings() {
  const { data, update } = useData();
  const keymap = data.settings.keymap;
  const conflicts = new Set(keymapConflicts(keymap).flat());
  const setMap = (fn: (k: KeyBinding[]) => KeyBinding[]) => update((d) => ({ ...d, settings: { ...d.settings, keymap: fn(d.settings.keymap) } }));
  const patch = (id: string, p: Partial<KeyBinding>) => setMap((k) => k.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const kindSpec = (k: KeyActionKind) => KEY_ACTIONS.find((x) => x.kind === k);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0 md:col-span-2" aria-label="Clavier">
      <h2 className="panel-header -mx-3">Clavier</h2>
      <p className="text-xs text-c-muted">
        Les raccourcis agissent sur la machine depuis n’importe quel écran. Un pavé USB ou un macro pad se comporte comme un clavier : assignez simplement ses touches ici.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-c-muted">
              <th className="py-1 pr-2">Touche</th>
              <th className="pr-2">Action</th>
              <th className="pr-2">Confirmation</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {keymap.map((b) => {
              const spec = kindSpec(b.action.kind);
              const bad = conflicts.has(b.id);
              if (editing === b.id)
                return (
                  <tr key={b.id}>
                    <td colSpan={4} className="py-1">
                      <AddForm
                        initial={b}
                        onAdd={(nb) => {
                          setMap((k) => k.map((x) => (x.id === b.id ? nb : x)));
                          setEditing(null);
                        }}
                      />
                      <button className="tbtn mt-1" onClick={() => setEditing(null)}>
                        Annuler
                      </button>
                    </td>
                  </tr>
                );
              return (
                <tr key={b.id} className={`row ${bad ? 'bg-c-alarm/10' : ''}`} data-conflict={bad ? 'true' : undefined}>
                  <td className="py-1 pr-2">
                    <Combo b={b} onKey={(k) => patch(b.id, k)} />
                    {bad && <span className="ml-2 text-xs text-c-alarm">Conflit</span>}
                  </td>
                  <td className="pr-2">
                    <button className="text-left underline decoration-dotted underline-offset-2 hover:text-c-accent" aria-label={`Modifier l’action de ${comboLabel(b)}`} onClick={() => setEditing(b.id)}>
                      {describeAction(b.action, data, undefined)} ✎
                    </button>
                  </td>
                  <td className="pr-2">
                    <input
                      type="checkbox"
                      className="accent-c-accent"
                      aria-label={`Confirmation ${comboLabel(b)}`}
                      disabled={!spec?.confirmAllowed}
                      checked={b.confirm}
                      onChange={(e) => patch(b.id, { confirm: e.target.checked })}
                    />
                  </td>
                  <td className="text-right">
                    <button className="tbtn-danger" aria-label={`Supprimer le raccourci ${comboLabel(b)}`} onClick={() => setMap((k) => k.filter((x) => x.id !== b.id))}>
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {keymap.length === 0 && <p className="py-2 text-sm text-c-muted">Aucun raccourci.</p>}
      </div>
      {open ? (
        <AddForm
          onAdd={(b) => {
            setMap((k) => [...k, b]);
            setOpen(false);
          }}
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {!open && (
          <button className="tbtn" onClick={() => setOpen(true)}>
            Ajouter un raccourci
          </button>
        )}
        {open && (
          <button className="tbtn" onClick={() => setOpen(false)}>
            Fermer
          </button>
        )}
        <span className="ml-auto" />
        <ConfirmButton question="Rétablir les raccourcis par défaut ?" onConfirm={() => setMap(() => defaultKeymap())}>
          Réinitialiser
        </ConfirmButton>
      </div>
    </section>
  );
}
