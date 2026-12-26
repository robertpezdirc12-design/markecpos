import { describe, expect, it } from 'vitest';
import { makeOrder } from './fixtures';
import { paidUnclosedNotice, paidUnclosedOrdersInRange } from '../src/lib/reports';

const DAY = '2026-12-24';

function paidOpenOrder(overrides = {}) {
  return makeOrder({
    serviceStatus: 'served' as const,
    amountPaidCents: 3910,
    openedAt: `${DAY}T10:00:00.000Z`,
    ...overrides,
  });
}

describe('paid unclosed orders in report range', () => {
  it('includes an open order with a recorded payment inside the range', () => {
    const orders = [paidOpenOrder()];
    expect(paidUnclosedOrdersInRange(orders, DAY, DAY)).toHaveLength(1);
  });

  it('excludes closed orders — those are counted by the report itself', () => {
    const orders = [paidOpenOrder({ serviceStatus: 'closed' as const })];
    expect(paidUnclosedOrdersInRange(orders, DAY, DAY)).toHaveLength(0);
  });

  it('excludes canceled orders', () => {
    const orders = [paidOpenOrder({ serviceStatus: 'canceled' as const })];
    expect(paidUnclosedOrdersInRange(orders, DAY, DAY)).toHaveLength(0);
  });

  it('excludes open orders without any recorded payment', () => {
    const orders = [paidOpenOrder({ amountPaidCents: 0 })];
    expect(paidUnclosedOrdersInRange(orders, DAY, DAY)).toHaveLength(0);
  });

  it('includes a partially paid open order', () => {
    const orders = [
      paidOpenOrder({ paymentStatus: 'partially_paid' as const, amountPaidCents: 1000 }),
    ];
    expect(paidUnclosedOrdersInRange(orders, DAY, DAY)).toHaveLength(1);
  });

  it('filters by business date range boundaries', () => {
    const orders = [
      paidOpenOrder({ id: 'before', openedAt: '2026-12-23T10:00:00.000Z' }),
      paidOpenOrder({ id: 'inside', openedAt: `${DAY}T22:30:00.000Z` }),
      paidOpenOrder({ id: 'after', openedAt: '2026-12-25T08:00:00.000Z' }),
    ];
    const inRange = paidUnclosedOrdersInRange(orders, DAY, DAY);
    expect(inRange.map((o) => o.id)).toEqual(['inside']);
  });

  it('counts several paid open orders for the range total', () => {
    const orders = [paidOpenOrder({ id: 'a' }), paidOpenOrder({ id: 'b' })];
    const inRange = paidUnclosedOrdersInRange(orders, DAY, DAY);
    const total = inRange.reduce((sum, o) => sum + o.amountPaidCents, 0);
    expect(inRange).toHaveLength(2);
    expect(total).toBe(7820);
  });
});

describe('paid unclosed notice wording', () => {
  it('uses the singular form for one receipt', () => {
    const msg = paidUnclosedNotice(1, 3910);
    expect(msg).toContain('1 odprt račun z zabeleženim plačilom (39,10 €)');
    expect(msg).toContain('poročilo ga upošteva šele ob zaključku');
  });

  it('uses the dual form for two receipts', () => {
    const msg = paidUnclosedNotice(2, 7820);
    expect(msg).toContain('2 odprta računa z zabeleženim plačilom (78,20 €)');
    expect(msg).toContain('poročilo ju upošteva šele ob zaključku');
  });

  it('uses the plural form for three and four receipts', () => {
    expect(paidUnclosedNotice(3, 11730)).toContain('3 odprta računa');
    expect(paidUnclosedNotice(4, 15640)).toContain('4 odprta računa');
    expect(paidUnclosedNotice(3, 11730)).toContain('jih upošteva');
  });

  it('uses the genitive plural form for five or more receipts', () => {
    const msg = paidUnclosedNotice(5, 39100);
    expect(msg).toContain('5 odprtih računov z zabeleženim plačilom (391,00 €)');
    expect(msg).toContain('jih upošteva');
  });

  it('formats the amount with the Slovenian decimal comma', () => {
    // Node's ICU omits the sl-SI thousands separator, browsers render it —
    // compare without grouping so the assertion is runtime-agnostic.
    const msg = paidUnclosedNotice(1, 100000).replace(/\./g, '');
    expect(msg).toContain('(1000,00 €)');
  });
});
