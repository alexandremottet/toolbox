import { useRef, useState, type ReactNode } from 'react';
import { downloadText } from '@toolbox/platform';
import {
  PROGRAM_FILE_EXT,
  exportProgramFile,
  importLibraryProgram,
  importPointing,
  parseProgramFile,
  type CncData,
  type PointingDecision,
  type PointingMeta,
  type Template,
} from '@toolbox/cnc-core';
import { useData } from '../data';
import { useToast } from '../ui/Toast';

const DONE: Record<'added' | 'replaced' | 'kept' | 'both', string> = {
  added: 'Pointage importé',
  replaced: 'Pointage remplacé',
  kept: 'Version conservée',
  both: 'Pointage ajouté en copie',
};

const fileName = (t: Template) => `${t.name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'programme'}${PROGRAM_FILE_EXT}`;

/** Downloads a template as a .cncprog.json file. */
export const downloadProgram = (t: Template, meta?: PointingMeta) => downloadText(fileName(t), exportProgramFile(t, meta), 'application/json');

interface Pending {
  program: Template;
  meta?: PointingMeta;
  existing: Template;
}

/** Imports a .cncprog.json: pointings to Pointages (conflict dialog when edited), other programs to the library. */
export function useProgramImport(): { pick: () => void; input: ReactNode; dialog: ReactNode } {
  const { data, update } = useData();
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const applyPointing = (program: Template, meta: PointingMeta | undefined, decision?: PointingDecision) => {
    const r = importPointing(data, program, meta, decision);
    if (r.status === 'conflict') return setPending({ program, meta, existing: r.existing });
    update((d: CncData) => importPointing(d, program, meta, decision).data);
    toast(DONE[r.status]);
  };

  const importFile = async (file: File) => {
    try {
      const { program, meta } = parseProgramFile(await file.text());
      if (program.kind === 'pointing') return applyPointing(program, meta);
      const replaced = importLibraryProgram(data, program).replaced;
      update((d) => importLibraryProgram(d, program).data);
      toast(replaced ? 'Programme remplacé dans la bibliothèque' : 'Programme ajouté à la bibliothèque');
    } catch (e) {
      toast(`Erreur : ${String((e as Error)?.message ?? e)}`);
    }
  };

  const decide = (decision: PointingDecision) => {
    if (!pending) return;
    setPending(null);
    applyPointing(pending.program, pending.meta, decision);
  };

  const input = (
    <input
      ref={ref}
      type="file"
      accept=".json,application/json"
      className="hidden"
      aria-label="Fichier programme"
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) void importFile(f);
      }}
    />
  );

  const dialog = pending && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Pointage modifié">
      <div className="panel flex max-w-md flex-col gap-3 p-5">
        <h2 className="text-lg font-semibold">Pointage modifié</h2>
        <p className="text-sm">
          « {pending.existing.name} » a été modifié depuis son import. Le fichier en apporte une nouvelle version depuis Prépa CNC.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button className="tbtn" onClick={() => decide('keep')}>
            Garder ma version
          </button>
          <button className="tbtn-danger" onClick={() => decide('replace')}>
            Remplacer
          </button>
          <button className="tbtn-accent" onClick={() => decide('both')}>
            Garder les deux
          </button>
        </div>
      </div>
    </div>
  );

  return { pick: () => ref.current?.click(), input, dialog };
}
