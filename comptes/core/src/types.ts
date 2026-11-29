import type { RawOperation } from '@toolbox/ofx';
import type { MerchantLookup } from '@toolbox/merchant-lookup';

export type { ParsedAccount, ParsedExtract, RawOperation } from '@toolbox/ofx';
export type { MerchantLookup } from '@toolbox/merchant-lookup';

export type BuiltinCategoryId =
  | 'salary'
  | 'other-income'
  | 'refunds'
  | 'internal'
  | 'groceries'
  | 'bakery'
  | 'restaurants'
  | 'delivery'
  | 'shopping'
  | 'electronics'
  | 'clothing'
  | 'home-diy'
  | 'housing'
  | 'utilities'
  | 'telecom'
  | 'subscriptions'
  | 'transport'
  | 'car'
  | 'travel'
  | 'health'
  | 'insurance'
  | 'taxes'
  | 'bank-fees'
  | 'cash'
  | 'leisure'
  | 'donations'
  | 'transfers-out'
  | 'other';

/** Built-in category or user-defined one (`custom:<slug>`). */
export type CategoryId = BuiltinCategoryId | `custom:${string}`;

export type CategoryGroup = 'income' | 'expense' | 'neutral';

export interface CustomCategory {
  id: `custom:${string}`;
  label: string;
  color: string;
  /** lucide-react icon name */
  icon: string;
  group: CategoryGroup;
}

/** Secondary label inside a category, assigned when `pattern` matches the operation name or memo. */
export interface SubLabelRule {
  id: string;
  category: CategoryId;
  label: string;
  pattern: string;
}

/** Logo picked by the user: embedded image (data URL) or remote URL when the source forbids embedding. */
export interface LogoChoice {
  kind: 'data' | 'url';
  value: string;
  source: string;
}

/** Source tag of logos found automatically online (not picked by the user). */
export const AUTO_LOGO_SOURCE = 'auto';

/** Current view state, mirrored in the URL and exported with app data. */
export type UiState = Record<string, string>;

export type OperationKind =
  | 'card'
  | 'card-refund'
  | 'direct-debit'
  | 'transfer-out'
  | 'transfer-in'
  | 'loan'
  | 'fee'
  | 'check'
  | 'cash'
  | 'cancel'
  | 'interest'
  | 'other';

export interface Account {
  id: string;
  bankId: string;
  branchId: string;
  acctId: string;
  acctType: string;
  currency: string;
  label: string;
  balance?: number;
  balanceDate?: string;
}

export interface Extract {
  id: string;
  fileName: string;
  importedAt: string;
  accountId: string;
  dtStart?: string;
  dtEnd?: string;
  opCount: number;
  newOpCount: number;
  hidden: boolean;
}

/** Stored operation: raw data only, classification is derived at load time. */
export interface Operation extends RawOperation {
  id: string;
  accountId: string;
  sources: string[];
}

export interface Overrides {
  merchantCategory: Record<string, CategoryId>;
  opCategory: Record<string, CategoryId>;
  merchantDomain: Record<string, string>;
  merchantLabel: Record<string, string>;
  opSubLabel: Record<string, string>;
}

export type LogoProvider = 'google' | 'duckduckgo' | 'off';

export interface Settings {
  selfNames: string[];
  logoProvider: LogoProvider;
  /** Identify unknown merchants with online open-data services (merchant label only). */
  onlineLookup: boolean;
  /** Enabled state per lookup provider id (missing = enabled). */
  lookupProviders: Record<string, boolean>;
  /** Salary received on or after this day of the month counts for the next month (0 = off). */
  salaryNextMonthFromDay: number;
}

/** Built-in merchants whose label is translated by the UI. */
export type MerchantLabelKey = 'self' | 'loan' | 'checks' | 'recurringCheck' | 'cash' | 'interest';

export const APP_DATA_FORMAT = 'comptes-app-data';
export const APP_DATA_VERSION = 1;

export interface AppData {
  format: typeof APP_DATA_FORMAT;
  version: typeof APP_DATA_VERSION;
  createdAt: string;
  updatedAt: string;
  accounts: Record<string, Account>;
  extracts: Extract[];
  operations: Operation[];
  hiddenOps: string[];
  overrides: Overrides;
  settings: Settings;
  lookups: Record<string, MerchantLookup>;
  customCategories: CustomCategory[];
  subLabelRules: SubLabelRule[];
  logos: Record<string, LogoChoice>;
  ui: UiState;
}

/** Operation enriched with derived classification. */
export interface EnrichedOperation extends Operation {
  kind: OperationKind;
  merchantKey: string;
  merchant: string;
  brandId?: string;
  domain?: string;
  labelKey?: MerchantLabelKey;
  labelParam?: string;
  /** Online lookup query when merchant could be identified online. */
  lookupQuery?: { text: string; city?: string };
  lookup?: MerchantLookup;
  logo?: LogoChoice;
  category: CategoryId;
  subLabel?: string;
  /** Date used for periods and months: the operation date, or the 1st of next month for a late salary. */
  periodDate: string;
  visible: boolean;
  hidden: boolean;
}
