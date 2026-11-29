import {
  createCategoryRegistry,
  type CategoryGroup,
  type CategoryId,
  type CategoryRegistry,
  type CustomCategory,
} from '@toolbox/comptes-core';
import type { LucideIcon } from 'lucide-react';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useI18n, type MessageKey } from '../../shared/i18n';
import { iconByName } from './icons';

export interface CategoryView {
  id: CategoryId;
  label: string;
  color: string;
  Icon: LucideIcon;
  group: CategoryGroup;
  custom: boolean;
}

export interface Categories {
  registry: CategoryRegistry;
  list: CategoryView[];
  get: (id: CategoryId) => CategoryView;
}

const Ctx = createContext<Categories | null>(null);

/** Category registry (built-in + custom) with translated labels and icons. */
export function CategoriesProvider({ custom, children }: { custom: CustomCategory[]; children: ReactNode }) {
  const { t } = useI18n();
  const value = useMemo<Categories>(() => {
    const registry = createCategoryRegistry(custom);
    const toView = (id: CategoryId): CategoryView => {
      const m = registry.get(id);
      return {
        id: m.id,
        label: m.custom ? m.label : t(`cat.${m.id}` as MessageKey),
        color: m.color,
        Icon: iconByName(m.icon),
        group: m.group,
        custom: !!m.custom,
      };
    };
    const list = registry.list.map((c) => toView(c.id));
    const byId = new Map(list.map((c) => [c.id, c]));
    return { registry, list, get: (id) => byId.get(id) ?? toView(id) };
  }, [custom, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCategories = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('CategoriesProvider missing');
  return v;
};
