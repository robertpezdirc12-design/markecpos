import type { Order, RestaurantSettings } from '../types';

/**
 * Naslednja številka računa mora biti enolična tudi, če se `nextReceiptNumber`
 * pozabi ustaviti ali če v evidenci že obstaja z enako številko.
 */
export function nextReceiptNumber(orders: Order[], settings: RestaurantSettings): number {
  const prefix = settings.receiptPrefix || 'RAC';
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-(\\d+)$`);
  const base =
    Number.isFinite(settings.nextReceiptNumber) && settings.nextReceiptNumber > 0
      ? Math.trunc(settings.nextReceiptNumber)
      : 1;
  let max = base - 1;
  for (const order of orders) {
    const match = String(order.orderNumber || '').match(pattern);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed)) max = Math.max(max, parsed);
    }
  }
  return Math.max(base, max + 1);
}

/**
 * Naslednja zaporedna letna številka dokumenta (npr. ODP-2026-004).
 * Upošteva največjo že obstoječo številko, zato brisanje starejših zapisov
 * ne povzroči podvojenih številk.
 */
export function nextAnnualDocNumber(
  prefix: string,
  year: number,
  existingDocNumbers: string[],
  padLength = 3
): string {
  const safePrefix = prefix.trim() || 'DOC';
  const escaped = safePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-${year}-(\\d+)$`);
  let max = 0;
  for (const raw of existingDocNumbers) {
    const match = String(raw || '').match(pattern);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > max) max = parsed;
    }
  }
  return `${safePrefix}-${year}-${String(max + 1).padStart(padLength, '0')}`;
}