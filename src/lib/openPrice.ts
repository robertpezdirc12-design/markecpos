import { parseEurToCents } from './totals';

export const MAX_OPEN_PRICE_CENTS = 99999; // 999,99 €

export function validateOpenPrice(raw: string): { ok: boolean; cents: number; error?: string } {
  const cents = parseEurToCents(raw);
  if (cents <= 0) return { ok: false, cents, error: 'Vnesite ceno večjo od 0 €.' };
  if (cents > MAX_OPEN_PRICE_CENTS) {
    return {
      ok: false,
      cents,
      error: `Cena preseče zgornjo mejo ${formatCentsForValidation(MAX_OPEN_PRICE_CENTS)}.`,
    };
  }
  return { ok: true, cents };
}

// Keeps the error message in Slovenian without importing the storage formatters into this pure helper.
function formatCentsForValidation(cents: number): string {
  return new Intl.NumberFormat('sl-SI', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}