import { FilePlus2, FolderOpen, Lock } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../shared/i18n';

interface Props {
  onAddExtract: () => void;
  onImport: () => void;
  onDropFiles: (files: File[]) => void;
}

export function EmptyState({ onAddExtract, onImport, onDropFiles }: Props) {
  const { t } = useI18n();
  const [over, setOver] = useState(false);
  return (
    <div
      className={`glass mx-auto mt-10 flex max-w-2xl flex-col items-center gap-4 border-2 border-dashed p-10 text-center transition ${over ? 'border-violet-400 bg-violet-50/50 dark:bg-violet-500/10' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onDropFiles([...e.dataTransfer.files]);
      }}
    >
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-14 w-14" />
      <h1 className="text-2xl font-semibold">{t('empty.title')}</h1>
      <p className="text-slate-600 dark:text-slate-300">{t('empty.body')}</p>
      <div className="flex gap-2">
        <button className="btn-primary" onClick={onAddExtract}>
          <FilePlus2 className="h-4 w-4" /> {t('action.addExtract')}
        </button>
        <button className="btn" onClick={onImport}>
          <FolderOpen className="h-4 w-4" /> {t('empty.import')}
        </button>
      </div>
      <p className="flex items-center gap-1 text-xs text-slate-500">
        <Lock className="h-3 w-3" /> {t('empty.privacy')}
      </p>
    </div>
  );
}
