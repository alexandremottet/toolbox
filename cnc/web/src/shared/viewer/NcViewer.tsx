import { useEffect, useState, type KeyboardEvent } from 'react';
import { formatSeconds, segmentsDone, snapSegment, type GcodeMark, type Toolpath, type Vec3 } from '@toolbox/cnc-core';
import { Toolpath3D, toolAt } from './Toolpath3D';

interface Props {
  path: Toolpath;
  toolDiameter: number;
  /** Machine running this file: progress and real tool position instead of the simulation. */
  live?: { done: number; tool: Vec3 | null } | null;
  /** Current machine position (work coordinates), shown next to the simulated tool. */
  machine?: Vec3 | null;
  /** Tool changes and pauses drawn on the timeline. */
  marks?: GcodeMark[];
  /** Resume mode: the timeline picks the start segment, snapped to the start of its line. */
  resume?: { at: number; onAt: (at: number) => void } | null;
  className?: string;
}

const SPEEDS = [1, 5, 25, 100, 500];
const timeAt = (path: Toolpath, k: number): number => (k > 0 ? (path.time[Math.min(k, path.count) - 1] ?? 0) : 0);

/** 3D view with a timeline (play / step / scrub), the live job when `live` is given, or the resume pick. */
export function NcViewer({ path, toolDiameter, live, machine, marks, resume, className }: Props) {
  const [sim, setSim] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(25);

  useEffect(() => {
    setSim(0);
    setPlaying(false);
  }, [path]);

  useEffect(() => {
    if (!playing || live || resume) return;
    const id = setInterval(() => {
      setSim((k) => {
        const next = Math.min(path.count, k + speed);
        if (next >= path.count) setPlaying(false);
        return next;
      });
    }, 30);
    return () => clearInterval(id);
  }, [playing, speed, path, live, resume]);

  const at = resume ? resume.at : sim;
  const setAt = (k: number) => {
    setPlaying(false);
    if (resume) resume.onAt(snapSegment(path, k));
    else setSim(k);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!resume) return;
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    resume.onAt(snapSegment(path, at, dir));
  };
  const done = live ? live.done : at;
  const tool = live ? live.tool : toolAt(path, at);
  const total = timeAt(path, path.count);
  const elapsed = timeAt(path, at);
  return (
    <div className="flex flex-col gap-2">
      <Toolpath3D path={path} done={done} tool={tool} machine={live ? null : machine} toolDiameter={toolDiameter} className={className} />
      {live ? (
        <p className="font-mono text-xs text-c-muted">
          En direct : {live.done}/{path.count} segments · fraise à la position machine
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {!resume && (
              <button
                className="tbtn"
                onClick={() => {
                  if (sim >= path.count) setSim(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? 'Pause' : 'Simuler'}
              </button>
            )}
            <div className="relative min-w-32 flex-1">
              <input
                type="range"
                className="w-full"
                aria-label={resume ? 'Point de reprise' : 'Avancement de la simulation'}
                min={0}
                max={path.count}
                value={at}
                onKeyDown={onKey}
                onChange={(e) => setAt(Number(e.target.value))}
              />
              {path.count > 0 &&
                marks?.map((m, i) => {
                  const k = segmentsDone(path, m.line);
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`absolute -top-1.5 h-2 w-1.5 -translate-x-1/2 ${m.kind === 'tool' ? 'bg-c-accent' : 'bg-c-warn'}`}
                      style={{ left: `${(k / path.count) * 100}%` }}
                      title={`${m.label} (ligne ${m.line + 1})`}
                      aria-label={`Aller à ${m.label} (ligne ${m.line + 1})`}
                      onClick={() => setAt(k)}
                    />
                  );
                })}
            </div>
            {!resume && (
              <select className="tfield" aria-label="Vitesse de simulation" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    ×{s}
                  </option>
                ))}
              </select>
            )}
            <span className="font-mono text-xs text-c-muted">
              {at}/{path.count}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-3 font-mono text-xs text-c-muted">
            {total > 0 && (
              <span data-testid="timeline-time">
                {formatSeconds(elapsed)} écoulé · reste {formatSeconds(Math.max(0, total - elapsed))}
              </span>
            )}
            {resume && <span>← → : un déplacement</span>}
            {machine && (
              <span title="Position actuelle de la machine (WPos), en fil de fer">
                Machine X{machine.x.toFixed(2)} Y{machine.y.toFixed(2)} Z{machine.z.toFixed(2)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
