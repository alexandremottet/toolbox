import { comboLabel, type Issue } from '@toolbox/cnc-core';
import type { Entry } from './model';

export function EntryOverlay({
  entry,
  summary,
  onClose,
}: {
  entry: Entry;
  summary: { lines: number; errors: Issue[] } | null;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={() => onClose()}
      data-testid="entry-overlay"
    >
      <div
        role="dialog"
        aria-label="Saisie des paramètres"
        className="panel w-full max-w-2xl border-2 border-c-accent p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-3xl font-bold">
          Lancer « {entry.template.name} » — {entry.where}
        </p>
        <ul className="mt-6 flex flex-col gap-2">
          {entry.params.map((p, i) => {
            const active = entry.stage === 'input' && i === entry.idx;
            return (
              <li
                key={p.key}
                className={`flex items-baseline gap-3 border-l-4 px-3 py-2 ${active ? 'border-l-c-accent bg-c-hl-soft' : 'border-l-transparent'}`}
                aria-current={active}
              >
                <span className="min-w-0 flex-1 truncate text-xl">
                  {p.label}
                  {(p.min !== undefined || p.max !== undefined) && (
                    <span className="ml-2 text-sm text-c-muted">
                      ({p.min ?? '…'} à {p.max ?? '…'})
                    </span>
                  )}
                </span>
                <span
                  className={`min-w-28 text-right font-mono text-3xl tabular-nums ${active ? '' : 'text-c-muted'}`}
                  data-testid={active ? 'entry-active' : undefined}
                >
                  {active && entry.buf !== '' ? entry.buf : (entry.vals[p.key] ?? p.default)}
                  {active && <span className="cnc-caret">▏</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {entry.error && (
          <p role="alert" className="mt-3 text-lg text-c-alarm">
            {entry.error}
          </p>
        )}
        {entry.stage === 'input' ? (
          <p className="mt-6 text-center text-lg text-c-muted">
            Chiffres 0-9 · Entrée : valider et passer au suivant · ↑/↓ : changer de paramètre · Échap : annuler
          </p>
        ) : (
          <div className="mt-6 text-center">
            <p className="font-mono text-base text-c-muted">{summary?.lines ?? 0} lignes de G-code</p>
            {summary?.errors.map((i, k) => (
              <p key={k} className="text-base text-c-alarm">
                Erreur : {i.message}
              </p>
            ))}
            <p className="mt-3 text-xl">
              Entrée ou <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(entry.binding)}</kbd>{' '}
              {entry.mode === 'step' ? 'pour commencer le pas à pas' : 'pour lancer'} · Échap pour annuler
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
