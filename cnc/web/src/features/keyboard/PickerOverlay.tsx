import type { Picker } from './model';

export function PickerOverlay({ picker, onClose }: { picker: Picker; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={() => onClose()}
      data-testid="picker-overlay"
    >
      <div
        role="dialog"
        aria-label={picker.title}
        className="panel w-full max-w-2xl border-2 border-c-accent p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-3xl font-bold">{picker.title}</p>
        <ul className="mt-6 flex max-h-[60vh] flex-col gap-1 overflow-y-auto" role="listbox" aria-label={picker.title}>
          {picker.items.map((it, k) => {
            const sel = k === picker.idx;
            return (
              <li
                key={it.id}
                role="option"
                aria-selected={sel}
                ref={sel ? (el) => el?.scrollIntoView?.({ block: 'nearest' }) : undefined}
                className={`flex items-baseline gap-3 border-l-4 px-3 py-1.5 ${sel ? 'border-l-c-accent bg-c-hl-soft font-bold' : 'border-l-transparent text-c-muted'}`}
              >
                <span className="min-w-0 flex-1 truncate text-xl">{it.label}</span>
                <span className="text-sm">{it.sub}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-center text-lg text-c-muted">↑/↓ : choisir · Entrée : valider · Échap : annuler</p>
      </div>
    </div>
  );
}
