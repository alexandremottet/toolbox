import { useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeGcode,
  compile,
  describeResponse,
  gridHomeMissing,
  jobCornerOffset,
  isCriticalAlarm,
  jobProgramLine,
  limitAxes,
  teachGridOrigin,
  paramValues,
  segmentsDone,
  workOriginFromGrid,
  formatNumber,
  type CncData,
  type Template,
  type TemplateParam,
  type Axis,
} from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { useLink } from '../../shared/link';
import { isHeld, runBlocker, useMachine, useRunAction } from '../../shared/machine';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { MachineOptionRows } from '../../shared/ui/MachineOptionRows';
import { IssueList, formatDuration, toolsLabel, toolsOf, useNc, useNcProgram, type NcFile } from '../../shared/nc';
import { NcViewer } from '../../shared/viewer';
import { ResumePanel } from './ResumePanel';
import { NumberInput, OptNumberInput } from '@toolbox/cnc-editor';

export interface JobChoice {
  key: string;
  /** Option group (project name or Bibliothèque). */
  group: string;
  label: string;
  template?: Template;
  /** Imported G-code file, run as is. */
  nc?: NcFile;
  /** Project whose machine options apply; none for the library, the pointings and .nc files. */
  projectId?: string;
}

const NO_PARAMS: TemplateParam[] = [];
const fmt = (n: number) => n.toFixed(3);
const bigBtn = 'tbtn !h-14 !w-14 justify-center !px-0 text-base font-mono';

function Connection() {
  const m = useMachine();
  const link = useLink();
  const { data } = useData();
  const [port, setPort] = useState('');
  const chosen = port || m.ports[0]?.name || '';
  const [permError, setPermError] = useState('');
  const authorize = () => {
    setPermError('');
    link.requestPort?.().catch((e: Error) => {
      if (e?.name !== 'NotFoundError') setPermError(e?.message ?? 'Autorisation impossible');
    });
  };
  return (
    <section className="panel flex flex-wrap items-center gap-2 p-2" aria-label="Connexion">
      {!m.up && (
        <p role="alert" className="w-full border border-c-alarm bg-c-alarm/10 px-2 py-1 text-sm text-c-alarm">
          Connexion perdue — reconnexion en cours…
        </p>
      )}
      {m.connected ? (
        <>
          <span className="text-sm">Connecté à {m.port}</span>
          <button className="tbtn ml-auto" disabled={!m.up} onClick={() => m.send({ t: 'disconnect' })}>
            Déconnecter
          </button>
        </>
      ) : (
        <>
          <select className="tfield min-w-0 flex-1" aria-label="Port série" value={chosen} onChange={(e) => setPort(e.target.value)}>
            {m.ports.length === 0 && <option value="">Aucun port</option>}
            {m.ports.map((p) => (
              <option key={p.name} value={p.name}>
                {p.label || p.name}
              </option>
            ))}
          </select>
          <button className="tbtn" disabled={!m.up} onClick={() => m.send({ t: 'ports' })}>
            Actualiser
          </button>
          {link.requestPort && (
            <button className="tbtn" onClick={authorize}>
              Autoriser un port USB…
            </button>
          )}
          <button className="tbtn-accent" disabled={!m.up || !chosen} onClick={() => m.send({ t: 'connect', port: chosen, baud: data.settings.baud })}>
            Connecter
          </button>
          {(m.error || permError) && <p className="w-full text-sm text-c-alarm">{m.error || permError}</p>}
        </>
      )}
      {link.kind === 'webserial' && (
        <p className="w-full text-xs text-c-muted">
          Liaison USB directe depuis le navigateur : le programme s’exécute dans cet onglet. Gardez-le ouvert et au premier plan pendant l’usinage.
        </p>
      )}
    </section>
  );
}

