import { useMemo } from 'react';
import { homeCommands, jogCommand, probeZCommands, unlockCommands, zeroHereCommands, type Axis } from '@toolbox/cnc-core';
import { useData } from '../data';
import { useMachine } from './MachineProvider';

/** Machine commands shared by the control panel and the keyboard shortcuts. */
export function useMachineActions() {
  const m = useMachine();
  const { data } = useData();
  const { jog, probe } = data.settings;
  const { sendLines, step } = m;
  return useMemo(
    () => ({
      jog(axis: Axis, dir: 1 | -1) {
        const cmd = jogCommand({ [axis]: dir * step }, axis === 'z' ? jog.feedZ : jog.feedXY);
        if (cmd) sendLines([cmd]);
      },
      home: () => sendLines(homeCommands()),
      unlock: () => sendLines(unlockCommands()),
      probe: () => sendLines(probeZCommands(probe)),
      zero: (axes: Axis[]) => sendLines(zeroHereCommands(axes)),
    }),
    [sendLines, step, jog.feedXY, jog.feedZ, probe],
  );
}
