import { useMemo } from 'react';
import { homeCommands, probeZCommands, unlockCommands, zeroHereCommands, type Axis } from '@toolbox/cnc-core';
import { useData } from '../data';
import { useMachine } from './MachineProvider';

/** Machine commands shared by the control panel and the keyboard shortcuts. */
export function useMachineActions() {
  const m = useMachine();
  const { data } = useData();
  const { probe } = data.settings;
  const { sendLines, jog } = m;
  return useMemo(
    () => ({
      /** Returns why the jog was refused, else null. */
      jog,
      home: () => sendLines(homeCommands()),
      unlock: () => sendLines(unlockCommands()),
      probe: () => sendLines(probeZCommands(probe)),
      zero: (axes: Axis[]) => sendLines(zeroHereCommands(axes)),
    }),
    [sendLines, jog, probe],
  );
}
