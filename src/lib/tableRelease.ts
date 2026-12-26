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

  if (
    !activeOrder ||
    activeOrder.type !== 'dine_in' ||
    activeOrder.tableNumber !== table.number ||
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