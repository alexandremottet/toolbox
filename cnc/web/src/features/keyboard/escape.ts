import { useEffect, useRef } from 'react';
import { matchBinding } from '@toolbox/cnc-core';
import type { Live } from './ctx';
import { ESCAPE_MS } from './model';

type Target = 'job' | 'jog' | 'home' | 'move';

export const ESCAPE_HINT = 'Échap encore pour annuler';

/** What a double Escape would cancel right now, or null when the machine does nothing. */
export function cancelTarget(m: Live['m']): Target | null {
  if (!(m.up && m.connected)) return null;
  if (m.job.state === 'running' || m.job.state === 'paused') return 'job';
  const s = m.status?.state;
  if (s === 'Jog') return 'jog';
  if (s === 'Home') return 'home';
  if (s === 'Run' || s === 'Hold') return 'move';
  return null;
}

/**
 * Double Escape: cancels the command in progress. Returns the keydown handler (true when it consumed the key).
 * An Escape bound to anything but `stop` is left to its binding; a `stop` binding keeps handling jogs and jobs on the first press.
 */
export function useEscapeCancel(live: { current: Live }, say: (text: string) => void) {
  const last = useRef(0);
  const armed = useRef(false);

  /** Feed hold done: the reset keeps the position, so it is sent only once the machine has stopped. */
  const settle = () => {
    if (!armed.current) return;
    const st = live.current.m.status;
    if (st?.state === 'Hold' && (st.sub ?? 0) === 0) {
      armed.current = false;
      live.current.m.realtime('reset');
      say('Mouvement annulé');
    } else if (st?.state !== 'Hold' && st?.state !== 'Run') armed.current = false;
  };
  const status = live.current.m.status;
  useEffect(settle, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = (t: Target) => {
    const { m } = live.current;
    if (t === 'job') {
      m.send({ t: 'job.stop' });
      return say('Arrêt du programme');
    }
    if (t === 'jog') {
      m.realtime('jogCancel');
      return say('Jog annulé');
    }
    if (t === 'home') {
      m.realtime('reset');
      return say('Origine annulée : « Effacer l’alarme » ensuite');
    }
    if (m.status?.state === 'Run') m.realtime('hold');
    armed.current = true;
    say('Mouvement arrêté');
    settle();
  };

  return (e: KeyboardEvent): boolean => {
    const { m, data } = live.current;
    const b = matchBinding(data.settings.keymap, e);
    if (b && b.action.kind !== 'stop') return false;
    const t = cancelTarget(m);
    if (!t || (b && t !== 'home' && t !== 'move')) {
      last.current = 0;
      return false;
    }
    e.preventDefault();
    if (e.repeat) return true;
    const now = Date.now();
    if (now - last.current > ESCAPE_MS) {
      last.current = now;
      say(ESCAPE_HINT);
      return true;
    }
    last.current = 0;
    cancel(t);
    return true;
  };
}
