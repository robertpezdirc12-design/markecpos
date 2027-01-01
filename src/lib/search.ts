import type { Order } from '../types';

/** Normalizira za iskanje: brez diakritike, mala črka, latinizirana č/s/sh/ž/ć. */
export function foldSearchText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/č/g, 'c')
    .replace(/š/g, 's')
    .replace(/ž/g, 'z')
    .replace(/ć/g, 'c');
}

/** Zbirka vseh besed, po katerih iščemo v naročilu: številka, miza, gost, opombe in postavke z dodatki. */
export function buildOrderSearchText(order: Order): string {
  const lineTexts = (order.lines || [])
    .map((l) =>
      [
        l.nameSnapshot || '',
        l.lineNote || '',
        ...(l.selectedModifiers || []).map((m) => m.optionName || ''),
      ].join(' ')
    )
    .join(' ');

  return foldSearchText(
    [
      order.orderNumber || '',
      order.fiscalReceiptNumber || '',
      order.tableNumber !== null && order.tableNumber !== undefined
        ? `miza ${order.tableNumber} m${order.tableNumber} ${order.tableNumber}`
        : 'za s seboj dostava',
      order.customerName || '',
      order.buyerTaxId || '',
      order.prepNote || '',
      lineTexts,
    ].join(' ')
  );
}

/** Vrača true, če se vse besede iz poizvedbe pojavijo v naročilu (neobčutljivo na diakritiko). */
export function orderMatchesSearch(order: Order, rawQuery: string): boolean {
  const queryWords = foldSearchText(rawQuery).trim().split(/\s+/).filter(Boolean);
  if (queryWords.length === 0) return true;
  const fullOrderText = buildOrderSearchText(order);
  return queryWords.every((word) => fullOrderText.includes(word));
}

/** Vrača true, če se vse besede iz poizvedbe pojavijo v združenih poljih (brez šumnikov in velikih črk). */
export function matchesFoldedSearch(
  rawQuery: string,
  ...fields: Array<string | number | null | undefined>
): boolean {
  const queryWords = foldSearchText(rawQuery).trim().split(/\s+/).filter(Boolean);
  if (queryWords.length === 0) return true;
  const haystack = foldSearchText(fields.map((f) => (f == null ? '' : String(f))).join(' '));
  return queryWords.every((word) => haystack.includes(word));
}