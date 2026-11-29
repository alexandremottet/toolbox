import type { CategoryId, MerchantTotal } from '@toolbox/comptes-core';

/** Callbacks shared by views that edit merchants; must stay referentially stable. */
export interface MerchantActions {
  onCategory: (merchantKey: string, category: CategoryId | null) => void;
  onRename: (merchantKey: string, label: string | null) => void;
  onEditLogo: (merchant: MerchantTotal) => void;
}
