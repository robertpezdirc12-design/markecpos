import { describe, expect, it } from 'vitest';
import type { Customer, MenuItem, Order, RestaurantSettings } from '../src/types';
import { cleanupTestData, reconcileReceiptNumbers } from '../src/lib/dataCleanup';

const item = (id: string, code: string, name: string, priceCents: number): MenuItem =>
  ({
    id,
    code,
    name,
    priceCents,
    category: 'main',
    station: 'grill',
    taxCategory: 'standard',
    available: true,
    archived: false,
    ingredientsAllergens: '',
    modifierGroupIds: [],
    image: null,
    imageAlt: '',
    trackStock: false,
    stockOnHand: 0,
    parLevel: 0,
    lowStockAt: 0,
    autoEightySixed: false,
    stockUnit: 'kos',
    recipeIngredients: [],
  }) as unknown as MenuItem;

const order = (id: string, orderNumber: string, operatorId = 'op-1'): Order =>
  ({
    id,
    orderNumber,
    type: 'dine_in',
    tableNumber: 1,
    guestCount: 2,
    customerId: null,
    customerName: null,
    operatorId,
    operatorName: 'Maja',
    shiftId: null,
    serviceStatus: 'open',
    paymentStatus: 'unpaid',
    openedAt: new Date().toISOString(),
    sentAt: null,
    closedAt: null,
    lines: [],
    prepNote: '',
    internalNote: '',
    orderDiscounts: [],
    subtotalCents: 0,
    lineDiscountCents: 0,
    compCents: 0,
    happyHourCents: 0,
    orderDiscountCents: 0,
    discountCents: 0,
    serviceChargeCents: 0,
    taxCents: 0,
    payments: [],
    refunds: [],
  }) as unknown as Order;

describe('workspace cleanup', () => {
  it('removes TEST Negativna 999.999.999 and duplicate Nino, blocks duplicate article codes', () => {
    const menuItems = [
      item('item-1', 'JED-1', 'Pizza', 1000),
      item('item-2', 'TEST-1', 'TEST Negativna 999.999.999', 999_999_999),
      item('item-3', 'JED-1', 'Podvojen artikel', 2000),
    ];
    const customers = [
      { id: 'cust-1', name: 'Nino Vidmar' } as unknown as Customer,
      { id: 'cust-2', name: 'Nino Vidmar' } as unknown as Customer,
    ];
    const orders = [order('o1', 'RAC-1431'), order('o2', 'RAC-1431')];

    const cleaned = cleanupTestData(menuItems, customers, orders, []);

    expect(cleaned.menuItems).toHaveLength(1);
    expect(cleaned.menuItems[0]?.code).toBe('JED-1');
    expect(cleaned.customers).toHaveLength(1);
    expect(cleaned.orders).toHaveLength(2);
    expect(new Set(cleaned.orders.map((o) => o.orderNumber)).size).toBe(2);
    expect(cleaned.counts.removedMenuItems).toBe(2);
    expect(cleaned.counts.removedCustomers).toBe(1);
    expect(cleaned.counts.renumberedOrders).toBe(1);
    expect(cleaned.nextReceiptNumber).toBeGreaterThan(Number(cleaned.orders[0]?.orderNumber.slice(-4)));
  });

  it('renumbers duplicates in both lists and advances the counter', () => {
    const orders = [order('o1', 'RAC-1431'), order('o2', 'RAC-1432')];
    const history = [order('h1', 'RAC-1431'), order('h2', 'RAC-1433')];

    const result = reconcileReceiptNumbers(orders, history, {
      receiptPrefix: 'RAC',
      nextReceiptNumber: 1434,
    } as never);

    const all = [...result.orders, ...result.orderHistory].map((o) => o.orderNumber);
    expect(new Set(all).size).toBe(all.length);
    expect(result.orders).toHaveLength(2);
    expect(result.orderHistory).toHaveLength(2);
    expect(result.settings.nextReceiptNumber).toBeGreaterThan(
      Math.max(...all.map((n) => Number(n.slice(-4))))
    );
  });

  it('renumbers duplicates from the maximum and keeps same-name customers with different contact data', () => {
    const customers = [
      { id: 'c1', name: 'Nino Vidmar', phone: '+38640000001', email: '' } as unknown as Customer,
      { id: 'c2', name: 'Nino Vidmar', phone: '+38640000002', email: '' } as unknown as Customer,
    ];
    const orders = [order('o1', 'RAC-1431'), order('o2', 'RAC-1431')];

    const cleaned = cleanupTestData([], customers, orders, [], {
      receiptPrefix: 'RAC',
      nextReceiptNumber: 1430,
    } as RestaurantSettings);

    expect(cleaned.customers).toHaveLength(2);
    expect(cleaned.orders.map((o) => o.orderNumber).sort()).toEqual(['RAC-1431', 'RAC-1432']);
    expect(cleaned.nextReceiptNumber).toBe(1433);
  });

  it('reconcileReceiptNumbers respects custom prefix and skips existing prefixed numbers', () => {
    const orders = [order('o1', 'BLG-10'), order('o2', 'BLG-10'), order('o3', 'BLG-11')];
    const result = reconcileReceiptNumbers(orders, [], {
      receiptPrefix: 'BLG',
      nextReceiptNumber: 11,
    } as never);

    const nums = result.orders.map((o) => o.orderNumber);
    expect(nums).toEqual(['BLG-10', 'BLG-12', 'BLG-11']);
    expect(new Set(nums).size).toBe(3);
    expect(result.settings.nextReceiptNumber).toBe(13);
  });

  it('removes dvig 999 test orders and preserves custom prefix for nextReceiptNumber', () => {
    const orders = [
      order('o1', 'BLG-5'),
      { ...order('o2', 'BLG-6'), internalNote: 'dvig 999 test' },
    ];
    const cleaned = cleanupTestData([], [], orders, [], {
      receiptPrefix: 'BLG',
      nextReceiptNumber: 1,
    } as RestaurantSettings);

    expect(cleaned.orders).toHaveLength(1);
    expect(cleaned.counts.removedOrders).toBe(1);
    expect(cleaned.nextReceiptNumber).toBe(6);
  });
});
