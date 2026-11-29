import { customCategoryId, type CategoryGroup, type CustomCategory } from '@toolbox/comptes-core';
import { useState } from 'react';
import { useI18n } from '../../shared/i18n';
import { ICONS } from './icons';
import { Modal } from '../../shared/ui/Modal';
import { Segmented } from '../../shared/ui/Segmented';

const PALETTE = ['#8b5cf6', '#06b6d4', '#f97316', '#ef4444', '#10b981', '#eab308', '#ec4899', '#3b82f6', '#a16207', '#64748b'];

interface Props {
  initial?: CustomCategory;
  existingIds: string[];
  onSave: (c: CustomCategory) => void;
  onClose: () => void;
}

export function CategoryForm({ initial, existingIds, onSave, onClose }: Props) {
  const { t } = useI18n();
  const [label, setLabel] = useState(initial?.label ?? '');
  const [color, setColor] = useState(initial?.color ?? PALETTE[0]!);
  const [icon, setIcon] = useState(initial?.icon ?? 'Sparkles');
  const [group, setGroup] = useState<CategoryGroup>(initial?.group ?? 'expense');

  const save = () => {
    if (!label.trim()) return;
    let id = initial?.id ?? customCategoryId(label);
    for (let i = 2; !initial && existingIds.includes(id); i++) id = `${customCategoryId(label)}-${i}` as CustomCategory['id'];
    onSave({ id, label: label.trim(), color, icon, group });
    onClose();
  };

  return (
    <Modal
      title={initial ? initial.label : t('cat.new')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t('action.cancel')}
          </button>
          <button className="btn-primary" onClick={save} disabled={!label.trim()}>
            {t('action.save')}
          </button>
        </>
      }
    >
      <div className="grid gap-3 text-sm">
        <label className="grid gap-1">
          {t('cat.form.label')}
          <input
            className="field"
            value={label}
            autoFocus
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
        </label>
        <div className="grid gap-1">
          {t('cat.form.group')}
          <Segmented<CategoryGroup>
            value={group}
            onChange={setGroup}
            options={[
              { value: 'expense', label: t('group.expense') },
              { value: 'income', label: t('group.income') },
              { value: 'neutral', label: t('group.neutral') },
            ]}
          />
        </div>
        <div className="grid gap-1">
          {t('cat.form.color')}
          <div className="flex flex-wrap items-center gap-2">
            {PALETTE.map((c) => (
              <button
                key={c}
                aria-label={c}
                onClick={() => setColor(c)}
                className={`h-6 w-6 cursor-pointer rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-slate-400' : ''}`}
                style={{ background: c }}
              />
            ))}
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-10 cursor-pointer rounded" />
          </div>
        </div>
        <div className="grid gap-1">
          {t('cat.form.icon')}
          <div className="flex flex-wrap gap-1">
            {Object.entries(ICONS).map(([name, Icon]) => (
              <button
                key={name}
                title={name}
                onClick={() => setIcon(name)}
                className={`cursor-pointer rounded-lg p-1.5 ${icon === name ? 'bg-white shadow dark:bg-white/15' : 'opacity-60 hover:opacity-100'}`}
              >
                <Icon className="h-4 w-4" style={{ color: icon === name ? color : undefined }} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
