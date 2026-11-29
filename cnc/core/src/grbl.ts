// GRBL 1.1 protocol helpers: status parsing, commands, error/alarm texts.
import { formatNumber as f } from './format';
import type { Axis, MachineState, MachineStatus, ProbeSettings, Xyz } from './types';

const STATES: readonly MachineState[] = ['Idle', 'Run', 'Hold', 'Jog', 'Alarm', 'Door', 'Check', 'Home', 'Sleep'];

function num(s: string | undefined): number {
  const n = Number(s);
  return s !== undefined && s !== '' && Number.isFinite(n) ? n : 0;
}

function xyz(v: string): Xyz {
  const [x, y, z] = v.split(',');
  return { x: num(x), y: num(y), z: num(z) };
}

/** Parses a `<…>` status report; null when the line is not one. */
export function parseStatus(raw: string, prevWco?: Xyz): MachineStatus | null {
  const line = raw.trim();
  if (!line.startsWith('<') || !line.endsWith('>')) return null;
  const [head = '', ...fields] = line.slice(1, -1).split('|');
  const [name = '', subRaw] = head.split(':');
  const state = (STATES as readonly string[]).includes(name) ? (name as MachineState) : 'Unknown';
  let mpos: Xyz | undefined;
  let wpos: Xyz | undefined;
  let wco: Xyz | undefined;
  let feed = 0;
  let spindle = 0;
  let pins = '';
  for (const field of fields) {
    const k = field.indexOf(':');
    if (k < 0) continue;
    const key = field.slice(0, k);
    const val = field.slice(k + 1);
    if (key === 'MPos') mpos = xyz(val);
    else if (key === 'WPos') wpos = xyz(val);
    else if (key === 'WCO') wco = xyz(val);
    else if (key === 'FS') {
      const [fr, sp] = val.split(',');
      feed = num(fr);
      spindle = num(sp);
    } else if (key === 'F') feed = num(val);
    else if (key === 'Pn') pins = val;
  }
  const offset = wco ?? prevWco ?? { x: 0, y: 0, z: 0 };
  const zero = { x: 0, y: 0, z: 0 };
  if (mpos && !wpos) wpos = { x: mpos.x - offset.x, y: mpos.y - offset.y, z: mpos.z - offset.z };
  else if (wpos && !mpos) mpos = { x: wpos.x + offset.x, y: wpos.y + offset.y, z: wpos.z + offset.z };
  const status: MachineStatus = {
    state,
    mpos: mpos ?? zero,
    wpos: wpos ?? { ...zero },
    wco: { ...offset },
    feed,
    spindle,
    pins,
  };
  if (subRaw !== undefined && subRaw !== '' && Number.isFinite(Number(subRaw))) status.sub = Number(subRaw);
  return status;
}

/** Relative jog in mm; '' when every axis is zero. */
export function jogCommand(d: Partial<Xyz>, feed: number): string {
  const words = (['x', 'y', 'z'] as const)
    .filter((a) => d[a] !== undefined && f(d[a]!) !== '0')
    .map((a) => `${a.toUpperCase()}${f(d[a]!)}`);
  return words.length ? `$J=G91 G21 ${words.join(' ')} F${f(feed)}` : '';
}

export function homeCommands(): string[] {
  return ['$H'];
}

export function unlockCommands(): string[] {
  return ['$X'];
}

/** `$N=value` lines (the `$$` dump) keyed by N; later lines win. */
export function parseGrblSettings(lines: readonly string[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const l of lines) {
    const m = /^\$(\d+)=(-?[\d.]+)/.exec(l.trim());
    if (m) out[Number(m[1])] = Number(m[2]);
  }
  return out;
}

export const AXIS_BIT: Record<Axis, number> = { x: 1, y: 2, z: 4 };

/** Flips an axis's direction ($3) and its homing mask ($23) together, so homing still seeks the same physical switch; then re-reads. */
export function invertAxisCommands(axis: Axis, dirMask: number, homingMask: number): string[] {
  const b = AXIS_BIT[axis];
  return [`$3=${dirMask ^ b}`, `$23=${homingMask ^ b}`, '$$'];
}

const AXES: readonly Axis[] = ['x', 'y', 'z'];

/** Axes whose limit switch is pressed, from a status `Pn:` field. */
export function limitAxes(pins: string): Axis[] {
  const up = pins.toUpperCase();
  return AXES.filter((a) => up.includes(a.toUpperCase()));
}

/** Code of an `ALARM:N` line, else undefined. */
export function alarmCode(line: string): number | undefined {
  const m = /^ALARM:(\d+)/i.exec(line.trim());
  return m ? Number(m[1]) : undefined;
}

/** Hard / soft limit: GRBL then ignores every line until a soft reset (0x18). */
export const isCriticalAlarm = (code: number | undefined): boolean => code === 1 || code === 2;

export interface JogGuardInput {
  state?: MachineState;
  /** Status `Pn:` field. */
  pins: string;
  /** Last ALARM code since GRBL booted. */
  alarm?: number;
  /** Direction of the last jog sent per axis. */
  lastJog: Partial<Record<Axis, 1 | -1>>;
  lastAxis?: Axis;
  /** $23 homing direction mask, when read. */
  homingMask?: number;
}

/** Direction that drives `axis` onto its switch: the last jog on it, else the homing side ($23), else unknown. */
export function towardSwitch(axis: Axis, input: JogGuardInput): 1 | -1 | undefined {
  const last = input.lastJog[axis];
  if (last) return last;
  if (input.homingMask !== undefined) return input.homingMask & AXIS_BIT[axis] ? -1 : 1;
  return undefined;
}

