import type { Order, RestaurantTable } from '../types';

export interface TableReleasePlan {
  table: RestaurantTable;
  order: Order | null;
  hadActiveOrder: boolean;
}

/**
 * Releases a seated table without closing its order.
 * The order stays open and simply loses its table assignment, so the bill
 * can be finished later instead of being voided or merged away.
 */
export function planTableRelease(
  table: RestaurantTable,
  activeOrder: Order | null,
  now: string,
  operatorName: string
): TableReleasePlan | null {
  if (table.status !== 'seated') return null;

  const releasedTable: RestaurantTable = {
    ...table,
    status: 'available',
    currentOrderId: null,
    currentGuestCount: null,
    seatedAt: null,
  };

  if (!activeOrder) {
    // A table with no linked order can be released as stale.
    // A table with a currentOrderId but no passed order is inconsistent:
    // do not guess and detach some other order.
    if (table.currentOrderId === null) {
      return { table: releasedTable, order: null, hadActiveOrder: false };
    }
    return null;
  }

  // The table's currentOrderId is authoritative. If the passed order is a
  // different order on the same table number (e.g. after a move or a stale
  // view), refuse the release instead of detaching the wrong order.
  if (
    activeOrder.id !== table.currentOrderId ||
    activeOrder.tableNumber !== table.number
  ) {
    return null;
  }

  if (
    activeOrder.type !== 'dine_in' ||
    activeOrder.serviceStatus === 'closed' ||
    activeOrder.serviceStatus === 'canceled'
  ) {
    return { table: releasedTable, order: null, hadActiveOrder: false };
  }

  const releasedOrder: Order = {
    ...activeOrder,
    tableNumber: null,
    timeline: [
      ...activeOrder.timeline,
      {
        timestamp: now,
        description: `Miza ${table.number} sprosti; naročilo ostane odprto`,
        operatorName,
      },
    ],
  };

  return { table: releasedTable, order: releasedOrder, hadActiveOrder: true };
}