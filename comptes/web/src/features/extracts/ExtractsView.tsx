import { bankName, type Account, type Extract } from '@toolbox/comptes-core';
import { Eye, EyeOff, Landmark, Trash2 } from 'lucide-react';
import { Card } from '../../shared/ui/Card';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { useI18n } from '../../shared/i18n';
import { useFormat } from '../../shared/lib/format';

interface Props {
  accounts: Account[];
  extracts: Extract[];
  opCountByAccount: Record<string, number>;
  onRenameAccount: (id: string, label: string) => void;
  onExtractHidden: (id: string, hidden: boolean) => void;
  onDeleteExtract: (id: string) => void;
}

export function ExtractsView({ accounts, extracts, opCountByAccount, onRenameAccount, onExtractHidden, onDeleteExtract }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <div className="grid gap-4">
      {accounts.map((acc) => (
        <Card
          key={acc.id}
          title={
            <span className="flex items-center gap-2 normal-case">
              <Landmark className="h-4 w-4" />
              <input
                className="field w-72 font-semibold"
                value={acc.label}
                onChange={(e) => onRenameAccount(acc.id, e.target.value)}
                aria-label="Account label"
              />
            </span>
          }
          actions={
            <span className="text-xs text-slate-500">
              {t('extracts.account', { bank: bankName(acc.bankId), type: acc.acctType.toLowerCase(), n: opCountByAccount[acc.id] ?? 0 })}
              {acc.balance !== undefined &&
                ` · ${t('extracts.balance', { v: f.eur(acc.balance, true), d: f.date(acc.balanceDate ?? '') })}`}
            </span>
          }
        >
          <ul className="grid gap-2">
            {extracts
              .filter((e) => e.accountId === acc.id)
              .map((e) => (
                <ExtractRow key={e.id} extract={e} onHidden={(h) => onExtractHidden(e.id, h)} onDelete={() => onDeleteExtract(e.id)} />
              ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">{t('extracts.note')}</p>
        </Card>
      ))}
    </div>
  );
}

function ExtractRow({ extract: e, onHidden, onDelete }: { extract: Extract; onHidden: (h: boolean) => void; onDelete: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <li className={`glass-subtle flex flex-wrap items-center gap-3 px-3 py-2 ${e.hidden ? 'opacity-50' : ''}`}>
      <button className="btn" onClick={() => onHidden(!e.hidden)} title={t(e.hidden ? 'extracts.showHint' : 'extracts.hideHint')}>
        {e.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        {t(e.hidden ? 'extracts.hidden' : 'extracts.shown')}
      </button>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{e.fileName}</div>
        <div className="text-xs text-slate-500">
          {e.dtStart && e.dtEnd ? `${t('extracts.range', { from: f.date(e.dtStart), to: f.date(e.dtEnd) })} · ` : ''}
          {t('extracts.stats', { n: e.opCount, added: e.newOpCount, date: f.date(e.importedAt) })}
        </div>
      </div>
      <ConfirmButton
        label={<Trash2 className="h-4 w-4" />}
        question={t('extracts.confirm')}
        confirmLabel={t('action.remove')}
        cancelLabel={t('action.cancel')}
        onConfirm={onDelete}
      />
    </li>
  );
}
