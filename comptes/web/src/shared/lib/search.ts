import type { EnrichedOperation } from '@toolbox/comptes-core';

/** Lowercase without any whitespace, so "175,00 €" matches the locale's narrow no-break spaces. */
export const searchable = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** Whether the operation's texts or amount contain `needle` (already passed through `searchable`). */
export const matchesOp = (o: EnrichedOperation, needle: string, displayName: string, eur: (n: number, cents: boolean) => string) =>
  !needle ||
  searchable(`${displayName} ${o.merchant} ${o.name} ${o.memo} ${o.subLabel ?? ''} ${o.amount} ${eur(o.amount, true)}`).includes(needle);
