import { useCallback, useRef } from 'react';
import {
  compile,
  describeAction,
  gotoWorkCommands,
  gotoWorkZeroCommands,
  gridHoleCommands,
  gridHomeMissing,
  jobCornerOffset,
  jobWorkZeroCommands,
  homeCommands,
  keyActionSpec,
  probeZCommands,
  programSections,
  findTemplate,
  setHereCommands,
  zeroHereCommands,
  type KeyAction,
} from '@toolbox/cnc-core';
import { useData } from '../data';
import { useNc, useNcIncludes } from '../nc';
import { isHeld } from './held';
import { useMachine } from './MachineProvider';
import { runBlocker } from './ready';

/** What an action did, as shown by the keyboard HUD; ok false when it was refused. */
export interface ActionResult {
  ok: boolean;
  text: string;
}

const done = (text: string): ActionResult => ({ ok: true, text });
const refused = (text: string): ActionResult => ({ ok: false, text });
const sign = (d: 1 | -1) => (d > 0 ? '+' : '−');

/** Runs a registry action: the one executor of the machine panel buttons and the keyboard shortcuts. Wizards and lists are opened by the keyboard. */
/** WCO expected once a job's work zero was shifted onto its stock corner. */
let shifted: { id: string; wco: { x: number; y: number } } | null = null;

export function useRunAction(): (a: KeyAction) => Promise<ActionResult> {
  const m = useMachine();
  const { data } = useData();
  const nc = useNc();
  const files = useNcIncludes();
  const live = useRef({ m, data, nc, files });
  live.current = { m, data, nc, files };
  return useCallback(async (a: KeyAction): Promise<ActionResult> => {
    const { m, data, nc, files } = live.current;
    const { needs, wizard } = keyActionSpec(a.kind);
    if (needs === 'machine' && !(m.up && m.connected)) return refused('Machine non connectée');
    if (needs === 'link' && !m.up) return refused('Liaison perdue');
    if (wizard) return done('');
    const move = { keepZ: m.options.values.keepZ };
    const running = m.job.state === 'running';
    const active = running || m.job.state === 'paused';
    const send = (lines: string[]) => {
      m.sendLines(lines);
      return done(describeAction(a, data));
    };
    switch (a.kind) {
      case 'jog':
        m.jogStart(a.axis, a.dir);
        return done(`${a.axis.toUpperCase()}${sign(a.dir)} ${data.settings.jog.continuous ? 'continu' : `${m.step} mm`}`);
      case 'step':
        return done(`Pas : ${m.cycleStep(a.dir)} mm`);
      case 'jogMode':
        return done(m.toggleJogMode() ? 'Jog continu' : 'Jog pas à pas');
      case 'jogCancel':
        m.realtime('jogCancel');
        return done('Jog annulé');
      case 'home':
        return send(homeCommands());
      case 'unlock':
        m.clearAlarm();
        return done('Effacer l’alarme');
      case 'probe':
        return send(probeZCommands(data.settings.probe));
      case 'zero':
        if (a.axes === 'ask') return refused('Axes à choisir dans la liste');
        m.sendLines(zeroHereCommands(a.axes));
        return done(`Zéro ${a.axes.map((x) => x.toUpperCase()).join('')}`);
      case 'setWork':
        return send(setHereCommands(a.values));
      case 'gotoZero':
        if (a.axes === 'ask') return refused('Axes à choisir dans la liste');
        return send(gotoWorkZeroCommands(a.axes, move));
      case 'goto':
        return send(gotoWorkCommands(a.to, move));
      case 'gridHole': {
        const blocked = runBlocker(m);
        if (blocked) return refused(blocked);
        if (gridHomeMissing(data.settings)) return refused('Home machine pas encore lu');
        return send(gridHoleCommands(data.settings, a, move));
      }
      case 'workZero': {
        if (a.templateId === null) return refused('Travail à choisir dans la liste');
        const meta = data.pointingMeta[a.templateId];
        if (!meta) return refused('Pas d’origine connue pour ce travail : réimporter depuis Prépa CNC');
        const blocked = runBlocker(m);
        if (blocked) return refused(blocked);
        const wco = m.status?.wco;
        // Pressed again with the origin untouched since: it is already on the stock corner, shifting again would double the offset.
        if (wco && shifted?.id === a.templateId && Math.abs(wco.x - shifted.wco.x) < 0.01 && Math.abs(wco.y - shifted.wco.y) < 0.01) return send(gotoWorkZeroCommands(['x', 'y'], move));
        const o = jobCornerOffset(meta);
        shifted = wco ? { id: a.templateId, wco: { x: wco.x + o.x, y: wco.y + o.y } } : null;
        return send(jobWorkZeroCommands(meta, move));
      }
      case 'holdResume':
        if (isHeld(m)) {
          m.realtime('resume');
          return done('Reprise');
        }
        if (running) {
          m.realtime('hold');
          return done('Pause');
        }
        return refused('Rien à mettre en pause');
      case 'stop':
        if (active) {
          m.send({ t: 'job.stop' });
          return done('Arrêt du programme');
        }
        m.realtime('jogCancel');
        return done('Jog annulé');
      case 'runTemplate': {
        const t = findTemplate(data, a.projectId, a.templateId, a.scope);
        if (!t) return refused('Modèle introuvable');
        const r = compile(t.template.graph, data.settings, { params: t.template.params, values: m.runValues[t.template.id], files });
        if (r.errors.length) return refused('Erreurs de compilation : lancement refusé');
        const blocked = runBlocker(m);
        if (blocked) return refused(blocked);
        m.setProjectId(t.project?.id ?? null);
        m.send({ t: 'job.start', name: t.template.name, gcode: r.gcode, sections: programSections(r, t.template.graph) });
        return done(`Lancement : ${t.template.name}`);
      }
      case 'runProgram': {
        const f = nc.files.find((x) => x.id === a.fileId) ?? nc.files.find((x) => x.name === a.name);
        if (!f) return refused('Programme introuvable sur cet appareil');
        if (f.noCode) return refused('Programme sans G-code');
        const blocked = runBlocker(m);
        if (blocked) return refused(blocked);
        const gcode = await live.current.nc.text(f.id);
        if (gcode === null) return refused('Fichier introuvable sur cet appareil : réimportez-le');
        const late = runBlocker(live.current.m);
        if (late) return refused(late);
        live.current.m.send({ t: 'job.start', name: f.name, gcode });
        return done(`Lancement : ${f.name}`);
      }
      case 'pickTemplate':
      case 'pickProgram':
      case 'pickAny':
      case 'stepProject':
      case 'gridOrigin':
        return done('');
    }
  }, []);
}
