import type { BuiltinCategoryId, CategoryGroup, CategoryId, CustomCategory } from './types';

export type { CategoryGroup };

export interface CategoryMeta {
  id: CategoryId;
  custom?: boolean;
  label: string;
  group: CategoryGroup;
  color: string;
  /** lucide-react icon name */
  icon: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'salary', label: 'Salary', group: 'income', color: '#16a34a', icon: 'Briefcase' },
  { id: 'other-income', label: 'Other income', group: 'income', color: '#22c55e', icon: 'HandCoins' },
  { id: 'refunds', label: 'Refunds & reimbursements', group: 'income', color: '#4ade80', icon: 'Undo2' },
  { id: 'internal', label: 'Internal transfers', group: 'neutral', color: '#94a3b8', icon: 'ArrowLeftRight' },
  { id: 'groceries', label: 'Groceries', group: 'expense', color: '#f97316', icon: 'ShoppingCart' },
  { id: 'bakery', label: 'Bakery & food shops', group: 'expense', color: '#fb923c', icon: 'Croissant' },
  { id: 'restaurants', label: 'Restaurants & cafés', group: 'expense', color: '#ef4444', icon: 'UtensilsCrossed' },
  { id: 'delivery', label: 'Food delivery', group: 'expense', color: '#f43f5e', icon: 'Bike' },
  { id: 'shopping', label: 'Shopping', group: 'expense', color: '#ec4899', icon: 'ShoppingBag' },
  { id: 'electronics', label: 'Electronics & tech', group: 'expense', color: '#8b5cf6', icon: 'Cpu' },
  { id: 'clothing', label: 'Clothing & sport', group: 'expense', color: '#d946ef', icon: 'Shirt' },
  { id: 'home-diy', label: 'Home & DIY', group: 'expense', color: '#a16207', icon: 'Hammer' },
  { id: 'housing', label: 'Housing & loan', group: 'expense', color: '#0ea5e9', icon: 'House' },
  { id: 'utilities', label: 'Energy & utilities', group: 'expense', color: '#eab308', icon: 'Zap' },
  { id: 'telecom', label: 'Telecom & internet', group: 'expense', color: '#06b6d4', icon: 'Wifi' },
  { id: 'subscriptions', label: 'Subscriptions & digital', group: 'expense', color: '#6366f1', icon: 'Repeat' },
  { id: 'transport', label: 'Transport & parking', group: 'expense', color: '#14b8a6', icon: 'TrainFront' },
  { id: 'car', label: 'Car & fuel', group: 'expense', color: '#0d9488', icon: 'Car' },
  { id: 'travel', label: 'Travel', group: 'expense', color: '#3b82f6', icon: 'Plane' },
  { id: 'health', label: 'Health', group: 'expense', color: '#10b981', icon: 'HeartPulse' },
  { id: 'insurance', label: 'Insurance', group: 'expense', color: '#64748b', icon: 'ShieldCheck' },
  { id: 'taxes', label: 'Taxes', group: 'expense', color: '#78716c', icon: 'Landmark' },
  { id: 'bank-fees', label: 'Bank fees', group: 'expense', color: '#71717a', icon: 'Percent' },
  { id: 'cash', label: 'Cash & checks', group: 'expense', color: '#a3a3a3', icon: 'Banknote' },
  { id: 'leisure', label: 'Leisure & culture', group: 'expense', color: '#c026d3', icon: 'Ticket' },
  { id: 'donations', label: 'Donations & memberships', group: 'expense', color: '#be185d', icon: 'HeartHandshake' },
  { id: 'transfers-out', label: 'Transfers to others', group: 'expense', color: '#475569', icon: 'Send' },
  { id: 'other', label: 'Other', group: 'expense', color: '#9ca3af', icon: 'CircleHelp' },
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<BuiltinCategoryId, CategoryMeta>;

/** Built-in + user categories, resolved by id. */
export interface CategoryRegistry {
  list: CategoryMeta[];
  get: (id: CategoryId) => CategoryMeta;
  group: (id: CategoryId) => CategoryGroup;
  has: (id: CategoryId) => boolean;
}

const FALLBACK = CATEGORY_BY_ID.other;

export function createCategoryRegistry(custom: CustomCategory[] = []): CategoryRegistry {
  const list: CategoryMeta[] = [...CATEGORIES, ...custom.map((c) => ({ ...c, custom: true }))];
  const byId = new Map<string, CategoryMeta>(list.map((c) => [c.id, c]));
  const get = (id: CategoryId) => byId.get(id) ?? FALLBACK;
  return { list, get, group: (id) => get(id).group, has: (id) => byId.has(id) };
}

export const BUILTIN_REGISTRY = createCategoryRegistry();
export const categoryGroup = (id: CategoryId): CategoryGroup => BUILTIN_REGISTRY.group(id);

export const customCategoryId = (label: string): `custom:${string}` =>
  `custom:${
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cat'
  }`;
