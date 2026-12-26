import { describe, expect, it } from 'vitest';
import type { RestaurantTable } from '../src/types';
import { planTableRelease } from '../src/lib/tableRelease';
import { makeOrder } from './fixtures';

function makeTable(overrides: Partial<RestaurantTable> = {}): RestaurantTable {
  return {
    id: 'table-1',
    number: 1,
    area: 'Jedilnica',
    capacity: 4,
    shape: 'round',
    status: 'seated',
    currentOrderId: 'order-1',
    currentGuestCount: 2,
    seatedAt: '2026-12-24T10:00:00.000Z',
    ...overrides,
  };
}

describe('planTableRelease', () => {
  it('releases the table but keeps the dine-in order open without a table', () => {
    const order = makeOrder({ id: 'order-1', orderNumber: 'RAC-0001', tableNumber: 1, serviceStatus: 'served' });
    const plan = planTableRelease(
      makeTable(),
      order,
      '2026-12-26T09:00:00.000Z',
      'Maja Novak'
    );

    expect(plan).not.toBeNull();
    expect(plan!.table.status).toBe('available');
    expect(plan!.table.currentOrderId).toBeNull();
    expect(plan!.table.currentGuestCount).toBeNull();
    expect(plan!.table.seatedAt).toBeNull();
    expect(plan!.order).not.toBeNull();
    expect(plan!.order!.tableNumber).toBeNull();
    expect(plan!.order!.serviceStatus).toBe('served');
    expect(plan!.order!.timeline.at(-1)).toEqual({
      timestamp: '2026-12-26T09:00:00.000Z',
      description: 'Miza 1 sprosti; naročilo ostane odprto',
      operatorName: 'Maja Novak',
    });
  });

  it('does not release a table for a closed or canceled order', () => {
    const closed = makeOrder({ id: 'order-1', tableNumber: 1, serviceStatus: 'closed' });
    expect(planTableRelease(makeTable(), closed, '2026-12-26T09:00:00.000Z', 'Ana')?.order).toBeNull();

    const canceled = makeOrder({ id: 'order-1', tableNumber: 1, serviceStatus: 'canceled' });
    expect(planTableRelease(makeTable(), canceled, '2026-12-26T09:00:00.000Z', 'Ana')?.order).toBeNull();
  });

  it('releases a stale seated table without a linked order', () => {
    const plan = planTableRelease(makeTable({ currentOrderId: null }), null, '2026-12-26T09:00:00.000Z', 'Ana');
    expect(plan?.table.status).toBe('available');
    expect(plan?.order).toBeNull();
    expect(plan?.hadActiveOrder).toBe(false);
  });

  it('refuses to release when the order id does not match the table currentOrderId', () => {
    const table = makeTable({ id: 'table-1', number: 1, currentOrderId: 'order-2' });
    const wrongOrder = makeOrder({ id: 'order-1', orderNumber: 'RAC-0001', tableNumber: 1, serviceStatus: 'served' });

    expect(planTableRelease(table, wrongOrder, '2026-12-26T09:00:00.000Z', 'Ana')).toBeNull();
  });

  it('refuses to release a linked table when the passed order is missing', () => {
    expect(planTableRelease(makeTable(), null, '2026-12-26T09:00:00.000Z', 'Ana')).toBeNull();
  });

  it('does nothing for an available or cleaning table', () => {
    expect(planTableRelease(makeTable({ status: 'available' }), null, '2026-12-26T09:00:00.000Z', 'Ana')).toBeNull();
    expect(planTableRelease(makeTable({ status: 'needs_cleaning' }), null, '2026-12-26T09:00:00.000Z', 'Ana')).toBeNull();
  });
});