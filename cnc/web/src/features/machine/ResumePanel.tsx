import { useDeferredValue, useMemo } from 'react';
import { cleanGcode, resumeFrom, type GcodeTool, type ResumePlan, type Toolpath } from '@toolbox/cnc-core';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';

const TONE = { danger: 'text-c-alarm', warning: 'text-c-warn', info: 'text-c-muted' } as const;
const fmt = (n: number | undefined) => (n === undefined ? '?' : String(Math.round(n * 1000) / 1000));

/** Start line for the timeline segment `at`: 0 at the very start, the line of the next move otherwise. */
export const resumeLineAt = (path: Toolpath, at: number): number => (at <= 0 || path.count === 0 ? 0 : (path.line[Math.min(at, path.count - 1)] ?? 0));

interface Props {
  gcode: string;
  path: Toolpath;
  /** Timeline segment picked in the 3D view. */
  at: number;
  tools: GcodeTool[];
  disabled: boolean;
  onStart: (plan: ResumePlan) => void;
  onClose: () => void;
}

/** What a restart from the timeline point will send: start line, tool, preamble and warnings. */
export function ResumePanel({ gcode, path, at, tools, disabled, onStart, onClose }: Props) {
  const lines = useMemo(() => cleanGcode(gcode), [gcode]);
  const atEnd = at >= path.count;
  const line = useDeferredValue(resumeLineAt(path, at));
  const plan = useMemo(() => resumeFrom(lines, line), [lines, line]);
  const tool = plan.tool !== undefined ? tools.find((t) => t.number === plan.tool) : undefined;
  const { x, y, z } = plan.state.pos;
  const unit = plan.state.units === 20 ? 'in' : 'mm';
  const around = lines.slice(Math.max(0, line - 3), line + 4).map((text, i) => ({ n: Math.max(0, line - 3) + i, text }));
  const error = atEnd ? 'Fin du programme : rien à reprendre.' : plan.error;
  return (
    <div className="flex flex-col gap-2 border border-c-line p-2" aria-label="Reprise">
      <p className="text-sm">
        Glisser la frise de la vue 3D jusqu’au point de reprise.{' '}
        <span className="font-mono text-xs text-c-muted" data-testid="resume-line">
          Ligne {line + 1}/{lines.length} · fraise X{fmt(x)} Y{fmt(y)} Z{fmt(z)} {unit} (G{plan.state.wcs})
        </span>
      </p>
      <ol className="border border-c-line bg-c-screen p-1 font-mono text-xs text-c-screen-fg" aria-label="Lignes autour du point de reprise">
        {around.map((l) => (
          <li key={l.n} className={l.n === line ? 'bg-c-accent/30' : ''}>
            <span className="inline-block w-12 text-right text-c-muted">{l.n + 1}</span> {l.text}
          </li>
        ))}
      </ol>
      {plan.tool !== undefined && (
        <p className="text-sm font-medium">
          Outil à monter : T{plan.tool}
          {tool?.diameter !== undefined ? ` Ø${tool.diameter}` : ''}
          {tool?.label ? ` (${tool.label})` : ''}
        </p>
      )}
      {error ? (
        <p className="text-sm text-c-alarm">{error}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-0.5 text-xs" aria-label="Alertes de reprise">
            {plan.warnings.map((w) => (
              <li key={w.message} className={TONE[w.level]}>
                {w.level === 'danger' ? '⚠ ' : ''}
                {w.message}
              </li>
            ))}
          </ul>
          {plan.preamble.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-c-muted">Préambule envoyé avant la ligne {line + 1} :</span>
              <pre className="border border-c-line bg-c-screen p-1 font-mono text-xs text-c-screen-fg" data-testid="resume-preamble">
                {plan.preamble.join('\n')}
              </pre>
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <ConfirmButton
          className="tbtn-accent"
          disabled={disabled || !!error || line !== resumeLineAt(path, at)}
          question={`Reprendre à la ligne ${line + 1}${plan.tool !== undefined ? ` avec T${plan.tool} montée` : ''} ?`}
          onConfirm={() => onStart(plan)}
        >
          Reprendre ici
        </ConfirmButton>
        <button className="tbtn" onClick={onClose}>
          Annuler la reprise
        </button>
      </div>
    </div>
  );
}