/** Axes stuck on a switch: pressed limit pins, else the last jogged axis after a hard-limit alarm. */
export function stuckAxes(input: JogGuardInput): Axis[] {
  const pressed = limitAxes(input.pins);
  if (pressed.length) return pressed;
  return input.alarm === 1 && input.lastAxis ? [input.lastAxis] : [];
}

export type JogGuard = { ok: true; recover: boolean } | { ok: false; reason: string };

const dirLabel = (a: Axis, d: 1 | -1) => `${a.toUpperCase()}${d > 0 ? '+' : '−'}`;

/** Freeing move for each stuck axis, e.g. "X+" ("X" when the side is unknown). */
export function freeingMoves(input: JogGuardInput): string[] {
  return stuckAxes(input).map((a) => {
    const t = towardSwitch(a, input);
    return t ? dirLabel(a, t > 0 ? -1 : 1) : a.toUpperCase();
  });
}

/** Whether a jog may run now: on a switch only the move away from it; `recover` = unlock GRBL first (see recoveryLines). */
export function jogGuard(axis: Axis, dir: 1 | -1, input: JogGuardInput): JogGuard {
  const stuck = stuckAxes(input);
  if (stuck.length) {
    if (!stuck.includes(axis)) return { ok: false, reason: `Fin de course : dégagez d’abord ${freeingMoves(input).join(', ')}` };
    if (towardSwitch(axis, input) === dir) return { ok: false, reason: `Fin de course ${axis.toUpperCase()} : seul ${dirLabel(axis, dir > 0 ? -1 : 1)} dégage le capteur` };
    return { ok: true, recover: true };
  }
  return { ok: true, recover: input.state === 'Alarm' || isCriticalAlarm(input.alarm) };
}

/**
 * Lines sent before a recovery jog (after the soft reset a critical alarm needs). A pressed switch re-triggers ALARM:1 as it
 * releases, so hard ($21) and soft ($20, position no longer trusted) limits stay off until it is free; `restore` re-enables them.
 */
export function recoveryLines(stuck: boolean, grbl: Record<number, number>): { lines: string[]; restore: string[] } {
  const lines: string[] = [];
  const restore: string[] = [];
  if (stuck) {
    for (const n of [21, 20]) {
      if (grbl[n] === 1) {
        lines.push(`$${n}=0`);
        restore.push(`$${n}=1`);
      }
    }
  }
  lines.push('$X');
  return { lines, restore };
}

/** Two-pass Z probe at current XY (relative moves), then Z0 = plate bottom and lift above the plate. */
export function probeZCommands(p: ProbeSettings): string[] {
  return [
    'G91',
    `G38.2 Z-${f(Math.abs(p.maxTravel))} F${f(p.feedFast)}`,
    'G0 Z2',
    `G38.2 Z-3 F${f(p.feedSlow)}`,
    'G90',
    `G10 L20 P1 Z${f(p.plateThickness)}`,
    `G0 Z${f(p.plateThickness + p.retract)}`,
  ];
}

export const GRBL_ERRORS: Record<number, string> = {
  1: 'Lettre de commande attendue',
  2: 'Format de nombre invalide',
  3: 'Commande $ invalide',
  4: 'Valeur négative interdite',
  5: 'Prise d’origine désactivée ($22)',
  6: 'Impulsion de pas < 3 µs',
  7: 'Lecture EEPROM échouée, valeurs par défaut',
  8: 'Commande $ possible seulement à l’arrêt (Idle)',
  9: 'G-code verrouillé (alarme ou jog)',
  10: 'Limites logicielles sans prise d’origine',
  11: 'Ligne trop longue',
  12: 'Fréquence de pas trop élevée',
  13: 'Porte de sécurité ouverte',
  14: 'Ligne d’info trop longue',
  15: 'Jog hors course machine',
  16: 'Commande de jog invalide',
  17: 'Mode laser sans PWM',
  20: 'Commande G-code non supportée',
  21: 'Conflit de groupe modal',
  22: 'Avance F non définie',
  23: 'Valeur entière attendue',
  24: 'Conflit de mots d’axe',
  25: 'Mot répété dans la ligne',
  26: 'Aucun mot d’axe',
  27: 'Numéro de ligne invalide',
  28: 'Valeur manquante',
  29: 'Repère G59.x non supporté',
  30: 'G53 exige G0 ou G1',
  31: 'Mots d’axe inutilisés',
  32: 'Arc sans axe dans le plan',
  33: 'Cible de mouvement invalide',
  34: 'Rayon d’arc invalide',
  35: 'Décalage d’arc manquant',
  36: 'Valeurs inutilisées',
  37: 'Axe de correcteur d’outil invalide',
  38: 'Numéro d’outil trop grand',
};

export const GRBL_ALARMS: Record<number, string> = {
  1: 'Fin de course matériel déclenché',
  2: 'Limite logicielle dépassée',
  3: 'Reset pendant un mouvement',
  4: 'Palpage : sonde déjà en contact',
  5: 'Palpage : aucun contact',
  6: 'Origine : reset pendant la prise d’origine',
  7: 'Origine : porte ouverte',
  8: 'Origine : dégagement du capteur échoué',
  9: 'Origine : capteur introuvable',
};

/** French text for `error:N` / `ALARM:N`, else undefined. */
export function describeResponse(line: string): string | undefined {
  const m = /^(error|ALARM):(\d+)/i.exec(line.trim());
  if (!m) return undefined;
  const code = Number(m[2]);
  if (m[1]!.toLowerCase() === 'error') return `Erreur ${code} : ${GRBL_ERRORS[code] ?? 'inconnue'}`;
  return `Alarme ${code} : ${GRBL_ALARMS[code] ?? 'inconnue'}`;
}
