import { useRef, useState } from 'react';
import { formatNumber } from '@toolbox/cnc-core';
import { IssueList, formatDuration, toolsLabel, toolsOf, useNc, useNcProgram, type NcFile } from '../../shared/nc';
import type { GcodeTool } from '@toolbox/cnc-core';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { useToast } from '../../shared/ui/Toast';
import { NcViewer } from '../../shared/viewer';
import { GroupBar } from './GroupBar';

const range = (a: number, b: number) => `${formatNumber(Math.round(a * 10) / 10)}…${formatNumber(Math.round(b * 10) / 10)}`;

function details(f: NcFile, tools: GcodeTool[]): string {
  const b = f.cutBounds;
  return [
    toolsLabel(tools),
    `${f.lineCount.toLocaleString('fr-FR')} lignes`,
    f.lineCount ? `≈ ${formatDuration(f.seconds)}` : null,
    b ? `X ${range(b.min.x, b.max.x)} · Y ${range(b.min.y, b.max.y)} · Z ${range(b.min.z, b.max.z)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function Preview({ file, diameter }: { file: NcFile; diameter: number }) {
  const p = useNcProgram(file.id);
  if (p === 'loading') return <p className="text-sm text-c-muted">Chargement…</p>;
  if (!p) return <p className="text-sm text-c-alarm">Fichier introuvable sur cet appareil.</p>;
  return <NcViewer path={p.analysis.path} toolDiameter={diameter} />;
}

export function NcFilesPage({ onRun, onGrouped }: { onRun: (fileId: string) => void; onGrouped: (templateId: string) => void }) {
  const { files, add, remove } = useNc();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const picked = checked.flatMap((id) => files.find((f) => f.id === id && !f.noCode) ?? []);

  const importFiles = async (list: File[]) => {
    try {
      const added = await add(list);
      toast(added.length === 1 ? `${added[0]!.name} importé` : `${added.length} fichiers importés`);
    } catch (e) {
      toast(`Erreur : ${String((e as Error)?.message ?? e)}`);
    }
  };

  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Fichiers G-code">
      <div className="panel-header -mx-3 !h-9 normal-case">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide">Fichiers G-code (.nc)</h2>
        <button className="tbtn-accent ml-auto normal-case tracking-normal" onClick={() => input.current?.click()}>
          Importer des fichiers .nc…
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".nc,.ngc,.gcode,.gc,.tap,.txt"
          className="hidden"
          aria-label="Choisir des fichiers G-code"
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            e.target.value = '';
            if (list.length) void importFiles(list);
          }}
        />
      </div>
      <p className="text-xs text-c-muted">
        G-code sorti d’une FAO avec un post-processeur GRBL (Fusion : post « Grbl », un fichier par opération). Le programme part de
        l’origine pièce posée sur la machine. Les fichiers restent sur cet appareil ; réimporter un fichier du même nom le remplace. Cocher
        plusieurs fichiers pour en faire un seul programme, exécuté dans l’ordre coché.
      </p>
      <GroupBar picked={picked} onClear={() => setChecked([])} onCreated={onGrouped} />
      {files.length === 0 ? (
        <p className="text-sm text-c-muted">Aucun fichier.</p>
      ) : (
        <ul className="panel flex flex-col">
          {files.map((f) => {
            const tools = toolsOf(f, files);
            return (
              <li key={f.id} className="row flex flex-col gap-2 px-3 py-1.5" data-testid="nc-row">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex w-9 shrink-0 items-center gap-1 font-mono text-xs text-c-muted">
                    <input
                      type="checkbox"
                      className="accent-c-accent"
                      aria-label={`Sélectionner ${f.name}`}
                      disabled={f.noCode}
                      checked={checked.includes(f.id)}
                      onChange={(e) => setChecked(e.target.checked ? [...checked, f.id] : checked.filter((id) => id !== f.id))}
                    />
                    {checked.includes(f.id) ? picked.findIndex((p) => p.id === f.id) + 1 : ''}
                  </label>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{f.name}</div>
                    <div className="truncate text-xs text-c-muted">{details(f, tools)}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      className="tbtn"
                      aria-pressed={open === f.id}
                      disabled={f.noCode}
                      onClick={() => setOpen(open === f.id ? null : f.id)}
                    >
                      Aperçu 3D
                    </button>
                    <button className="tbtn-accent" disabled={f.noCode} onClick={() => onRun(f.id)}>
                      Préparer le lancement
                    </button>
                    <ConfirmButton danger question={`Supprimer « ${f.name} » ?`} onConfirm={() => void remove(f.id)}>
                      Supprimer
                    </ConfirmButton>
                  </div>
                </div>
                <IssueList issues={f.issues} />
                {open === f.id && <Preview file={f} diameter={tools[0]?.diameter ?? 3} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
