import { useEffect, useState } from 'react';
import type { Toolpath, Vec3 } from '@toolbox/cnc-core';
import { Toolpath3D, toolAt } from './Toolpath3D';

interface Props {
  path: Toolpath;
  toolDiameter: number;
  /** Machine running this file: progress and real tool position instead of the simulation. */
  live?: { done: number; tool: Vec3 | null } | null;
  /** Current machine position (work coordinates), shown next to the simulated tool. */
  machine?: Vec3 | null;
  className?: string;
}

const SPEEDS = [1, 5, 25, 100, 500];

/** 3D view with a simulation slider (play / step), or the live job when `live` is given. */
export function NcViewer({ path, toolDiameter, live, machine, className }: Props) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(25);

  useEffect(() => {
    setAt(0);
    setPlaying(false);
  }, [path]);

  useEffect(() => {
    if (!playing || live) return;
    const id = setInterval(() => {
      setAt((k) => {
        const next = Math.min(path.count, k + speed);
        if (next >= path.count) setPlaying(false);
        return next;
      });
    }, 30);
    return () => clearInterval(id);
  }, [playing, speed, path, live]);

  const done = live ? live.done : at;
  const tool = live ? live.tool : toolAt(path, at);
  return (
    <div className="flex flex-col gap-2">
      <Toolpath3D path={path} done={done} tool={tool} machine={live ? null : machine} toolDiameter={toolDiameter} className={className} />
      {live ? (
        <p className="font-mono text-xs text-c-muted">
          En direct : {live.done}/{path.count} segments · fraise à la position machine
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            className="tbtn"
            onClick={() => {
              if (at >= path.count) setAt(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? 'Pause' : 'Simuler'}
          </button>
          <input
            type="range"
            className="min-w-32 flex-1"
            aria-label="Avancement de la simulation"
            min={0}
            max={path.count}
            value={at}
            onChange={(e) => {
              setPlaying(false);
              setAt(Number(e.target.value));
            }}
          />
          <select className="tfield" aria-label="Vitesse de simulation" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                ×{s}
              </option>
            ))}
          </select>
          <span className="font-mono text-xs text-c-muted">
            {at}/{path.count}
          </span>
          {machine && (
            <span className="font-mono text-xs text-c-muted" title="Position actuelle de la machine (WPos), en fil de fer">
              Machine X{machine.x.toFixed(2)} Y{machine.y.toFixed(2)} Z{machine.z.toFixed(2)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
