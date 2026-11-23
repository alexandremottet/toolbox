import { Check, Pencil } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from './ui/IconButton';

interface Props {
  value: string;
  onSave: (v: string) => void;
  label: string;
  className?: string;
}

/** Text that turns into an input on demand. Empty value resets. */
export function InlineEdit({ value, onSave, label, className = '' }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null)
    return (
      <span className={`group inline-flex min-w-0 items-center gap-1 ${className}`}>
        <span className="truncate" title={value}>
          {value}
        </span>
        <span className="opacity-0 transition group-hover:opacity-100">
          <IconButton icon={Pencil} label={label} onClick={() => setDraft(value)} />
        </span>
      </span>
    );
  const commit = () => {
    onSave(draft.trim());
    setDraft(null);
  };
  return (
    <form
      className="flex min-w-0 items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        commit();
      }}
    >
      <input
        className="field min-w-0 flex-1"
        value={draft}
        autoFocus
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        aria-label={label}
      />
      <IconButton icon={Check} label={label} onClick={commit} />
    </form>
  );
}
