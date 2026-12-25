import { describe, expect, it } from 'vitest';
import { stockStatus } from '../src/lib/stock';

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
});