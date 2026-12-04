import { useState } from 'react';
import { describeResponse, isCriticalAlarm, limitAxes, type Axis } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { useMachine, useRunAction } from '../../shared/machine';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { MachineOptionRows } from '../../shared/ui/MachineOptionRows';
import { OptNumberInput } from '@toolbox/cnc-editor';

const bigBtn = 'tbtn !h-14 !w-14 justify-center !px-0 text-base font-mono';

export function Controls() {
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
          <select
            className="tfield"
            aria-label="Pas de jog"
            disabled={continuous}
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
          >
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
          <button
            className={`${bigBtn} !text-c-alarm`}
            disabled={!can}
            aria-label="Annuler le jog"
            onClick={() => run({ kind: 'jogCancel' })}
          >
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
          <button
            key={a}
            className="tbtn uppercase"
            disabled={!can}
            aria-label={`Aller à ${a.toUpperCase()}0`}
            onClick={() => run({ kind: 'gotoZero', axes: [a] })}
          >
            {a}
          </button>
        ))}
        <button className="tbtn" disabled={!can} aria-label="Aller à X0 Y0" onClick={() => run({ kind: 'gotoZero', axes: ['x', 'y'] })}>
          XY
        </button>
        <ConfirmButton
          disabled={!can}
          question={`${keepZ ? 'Aller' : 'Lever Z, aller'} à X0 Y0 puis descendre à Z0 ?`}
          onConfirm={() => run({ kind: 'gotoZero', axes: ['x', 'y', 'z'] })}
        >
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
    <form className="flex flex-wrap items-center gap-2" aria-label="Aller à" onSubmit={(e) => e.preventDefault()}>
      <span className="text-sm text-c-muted">Aller à</span>
      {(['x', 'y', 'z'] as const).map((a) => (
        <label key={a} className="flex items-center gap-1 text-sm uppercase">
          {a}
          <OptNumberInput
            className="tfield w-20 text-right"
            label={`Aller à ${a.toUpperCase()}`}
            value={to[a]}
            step={1}
            onChange={(n) => setTo({ ...to, [a]: n })}
          />
        </label>
      ))}
      <ConfirmButton
        disabled={!can || empty}
        question={`${!keepZ && (to.x !== undefined || to.y !== undefined) ? 'Lever Z puis aller' : 'Aller'} à ${desc} (pièce) ?`}
        onConfirm={() => onGo(to)}
      >
        Aller
      </ConfirmButton>
    </form>
  );
}

export function ControlOptions() {
  const m = useMachine();
  const { data } = useData();
  const project = data.projects.find((p) => p.id === m.projectId);
  return (
    <section className="panel flex flex-col gap-3 p-2 pt-0" aria-label="Options de pilotage">
      <h2 className="panel-header -mx-2">Options de pilotage</h2>
      <p className="text-xs text-c-muted">
        {project ? `Projet « ${project.name} » (programme choisi).` : 'Réglages globaux (programme hors projet).'} Un changement ici ne vaut
        que pour cette session.
      </p>
      <MachineOptionRows level="control" resolved={m.options} onChange={m.setControl} />
    </section>
  );
}
