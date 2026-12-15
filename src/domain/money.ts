import type { Paise } from './types';

export function formatINR(p: Paise): string {
  const whole = p % 100 === 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2,
  }).format(p / 100);
}

/** Parses what a shopkeeper types ("45", "45.5", "1,250"). Returns null if it is not a valid price. */
export function parseRupees(input: string): Paise | null {
  const s = input.replace(/[₹,\s]/g, '');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  const [r, f = ''] = s.split('.');
  const paise = Number(r) * 100 + Number(f.padEnd(2, '0'));
  return paise > 0 ? paise : null;
}
