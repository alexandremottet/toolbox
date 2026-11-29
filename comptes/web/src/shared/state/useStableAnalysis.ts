import type { Analysis } from '@toolbox/comptes-core';
import { useStableItems, useStableObject, useStableValue } from '../lib/stable';

/** Analysis whose unchanged parts keep their identity across recomputations, so memoised charts and rows skip. */
export function useStableAnalysis(a: Analysis): Analysis {
  return useStableObject({
    ...a,
    months: useStableValue(a.months),
    expensesByCategory: useStableItems(a.expensesByCategory, (c) => c.category),
    incomeByCategory: useStableItems(a.incomeByCategory, (c) => c.category),
    byMonth: useStableItems(a.byMonth, (m) => m.month),
    byYear: useStableItems(a.byYear, (y) => y.year),
    byMerchant: useStableItems(a.byMerchant, (m) => m.merchantKey),
    incomeByMerchant: useStableItems(a.incomeByMerchant, (m) => m.merchantKey),
  });
}