/** WPos of one axis; clicked, it becomes a field whose value is set as the current work coordinate (G10 L20). */
function WposValue({ axis, value, canSet, onSet }: { axis: Axis; value: number; canSet: boolean; onSet: (n: number) => void }) {
  const [edit, setEdit] = useState<string | null>(null);
  if (edit === null) {
    return (
      <button
        className="text-right text-4xl leading-tight hover:underline disabled:hover:no-underline"
        disabled={!canSet}
        title={canSet ? `Définir la coordonnée pièce ${axis.toUpperCase()} ici` : undefined}
        aria-label={`Définir ${axis.toUpperCase()}`}
        onClick={() => setEdit(fmt(value))}
      >
        {fmt(value)}
      </button>
    );
  }
  const submit = () => {
    const n = Number(edit.trim().replace(',', '.'));
    if (edit.trim() !== '' && Number.isFinite(n)) onSet(n);
    setEdit(null);
  };
  return (
    <input
      autoFocus
      inputMode="decimal"
      aria-label={`Coordonnée pièce ${axis.toUpperCase()}`}
      className="tfield w-full text-right text-3xl"
      value={edit}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setEdit(e.target.value)}
      onBlur={() => setEdit(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') submit();
        else if (e.key === 'Escape') setEdit(null);
      }}
    />
  );
}

function Dro() {
  const m = useMachine();
  const run = useRunAction();
  const { status, home: measured } = m;
  const { data } = useData();
  const home = measured ?? data.settings.machineHome;
  const canSet = m.up && m.connected && m.job.state !== 'running' && m.job.state !== 'paused';
  const [fromHome, setFromHome] = useState(false);
  const axes = ['x', 'y', 'z'] as const;
  const big = (a: Axis) => {
    if (!status) return '—';
    if (!fromHome) return fmt(status.wpos[a]);
    const h = home?.[a];
    return h === undefined ? '—' : fmt(status.mpos[a] - h);
  };
  return (
    <section className="panel flex flex-col" aria-label="Positions">
      <div className="panel-header">
        <span>Position</span>
        {status?.pins && <span className="ml-auto font-mono normal-case tracking-normal">Pn:{status.pins}</span>}
        <button className={`tbtn ${status?.pins ? '' : 'ml-auto'}`} aria-pressed={fromHome} onClick={() => setFromHome((v) => !v)}>
          {fromHome ? 'Voir pièce' : 'Voir depuis home'}
        </button>
      </div>
      <div className="m-2 grid grid-cols-[auto_1fr_auto] items-baseline gap-x-4 gap-y-1 border border-c-line bg-c-screen px-3 py-2 font-mono tabular-nums text-c-screen-fg">
        <span />
        <span className="text-right text-xs uppercase tracking-wide text-c-screen-muted">{fromHome ? 'Depuis home' : 'WPos pièce'}</span>
        <span className="min-w-24 text-right text-xs uppercase tracking-wide text-c-screen-muted">MPos machine</span>
        {axes.map((a) => (
          <div key={a} className="contents">
            <span className="text-2xl font-bold uppercase text-c-accent">{a}</span>
            {status && !fromHome ? (
              <WposValue axis={a} value={status.wpos[a]} canSet={canSet} onSet={(n) => run({ kind: 'setWork', values: { [a]: n } })} />
            ) : (
              <span className="text-right text-4xl leading-tight">{big(a)}</span>
            )}
            <span className="text-right text-sm text-c-screen-muted">{status ? fmt(status.mpos[a]) : '—'}</span>
          </div>
        ))}
      </div>
      {!fromHome && canSet && <p className="px-2 text-xs text-c-muted">Cliquez une coordonnée pièce pour la saisir : la position actuelle prend cette valeur (Entrée valide, Échap annule).</p>}
      {fromHome && (!home || home.z === undefined) && <p className="px-2 text-xs text-c-muted">Faites un home ($H) pour mesurer depuis l’origine machine.</p>}
      {fromHome && home && !measured && <p className="px-2 text-xs text-c-muted">Home calculé depuis les réglages GRBL ; un $H le mesure.</p>}
      {status && (
        <p className="px-2 pb-2 font-mono text-xs text-c-muted">
          F{status.feed} · S{status.spindle}
        </p>
      )}
    </section>
  );
}

