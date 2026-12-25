import { describe, expect, it } from 'vitest';
import {
  recalculateOrderTotals,
  formatCents,
  formatDiscountCents,
} from '../src/lib/totals';
import { makeLine, makeOrder, makeSettings, makeMenuItem } from './fixtures';

const menuMap = new Map([['item-1', makeMenuItem()]]);

function orderDiscount(id: string, value: number, kind: 'percent' | 'amount' = 'percent') {
  return {
    id,
    ruleId: null,
    name: 'Popust',
    kind,
    value,
    source: 'manual' as const,
    couponCode: null,
    reason: 'Test',
    approvedBy: null,
    appliedAt: '2026-12-24T10:05:00.000Z',
    amountCents: 0,
    note: null,
  };
}

describe('recalculateOrderTotals – račun', () => {
  it('izračuna 25 % popust na uri Radenska 2,80 € → 2,10 €', () => {
    const order = makeOrder({
      lines: [
        makeLine({
          menuItemId: 'item-1',
          nameSnapshot: 'Urica Radenska',
          unitPriceCentsSnapshot: 280,
          lineTotalCents: 280,
          lineDiscountType: 'item',
          lineDiscountKind: 'percent',
          lineDiscountValue: 25,
          lineDiscountCents: 70,
        }),
      ],
      subtotalCents: 280,
      lineDiscountCents: 70,
      totalDueCents: 210,
    });

    const result = recalculateOrderTotals(order, makeSettings(), menuMap);

    expect(result.lines[0].lineDiscountCents).toBe(70);
    expect(result.lineDiscountCents).toBe(70);
    expect(result.discountCents).toBe(70);
    expect(result.totalDueCents).toBe(210);
  });

  it('uporabi 10 % sosedski popust na 67,10 € → 60,39 €', () => {
    const order = makeOrder({
      lines: [
        makeLine({
          menuItemId: 'item-1',
          nameSnapshot: 'Pizza',
          unitPriceCentsSnapshot: 6710,
          lineTotalCents: 6710,
        }),
      ],
      subtotalCents: 6710,
      totalDueCents: 6039,
      orderDiscounts: [orderDiscount('od-1', 10)],
    });

    const result = recalculateOrderTotals(order, makeSettings(), menuMap);

    expect(result.orderDiscountCents).toBe(671);
    expect(result.discountCents).toBe(671);
    expect(result.totalDueCents).toBe(6039);
  });

  it('sprejme deljeno plačilo 60,39 € = 30,20 € + 30,19 € in označi račun kot plačan', () => {
    const order = makeOrder({
      lines: [
        makeLine({
          menuItemId: 'item-1',
          unitPriceCentsSnapshot: 6039,
          lineTotalCents: 6039,
        }),
      ],
      subtotalCents: 6039,
      totalDueCents: 6039,
      payments: [
        {
          id: 'pay-1',
          timestamp: '2026-12-24T10:10:00.000Z',
          shiftId: null,
          method: 'cash',
          amountCents: 3020,
          operatorId: 'op-1',
          operatorName: 'Ana',
        },
        {
          id: 'pay-2',
          timestamp: '2026-12-24T10:10:00.000Z',
          shiftId: null,
          method: 'card_demo',
          amountCents: 3019,
          operatorId: 'op-1',
          operatorName: 'Ana',
        },
      ],
    });

    const result = recalculateOrderTotals(order, makeSettings(), menuMap);

    expect(result.amountPaidCents).toBe(6039);
        expect(result.paymentStatus).toBe('paid');
      });
    });

    describe('formatCents – ni minusa pri ničli', () => {
      it('prikazuje 0,00 € brez predznaku', () => {
        expect(formatCents(0)).toBe('0,00 €');
        expect(formatDiscountCents(0)).toBe('0,00 €');
      });
    });