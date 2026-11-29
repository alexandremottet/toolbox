import { useMemo } from 'react';
import { gotoWorkCommands, gotoWorkZeroCommands, homeCommands, probeZCommands, zeroHereCommands, type Axis } from '@toolbox/cnc-core';
import { useData } from '../data';
import { useMachine } from './MachineProvider';

/** Machine commands shared by the control panel and the keyboard shortcuts. */
export function useMachineActions() {
  const m = useMachine();
  const { data } = useData();
  const { probe } = data.settings;
  const { sendLines, jog, clearAlarm } = m;
  return useMemo(
    () => ({
      jog,
      home: () => sendLines(homeCommands()),
      unlock: () => clearAlarm(),
      probe: () => sendLines(probeZCommands(probe)),
      zero: (axes: Axis[]) => sendLines(zeroHereCommands(axes)),
      gotoZero: (axes: Axis[]) => sendLines(gotoWorkZeroCommands(axes)),
      goto: (to: Partial<Record<Axis, number>>) => sendLines(gotoWorkCommands(to)),
    }),
    [sendLines, jog, clearAlarm, probe],
  );
}
