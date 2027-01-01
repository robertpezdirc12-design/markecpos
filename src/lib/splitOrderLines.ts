import type { Order, OrderLine } from '../types';

/**
 * Loči postavki v dve množici po preklopnih količinah.
 * Popust na postavki se razporedi sorazmerno glede na količino, da skupna
 * popustna vrednost ostane enaka.
 */
export function splitOrderLines(
  sourceOrder: Order,
  moveQtyByLineId: Record<string, number>
): { remainingLines: OrderLine[]; movedLines: OrderLine[] } {
  const remainingLines: OrderLine[] = [];
  const movedLines: OrderLine[] = [];

  for (const line of sourceOrder.lines) {
    const moveQty = !line.voided ? moveQtyByLineId[line.id] || 0 : 0;
    if (moveQty <= 0) {
      remainingLines.push(line);
      continue;
    }

    if (moveQty >= line.quantity) {
      movedLines.push({
        ...line,
        id: `line-split-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      });
      continue;
    }

    const stayQty = Math.round((line.quantity - moveQty) * 100) / 100;
    const movedDiscountCents = Math.round((line.lineDiscountCents * moveQty) / line.quantity);
    const stayDiscountCents = line.lineDiscountCents - movedDiscountCents;

    remainingLines.push({
      ...line,
      quantity: stayQty,
      lineTotalCents: Math.round(line.unitPriceCentsSnapshot * stayQty),
      lineDiscountCents: stayDiscountCents,
    });

    movedLines.push({
      ...line,
      id: `line-split-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      quantity: moveQty,
      lineTotalCents: Math.round(line.unitPriceCentsSnapshot * moveQty),
      lineDiscountCents: movedDiscountCents,
    });
  }

  return { remainingLines, movedLines };
}