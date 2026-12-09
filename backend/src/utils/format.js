import { DEFAULT_CURRENCY, DEFAULT_LOCALE, DEFAULT_TIMEZONE } from '@placepilot/backend/constants';

export function formatCurrency(amount, currency = DEFAULT_CURRENCY, locale = DEFAULT_LOCALE) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(Number(amount));
  } catch {
    return `${currency} ${Number(amount).toLocaleString()}`;
  }
}

export function formatDateTime(dateInput, timezone = DEFAULT_TIMEZONE, locale = DEFAULT_LOCALE, options = {}) {
  if (!dateInput) return '—';
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timezone || DEFAULT_TIMEZONE,
      dateStyle: options.dateStyle || 'medium',
      timeStyle: options.timeStyle,
      ...options,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function safePercent(numerator, denominator, precision = 1) {
  const num = Number(numerator);
  const den = Number(denominator);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) {
    return 0;
  }
  const factor = 10 ** precision;
  return Math.round(((num / den) * 100) * factor) / factor;
}

export function slugifyUsername(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}
