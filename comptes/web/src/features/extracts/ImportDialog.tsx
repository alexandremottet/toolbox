import { Modal } from '../../shared/ui/Modal';
import { useI18n } from '../../shared/i18n';

interface Props {
  fileName: string;
  onChoose: (mode: 'replace' | 'merge') => void;
  onCancel: () => void;
}

export function ImportDialog({ fileName, onChoose, onCancel }: Props) {
  const { t } = useI18n();
  return (
    <Modal
      title={t('import.title', { file: fileName })}
      onClose={onCancel}
      footer={
        <>
          <button className="btn" onClick={onCancel}>
            {t('action.cancel')}
          </button>
          <button className="btn" onClick={() => onChoose('replace')}>
            {t('import.replace')}
          </button>
          <button className="btn-primary" onClick={() => onChoose('merge')}>
            {t('import.merge')}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('import.body')}</p>
    </Modal>
  );
}
