import { normalizeText } from '@toolbox/merchant-lookup';
import type { Operation, RawOperation } from './types';

/** Below this share of operations found again in the overlapping dates, the new extract looks inconsistent. */
export const OVERLAP_MIN_CONFIDENCE = 0.9;

export interface OverlapCheck {
  accountId: string;
  from: string;
  to: string;
  /** Operations expected on both sides: the larger of the two counts within the overlapping dates. */
  expected: number;
  matched: number;
  /** matched / expected, 0..1. */
  confidence: number;
}

/** Same day, same amount, same label: what identifies an operation when the bank changed its FITID. */
export const contentKey = (o: Pick<RawOperation, 'date' | 'amount' | 'name'>) =>
  `${o.date}|${Math.round(o.amount * 100)}|${normalizeText(o.name).replace(/\s+/g, ' ').trim()}`;

/** Pool of existing operations by content key; each one can absorb a single incoming operation. */
export function contentPool(ops: Operation[]) {
  const pool = new Map<string, Operation[]>();
  for (const o of ops) pool.set(contentKey(o), [...(pool.get(contentKey(o)) ?? []), o]);
  return {
    take: (o: Pick<RawOperation, 'date' | 'amount' | 'name'>) => pool.get(contentKey(o))?.shift(),
    remove: (o: Operation) => {
      const list = pool.get(contentKey(o));
      const i = list?.indexOf(o) ?? -1;
      if (i >= 0) list!.splice(i, 1);
    },
  };
}

const range = (dates: string[]) =>
  dates.reduce<[string, string]>(([lo, hi], d) => [d < lo ? d : lo, d > hi ? d : hi], [dates[0]!, dates[0]!]);

/** How well the incoming operations agree with the known ones on the dates both cover; undefined without overlap. */
export function overlapCheck(
  accountId: string,
  existing: Operation[],
  incoming: RawOperation[],
  isMatched: (o: RawOperation) => boolean,
): OverlapCheck | undefined {
  if (!existing.length || !incoming.length) return undefined;
  const [eLo, eHi] = range(existing.map((o) => o.date));
  const [iLo, iHi] = range(incoming.map((o) => o.date));
  const from = eLo > iLo ? eLo : iLo;
  const to = eHi < iHi ? eHi : iHi;
  if (from > to) return undefined;
  const inside = (d: string) => d >= from && d <= to;
  const newIn = incoming.filter((o) => inside(o.date));
  const expected = Math.max(newIn.length, existing.filter((o) => inside(o.date)).length);
  if (!expected) return undefined;
  const matched = newIn.filter(isMatched).length;
  return { accountId, from, to, expected, matched, confidence: matched / expected };
}
