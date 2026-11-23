import { useMemo } from 'react';
import { useI18n } from '../i18n';

export interface Formatters {
  eur: (n: number, cents?: boolean) => string;
  eurCompact: (n: number) => string;
  pct: (n: number, digits?: number) => string;
  month: (ym: string) => string;
  monthLong: (ym: string) => string;
  date: (d: string) => string;
}

export function createFormatters(locale: string): Formatters {
  const eur0 = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur2 = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const month = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit' });
  const monthLong = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  return {
    eur: (n, cents = false) => (cents ? eur2 : eur0).format(n),
    eurCompact: (n) => `${compact.format(n)} €`,
    pct: (n, digits = 1) => `${(n * 100).toFixed(digits)}%`,
    month: (ym) => month.format(new Date(`${ym}-01T00:00:00`)),
    monthLong: (ym) => monthLong.format(new Date(`${ym}-01T00:00:00`)),
    date: (d) => (d ? date.format(new Date(`${d.slice(0, 10)}T00:00:00`)) : ''),
  };
}

export const useFormat = (): Formatters => {
  const { locale } = useI18n();
  return useMemo(() => createFormatters(locale), [locale]);
};