function Controls() {
  const m = useMachine();
  const { data } = useData();
  const run = useRunAction();
  const { jog } = data.settings;
  const { step, setStep } = m;
  const can = m.up && m.connected;
  const continuous = jog.continuous;
  const keepZ = m.options.values.keepZ;
  const pad = (label: string, axis: Axis, dir: 1 | -1) => (
    <button
      className={bigBtn}
      disabled={!can}
      aria-label={`Jog ${label}`}
      onClick={continuous ? undefined : () => run({ kind: 'jog', axis, dir })}
      onPointerDown={continuous ? () => run({ kind: 'jog', axis, dir }) : undefined}
      onPointerUp={continuous ? m.jogStop : undefined}
      onPointerLeave={continuous ? m.jogStop : undefined}
      onPointerCancel={continuous ? m.jogStop : undefined}
    >
      {label}
    </button>
  );
  const pressed = limitAxes(m.status?.pins ?? '');
  const alarm = m.status?.state === 'Alarm' || isCriticalAlarm(m.alarm);
  return (
    <section className="panel flex flex-col gap-3 p-2" aria-label="Pilotage">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          Pas
          <select className="tfield" aria-label="Pas de jog" disabled={continuous} value={step} onChange={(e) => setStep(Number(e.target.value))}>
            {jog.steps.map((s) => (
              <option key={s} value={s}>
                {s} mm
              </option>
            ))}
          </select>
        </label>
        <button className="tbtn" aria-pressed={continuous} onClick={() => run({ kind: 'jogMode' })}>
          {continuous ? 'Jog continu' : 'Jog pas à pas'}
        </button>
        <button className="tbtn ml-auto" disabled={!can} onClick={() => run({ kind: 'home' })}>
          Origine machine ($H)
        </button>
        <button className={alarm ? 'tbtn-accent' : 'tbtn'} disabled={!can} onClick={() => run({ kind: 'unlock' })}>
          Effacer l’alarme
        </button>
      </div>
      {can && (alarm || pressed.length > 0) && (
        <p role="alert" className="border border-c-alarm bg-c-alarm/10 px-2 py-1 text-sm text-c-alarm">
          {alarm ? `Machine en alarme${m.alarm ? ` (${describeResponse(`ALARM:${m.alarm}`)})` : ''}. ` : ''}
          {pressed.length > 0 ? `Fin de course ${pressed.map((a) => a.toUpperCase()).join(', ')} appuyé. ` : ''}
          Effacez l’alarme puis joggez pour sortir du capteur ; si l’alarme revient au relâchement, effacez-la encore.
        </p>
      )}
      <div className="flex items-center justify-center gap-6">
        <div className="grid grid-cols-3 gap-1">
          <span />
          {pad('Y+', 'y', 1)}
          <span />
          {pad('X−', 'x', -1)}
          <button className={`${bigBtn} !text-c-alarm`} disabled={!can} aria-label="Annuler le jog" onClick={() => run({ kind: 'jogCancel' })}>
            Stop
          </button>
          {pad('X+', 'x', 1)}
          <span />
          {pad('Y−', 'y', -1)}
          <span />
        </div>
        <div className="flex flex-col gap-1">
          {pad('Z+', 'z', 1)}
          {pad('Z−', 'z', -1)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-c-muted">Zéro ici</span>
        {(['x', 'y', 'z'] as const).map((a) => (
          <button key={a} className="tbtn uppercase" disabled={!can} onClick={() => run({ kind: 'zero', axes: [a] })}>
            {a}0
          </button>
        ))}
        <button className="tbtn" disabled={!can} onClick={() => run({ kind: 'zero', axes: ['x', 'y'] })}>
          XY0
        </button>
        <span className="ml-auto" />
        <ConfirmButton disabled={!can} question="Poser le palpeur sur la plaque, lancer ?" onConfirm={() => run({ kind: 'probe' })}>
          Palpage Z
        </ConfirmButton>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-c-muted">Aller au zéro</span>
        {(['x', 'y', 'z'] as const).map((a) => (
          <button key={a} className="tbtn uppercase" disabled={!can} aria-label={`Aller à ${a.toUpperCase()}0`} onClick={() => run({ kind: 'gotoZero', axes: [a] })}>
            {a}
          </button>
        ))}
        <button className="tbtn" disabled={!can} aria-label="Aller à X0 Y0" onClick={() => run({ kind: 'gotoZero', axes: ['x', 'y'] })}>
          XY
        </button>
        <ConfirmButton disabled={!can} question={`${keepZ ? 'Aller' : 'Lever Z, aller'} à X0 Y0 puis descendre à Z0 ?`} onConfirm={() => run({ kind: 'gotoZero', axes: ['x', 'y', 'z'] })}>
          XYZ
        </ConfirmButton>
      </div>
      <GotoForm can={can} keepZ={keepZ} onGo={(to) => run({ kind: 'goto', to })} />
    </section>
  );
}

/** Typed work coordinates to rapid to; an empty axis does not move. */
function GotoForm({ can, keepZ, onGo }: { can: boolean; keepZ: boolean; onGo: (to: Partial<Record<Axis, number>>) => void }) {
  const [to, setTo] = useState<Partial<Record<Axis, number>>>({});
  const empty = !Object.values(to).some((v) => v !== undefined);
  const desc = (['x', 'y', 'z'] as const)
    .filter((a) => to[a] !== undefined)
    .map((a) => `${a.toUpperCase()}${to[a]}`)
    .join(' ');
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      aria-label="Aller à"
      onSubmit={(e) => e.preventDefault()}
    >
      <span className="text-sm text-c-muted">Aller à</span>
      {(['x', 'y', 'z'] as const).map((a) => (
        <label key={a} className="flex items-center gap-1 text-sm uppercase">
          {a}
          <OptNumberInput className="tfield w-20 text-right" label={`Aller à ${a.toUpperCase()}`} value={to[a]} step={1} onChange={(n) => setTo({ ...to, [a]: n })} />
        </label>
      ))}
      <ConfirmButton disabled={!can || empty} question={`${!keepZ && (to.x !== undefined || to.y !== undefined) ? 'Lever Z puis aller' : 'Aller'} à ${desc} (pièce) ?`} onConfirm={() => onGo(to)}>
        Aller
      </ConfirmButton>
    </form>
  );
}

