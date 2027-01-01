import { formatCents, parseEurToCents } from './totals';

export const MAX_OPEN_PRICE_CENTS = 99999; // 999,99 €

export function validateOpenPrice(raw: string): { ok: boolean; cents: number; error?: string } {
  const cents = parseEurToCents(raw);
  if (!Number.isFinite(cents) || cents <= 0) {
    return { ok: false, cents, error: 'Vnesite ceno večjo od 0 €.' };
  }
  if (cents > MAX_OPEN_PRICE_CENTS) {
    return {
      ok: false,
      cents,
      error: `Cena presega zgornjo mejo ${formatCents(MAX_OPEN_PRICE_CENTS)}.`,
    };
  }
  return { ok: true, cents };
}