import { OPTION_KEYS, OPTION_LABELS, OPTION_LEVEL_LABEL, type OptionKey, type OptionLevel, type ResolvedOptions } from '@toolbox/cnc-core';

const PARENT: Record<OptionLevel, OptionLevel | null> = { global: null, project: 'global', control: 'project' };
const BACK_TO: Record<OptionLevel, string> = { global: 'aux réglages globaux', project: 'au réglage du projet', control: '' };

/** Machine options at one level: a value set here shows ✕ to fall back to the level above, an inherited one says where it comes from. */
export function MachineOptionRows({ level, resolved, onChange }: { level: OptionLevel; resolved: ResolvedOptions; onChange: (key: OptionKey, value: boolean | undefined) => void }) {
  const parent = PARENT[level];
  return (
    <ul className="flex flex-col gap-2" aria-label="Options machine">
      {OPTION_KEYS.map((k) => {
        const { label, hint } = OPTION_LABELS[k];
        const from = resolved.from[k];
        const own = from === level;
        return (
          <li key={k} className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 accent-c-accent" aria-label={label} checked={resolved.values[k]} onChange={(e) => onChange(k, e.target.checked)} />
            <span className="min-w-0 flex-1">
              <span className={own || !parent ? 'font-medium' : ''}>{label}</span>
              <span className="block text-xs text-c-muted">{hint}</span>
            </span>
            {parent &&
              (own ? (
                <button className="tbtn !px-2" aria-label={`${label} : revenir ${BACK_TO[parent]}`} title={`Revenir ${BACK_TO[parent]}`} onClick={() => onChange(k, undefined)}>
                  ✕
                </button>
              ) : (
                <span className="shrink-0 text-xs text-c-muted" data-testid={`option-from-${k}`}>
                  {OPTION_LEVEL_LABEL[from]}
                </span>
              ))}
          </li>
        );
      })}
    </ul>
  );
}
