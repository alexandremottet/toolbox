import type { MerchantLabelKey } from '@toolbox/comptes-core';
import type { Translate } from '../../shared/i18n';

/** Display name: translated built-in label or merchant name. */
export const merchantName = (m: { merchant: string; labelKey?: MerchantLabelKey; labelParam?: string }, t: Translate, locale?: string) =>
  m.labelKey ? t(`merchant.${m.labelKey}`, { n: formatParam(m.labelKey, m.labelParam, locale) }) : m.merchant;

const formatParam = (key: MerchantLabelKey, param = '', locale?: string) =>
  key === 'recurringCheck' ? Number(param).toLocaleString(locale, { style: 'currency', currency: 'EUR' }) : param;
