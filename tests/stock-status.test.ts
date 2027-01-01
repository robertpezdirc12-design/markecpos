import { describe, expect, it } from 'vitest';
import { formatStockQty, isDrinkMenuItem, stockStatus } from '../src/lib/stock';

describe('stock status', () => {
  it('shows below par when stock is between the warning threshold and the target', () => {
    expect(
      stockStatus({ trackStock: true, stockOnHand: 10, lowStockAt: 4, parLevel: 12 })
    ).toBe('below_par');
  });

  it('shows low at or below the warning threshold', () => {
    expect(
      stockStatus({ trackStock: true, stockOnHand: 4, lowStockAt: 4, parLevel: 12 })
    ).toBe('low');
    expect(
      stockStatus({ trackStock: true, stockOnHand: 12, lowStockAt: 4, parLevel: 12 })
    ).toBe('ok');
  });

  it('formats stock quantities with Slovenian decimal commas and guards NaN', () => {
    expect(formatStockQty(1.5, 'L')).toBe('1,5 L');
    expect(formatStockQty(0.33, 'L')).toBe('0,33 L');
    expect(formatStockQty(4, 'kos')).toBe('4');
    expect(formatStockQty(Number.NaN, 'kg')).toBe('0 kg');
  });

  it('detects drink categories with or without Slovenian diacritics', () => {
    const categories = [
      { id: 'c1', name: 'Pijace', sortOrder: 1, visible: true },
      { id: 'c2', name: 'Žgane pijače', sortOrder: 2, visible: true },
      { id: 'c3', name: 'Glavne jedi', sortOrder: 3, visible: true },
    ];
    expect(isDrinkMenuItem({ station: 'grill', category: 'c1' }, categories)).toBe(true);
    expect(isDrinkMenuItem({ station: 'grill', category: 'c2' }, categories)).toBe(true);
    expect(isDrinkMenuItem({ station: 'grill', category: 'c3' }, categories)).toBe(false);
  });
});