import type { Order, RestaurantSettings } from '../types';

/**
 * Naslednja številka računa mora biti enolična tudi, če se `nextReceiptNumber`
 * pozabi ustaviti ali če v evidenci že obstaja z enako številko.
 */
export function nextReceiptNumber(orders: Order[], settings: RestaurantSettings): number {
  const prefix = settings.receiptPrefix || 'RAC';
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-(\\d+)$`);
  let max = settings.nextReceiptNumber - 1;
  for (const order of orders) {
    const match = String(order.orderNumber || '').match(pattern);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return Math.max(settings.nextReceiptNumber, max + 1);
}