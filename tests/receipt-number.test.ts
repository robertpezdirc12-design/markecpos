import { describe, expect, it } from 'vitest';
import type { Order } from '../src/types';
import { nextReceiptNumber } from '../src/lib/receiptNumber';

const order = (orderNumber: string): Order => ({ orderNumber } as unknown as Order);
const settings = { receiptPrefix: 'RAC', nextReceiptNumber: 1431 } as Parameters<typeof nextReceiptNumber>[1];

describe('receipt number uniqueness', () => {
  it('skips the number already used by RAC-1431', () => {
    expect(nextReceiptNumber([order('RAC-1431')], settings)).toBe(1432);
  });

  it('takes the maximum existing number when the counter is behind', () => {
    expect(
      nextReceiptNumber([order('RAC-1431'), order('RAC-1500')], settings)
    ).toBe(1501);
  });

  it('ignores unrelated prefixes', () => {
    expect(nextReceiptNumber([order('ST-1431'), order('OSNUTEK-9999')], settings)).toBe(1431);
  });

  it('uses the counter when there is no collision', () => {
    expect(nextReceiptNumber([order('RAC-1430')], settings)).toBe(1431);
  });
});