import type { GcodeIssue } from '@toolbox/cnc-core';

const TONE: Record<GcodeIssue['level'], string> = { danger: 'text-c-alarm', warning: 'text-c-warn', info: 'text-c-muted' };

/** Checks of an imported file, worst first. */
export function IssueList({ issues }: { issues: GcodeIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="flex flex-col gap-0.5 text-xs" aria-label="Contrôles du fichier">
      {issues.map((i) => (
        <li key={i.message} className={TONE[i.level]}>
          {i.level === 'danger' ? '⚠ ' : ''}
          {i.message}
          {i.line !== undefined ? ` (ligne ${i.line}${i.count > 1 ? `, ${i.count} fois` : ''})` : ''}
        </li>
      ))}
    </ul>
  );
}