function ControlOptions() {
  const m = useMachine();
  const { data } = useData();
  const project = data.projects.find((p) => p.id === m.projectId);
  return (
    <section className="panel flex flex-col gap-3 p-2 pt-0" aria-label="Options de pilotage">
      <h2 className="panel-header -mx-2">Options de pilotage</h2>
      <p className="text-xs text-c-muted">{project ? `Projet « ${project.name} » (programme choisi).` : 'Réglages globaux (programme hors projet).'} Un changement ici ne vaut que pour cette session.</p>
      <MachineOptionRows level="control" resolved={m.options} onChange={m.setControl} />
    </section>
  );
}

function GridOrigin() {
  const m = useMachine();
  const run = useRunAction();
  const { data, update } = useData();
  const { settings } = data;
  const base = settings.grid.indexBase;
  const [i, setI] = useState<number>(base);
  const [j, setJ] = useState<number>(base);
  const [fixtureId, setFixtureId] = useState('');
  const can = m.up && m.connected;
  const pos = workOriginFromGrid(settings, { i, j, fixtureId: fixtureId || null });
  const missing = gridHomeMissing(settings);
  const hole = (mode: 'set' | 'goto') => run({ kind: 'gridHole', i, j, fixtureId: fixtureId || null, mode });
  const blocked = runBlocker(m) !== null;
  return (
    <section className="panel flex flex-col gap-3 p-2 pt-0" aria-label="Origine depuis la grille">
      <h2 className="panel-header -mx-2">Origine depuis la grille</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1.5">
          Trou X
          <NumberInput className="tfield w-16" label="Indice trou X" value={i} step={1} onChange={setI} />
        </label>
        <label className="flex items-center gap-1.5">
          Trou Y
          <NumberInput className="tfield w-16" label="Indice trou Y" value={j} step={1} onChange={setJ} />
        </label>
        <select className="tfield" aria-label="Équerre" value={fixtureId} onChange={(e) => setFixtureId(e.target.value)}>
          <option value="">Sans équerre</option>
          {settings.fixtures.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
      <p className="font-mono text-sm" data-testid="grid-pos">
        MPos X{fmt(pos.x)} Y{fmt(pos.y)}
      </p>
      <p className="text-xs text-c-muted">
        {settings.grid.reference === 'mpos'
          ? 'Depuis les MPos brutes (Réglages → grille).'
          : settings.machineHome && !missing
            ? `Depuis le home machine (MPos X${fmt(settings.machineHome.x)} Y${fmt(settings.machineHome.y)}, ${settings.machineHome.measured ? 'mesuré au dernier $H' : 'calculé depuis GRBL'}), quelle que soit l’origine pièce.`
            : m.connected
              ? 'Lecture du home machine…'
              : 'Le home machine est lu à la connexion.'}
      </p>
      <ConfirmButton
        className="tbtn self-start"
        disabled={!can || missing || !m.status}
        question={`La broche est au-dessus du trou ${base}·${base} ?`}
        onConfirm={() => m.status && update((d) => ({ ...d, settings: { ...d.settings, grid: { ...d.settings.grid, ...teachGridOrigin(d.settings, m.status!.mpos) } } }))}
      >
        Le trou {base}·{base} est ici
      </ConfirmButton>
      <div className="flex flex-wrap gap-2">
        <button className="tbtn-accent" disabled={blocked || missing} onClick={() => hole('set')}>
          Définir l’origine XY
        </button>
        <button className="tbtn" disabled={blocked || missing} onClick={() => hole('goto')}>
          Aller à
        </button>
      </div>
    </section>
  );
}

/** Prépa job of the choice: the pointing itself, or the one a .nc file is attached to. */
function jobOf(data: CncData, template: Template | undefined, nc: NcFile | undefined): Template | undefined {
  if (template?.kind === 'pointing') return template;
  if (!nc) return undefined;
  return data.pointings.find((p) => data.jobFiles[p.id]?.includes(nc.name));
}

/** Prépa job: where the patron goes, the one-click work zero, and its .nc files. */
function PrepJob({ job, jobs, onPick }: { job: Template; jobs: JobChoice[]; onPick: (key: string) => void }) {
  const m = useMachine();
  const run = useRunAction();
  const { data, update } = useData();
  const { files } = useNc();
  const meta = data.pointingMeta[job.id];
  const names = data.jobFiles[job.id] ?? [];
  const others = files.filter((f) => !f.noCode && !names.includes(f.name));
  const setNames = (next: string[]) =>
    update((d) => {
      const jobFiles = { ...d.jobFiles };
      if (next.length) jobFiles[job.id] = next;
      else delete jobFiles[job.id];
      return { ...d, jobFiles };
    });
  const busy = m.job.state === 'running' || m.job.state === 'paused';
  const z = meta ? jobCornerOffset(meta) : null;
  return (
    <div className="flex flex-col gap-2 border border-c-line p-2" aria-label="Travail Prépa">
      <p className="text-sm font-semibold">Travail : {job.name}</p>
      {meta ? (
        <>
          <p className="text-xs text-c-muted">
            Patron vissé au trou {meta.refHole.i}·{meta.refHole.j}
            {z && (z.x !== 0 || z.y !== 0) ? `, 0 0 du travail à X${formatNumber(z.x)} Y${formatNumber(z.y)} de ce trou` : ', 0 0 du travail sur ce trou'}. Faire d’abord le zéro X Y sur ce trou ; Z : palpage sur le dessus.
          </p>
          <ConfirmButton
            className="tbtn-accent self-start"
            disabled={!m.up || !m.connected || busy}
            question={`Origine X Y posée sur le trou ${meta.refHole.i}·${meta.refHole.j} du patron : aller au coin du brut (X${formatNumber(z?.x ?? 0)} Y${formatNumber(z?.y ?? 0)}) et en faire le 0 0 du travail ?`}
            onConfirm={() => void run({ kind: 'workZero', templateId: job.id })}
          >
            Aller au 0 0 du travail
          </ConfirmButton>
        </>
      ) : (
        <p className="text-xs text-c-warn">Pas d’origine connue pour ce travail : réimporter depuis Prépa CNC.</p>
      )}
      <div className="flex flex-col gap-1" aria-label="Fichiers .nc du travail">
        <span className="text-xs text-c-muted">Fichiers .nc du travail</span>
        {names.length === 0 && <span className="text-xs text-c-muted">Aucun.</span>}
        {names.map((n) => {
          const f = files.find((x) => x.name === n);
          const choice = f && jobs.find((j) => j.nc?.id === f.id);
          return (
            <div key={n} className="flex items-center gap-1 text-sm">
              {choice ? (
                <button className="tbtn" onClick={() => onPick(choice.key)}>
                  {n}
                </button>
              ) : (
                <span className="text-c-warn">{n} (absent de cet appareil)</span>
              )}
              <button className="tbtn px-2" aria-label={`Retirer ${n}`} onClick={() => setNames(names.filter((x) => x !== n))}>
                ×
              </button>
            </div>
          );
        })}
        {others.length > 0 && (
          <select className="tfield" aria-label="Joindre un fichier .nc" value="" onChange={(e) => e.target.value && setNames([...names, e.target.value])}>
            <option value="">Joindre un fichier .nc…</option>
            {others.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

function Job({ jobs, initialKey }: { jobs: JobChoice[]; initialKey?: string }) {
  const m = useMachine();
  const run = useRunAction();
  const { data } = useData();
  const [key, setKey] = useState(initialKey ?? jobs[0]?.key ?? '');
  const choice = jobs.find((j) => j.key === key) ?? jobs[0];
  const { setProjectId } = m;
  const choiceProject = choice?.projectId ?? null;
  useEffect(() => setProjectId(choiceProject), [choiceProject, setProjectId]);
  const template = choice?.template;
  const nc = choice?.nc;
  const loaded = useNcProgram(nc?.id);
  const { files } = useNc();
  const tools = nc ? toolsOf(nc, files) : [];
  const prog = loaded && loaded !== 'loading' ? loaded : null;
  const params = template?.params ?? NO_PARAMS;
  const stored = template ? m.runValues[template.id] : undefined;
  const shown = paramValues(params, stored);
  const typed = (k: string) => stored?.[k] ?? shown[k] ?? 0;
  const result = useMemo(
    () => (template ? compile(template.graph, data.settings, { params, values: stored }) : null),
    [template, data.settings, params, stored],
  );
  const gcode = template ? (result?.gcode ?? '') : (prog?.text ?? '');
  const lineCount = template ? (gcode !== '' ? gcode.replace(/\n$/, '').split('\n').length : 0) : (prog?.analysis.lineCount ?? 0);
  const { job, status } = m;
  const active = job.state === 'running' || job.state === 'paused';
  const ready = template ? !!result && result.errors.length === 0 : !!prog && !prog.analysis.noCode;
  const canRun = ready && runBlocker(m) === null;
  const pct = job.total ? Math.round((job.acked / job.total) * 100) : 0;
  const runName = template?.name ?? nc?.name ?? '';
  const dangers = prog?.analysis.issues.filter((i) => i.level === 'danger') ?? [];
  const mine = !!prog && job.name === runName && job.state !== 'idle';
  const live = mine ? { done: segmentsDone(prog.analysis.path, jobProgramLine(job)), tool: status && m.connected ? status.wpos : null } : null;
  const prepJob = jobOf(data, template, nc);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const resuming = resumeAt !== null && ready && !active;
  useEffect(() => setResumeAt(null), [key, active]);
  const compiledAnalysis = useMemo(() => (resuming && template && gcode ? analyzeGcode(gcode) : null), [resuming, template, gcode]);
  const view = prog?.analysis ?? compiledAnalysis;
  return (
    <section className="panel flex flex-col gap-3 p-2 pt-0" aria-label="Travail">
      <h2 className="panel-header -mx-2">Programme</h2>
      {jobs.length === 0 ? (
        <p className="text-sm text-c-muted">Aucun modèle de projet disponible. Créez-en un dans un projet.</p>
      ) : (
        <select className="tfield" aria-label="Modèle à exécuter" value={choice?.key ?? ''} onChange={(e) => setKey(e.target.value)}>
          {[...new Set(jobs.map((j) => j.group))].map((g) => (
            <optgroup key={g} label={g}>
              {jobs
                .filter((j) => j.group === g)
                .map((j) => (
                  <option key={j.key} value={j.key}>
                    {j.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      )}
      {choice && params.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-label="Paramètres du modèle">
          {params.map((p) => {
            const v = typed(p.key);
            const out = (p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max);
            return (
              <label key={p.key} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-24">{p.label}</span>
                <NumberInput
                  className="tfield w-24 text-right"
                  label={p.label}
                  value={v}
                  min={p.min}
                  max={p.max}
                  onChange={(n) => template && m.setRunValues(template.id, { ...shown, ...stored, [p.key]: n })}
                />
                {(p.min !== undefined || p.max !== undefined) && (
                  <span className={`text-xs ${out ? 'text-c-alarm' : 'text-c-muted'}`}>
                    {p.min ?? '…'} à {p.max ?? '…'}
                    {out ? ` · ramené à ${shown[p.key]}` : ''}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
      {prepJob && <PrepJob job={prepJob} jobs={jobs} onPick={setKey} />}
      {nc && (
        <p className="text-xs text-c-muted">
          {[toolsLabel(tools), nc.lineCount ? `≈ ${formatDuration(nc.seconds)}` : null].filter(Boolean).join(' · ')}. {prepJob ? 'Le fichier part du 0 0 du travail (bouton ci-dessus) et du Z palpé.' : 'Le fichier part de l’origine pièce posée : définir X Y (et Z) avant de lancer.'}
        </p>
      )}
      {nc && loaded === 'loading' && <p className="text-sm text-c-muted">Chargement du fichier…</p>}
      {nc && loaded === null && <p className="text-sm text-c-alarm">Fichier introuvable sur cet appareil : réimportez-le.</p>}
      {prog && <IssueList issues={prog.analysis.issues} />}
      {(result || prog) && <p className="font-mono text-xs text-c-muted">{lineCount} lignes de G-code</p>}
      {result && result.errors.map((i, k) => <p key={k} className="text-sm text-c-alarm">Erreur : {i.message}</p>)}
      {result && result.errors.length > 0 && <p className="text-sm text-c-alarm">Exécution impossible tant que le modèle a des erreurs.</p>}
      {m.connected && status && status.state !== 'Idle' && !active && <p className="text-xs text-c-muted">La machine doit être à l’arrêt (Idle).</p>}
      <div className="flex flex-wrap gap-2">
        <ConfirmButton
          className="tbtn-accent"
          disabled={!canRun}
          question={dangers.length ? `Lancer malgré ${dangers.length === 1 ? 'l’alerte' : `les ${dangers.length} alertes`} ?` : 'Lancer le programme ?'}
          onConfirm={() => ready && m.send({ t: 'job.start', name: runName, gcode })}
        >
          Lancer
        </ConfirmButton>
        <button className="tbtn" disabled={!ready || active || resuming} onClick={() => setResumeAt(0)}>
          Reprendre à partir d’ici…
        </button>
        <button className="tbtn" disabled={!m.up || job.state !== 'running' || isHeld(m)} onClick={() => run({ kind: 'holdResume' })}>
          Pause
        </button>
        <button className="tbtn" disabled={!m.up || !isHeld(m)} onClick={() => run({ kind: 'holdResume' })}>
          Reprendre
        </button>
        <button className="tbtn-danger" disabled={!m.up || !active} onClick={() => run({ kind: 'stop' })}>
          Stop
        </button>
      </div>
      {(active || job.state === 'done' || job.state === 'error' || job.state === 'stopped') && (
        <div className="flex flex-col gap-1">
          <div className="h-2 overflow-hidden bg-c-hover" role="progressbar" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.acked}>
            <div className="h-full bg-c-accent" style={{ width: `${pct}%` }} />
          </div>
          <p className="font-mono text-xs text-c-muted">
            {job.name} · {job.acked}/{job.total} ({pct} %) · {job.state}
            {job.startLine !== undefined ? ` · reprise ligne ${job.startLine + 1}` : ''}
            {job.error ? ` · ${job.error}` : ''}
          </p>
        </div>
      )}
      {resuming && view && (
        <ResumePanel
          gcode={gcode}
          path={view.path}
          at={resumeAt}
          tools={nc ? tools : view.tools}
          disabled={!canRun}
          onClose={() => setResumeAt(null)}
          onStart={(plan) => {
            setResumeAt(null);
            m.send({ t: 'job.start', name: runName, gcode: plan.gcode, startLine: plan.startLine, preamble: plan.preamble.length });
          }}
        />
      )}
      {view && view.path.count > 0 && (prog || resuming) && (
        <NcViewer
          path={view.path}
          toolDiameter={(nc ? tools : view.tools)[0]?.diameter ?? 3}
          live={resuming ? null : live}
          machine={status && m.connected ? status.wpos : null}
          marks={view.marks}
          resume={resuming ? { at: resumeAt, onAt: setResumeAt } : null}
        />
      )}
    </section>
  );
}

function Console() {
  const m = useMachine();
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo?.({ top: box.current.scrollHeight });
  }, [m.lines.length]);
  return (
    <section className="panel flex flex-col gap-2 p-2 pt-0" aria-label="Console">
      <h2 className="panel-header -mx-2">Console</h2>
      <div ref={box} className="h-48 overflow-auto border border-c-line bg-c-screen p-2 font-mono text-xs text-c-screen-fg" data-testid="console">
        {m.lines.map((l) => {
          const hint = l.dir === 'rx' ? describeResponse(l.text) : undefined;
          return (
            <div key={l.id} className={hint ? 'text-c-alarm' : l.dir === 'tx' ? 'text-c-accent' : ''}>
              {l.dir === 'tx' ? '> ' : ''}
              {l.text}
              {hint && <span className="ml-2 font-sans">— {hint}</span>}
            </div>
          );
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) m.sendLines([text.trim()]);
          setText('');
        }}
      >
        <input className="tfield min-w-0 flex-1 font-mono" aria-label="Commande" placeholder="G-code ou $…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="tbtn" type="submit" disabled={!m.up || !m.connected}>
          Envoyer
        </button>
      </form>
    </section>
  );
}

export function MachinePanel({ jobs, initialJobKey }: { jobs: JobChoice[]; initialJobKey?: string }) {
  const m = useMachine();
  if (!m.enabled) {
    return (
      <p className="panel p-3 text-sm text-c-muted">
        Le pilotage de la machine n’est pas disponible dans le navigateur seul : ce navigateur ne gère pas l’USB (Web Serial). Utilisez Chrome ou Edge sur un
        ordinateur, ou l’application de bureau. iPhone et Safari ne peuvent pas piloter en USB : ouvrez plutôt cette page depuis le téléphone via « Accès téléphone »
        de l’application de bureau. Vous pouvez toujours exporter le G-code (.nc) depuis l’éditeur.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Connection />
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Dro />
          <Controls />
          <ControlOptions />
        </div>
        <div className="flex flex-col gap-3">
          <Job jobs={jobs} initialKey={initialJobKey} />
          <GridOrigin />
          <Console />
        </div>
      </div>
    </div>
  );
}
