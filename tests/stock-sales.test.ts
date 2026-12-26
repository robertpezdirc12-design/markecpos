import { describe, expect, it } from 'vitest';
import type { StockLogEntry } from '../src/types';
import { unitsSoldOn } from '../src/lib/stockSales';

function entry(overrides: Partial<StockLogEntry>): StockLogEntry {
  return {
    id: 'stock-1',
    timestamp: '2026-12-26T10:00:00.000Z',
    menuItemId: 'item-1',
    itemName: 'Pizza Margarita',
    change: -1,
    balanceAfter: 9,
    reason: 'sale',
    note: '',
    operatorName: 'Ana',
    ...overrides,
  };
}

describe('unitsSoldOn', () => {
  it('counts sale entries on the requested local day', () => {
    const entries = [
      entry({ id: 'a', change: -2 }),
      entry({ id: 'b', change: -3, timestamp: '2026-12-26T18:30:00.000Z' }),
    ];
    expect(unitsSoldOn(entries, '2026-12-26')).toBe(5);
  });

  it('ignores entries from other days and non-sale reasons', () => {
    const entries = [
      entry({ id: 'today', change: -4 }),
      entry({ id: 'yesterday', change: -100, timestamp: '2026-12-25T10:00:00.000Z' }),
      entry({ id: 'purchase', change: 50, reason: 'restock' }),
      entry({ id: 'adjustment', change: 7, reason: 'count' }),
    ];
    expect(unitsSoldOn(entries, '2026-12-26')).toBe(4);
  });

  it('uses absolute change for negative stock movements', () => {
    expect(unitsSoldOn([entry({ change: -7 })], '2026-12-26')).toBe(7);
  });
});