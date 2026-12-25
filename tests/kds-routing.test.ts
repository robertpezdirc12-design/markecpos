import { describe, expect, it } from 'vitest';
import { buildTickets } from '../src/lib/kds';
import { initialMenuItems } from '../src/demoData';
import type { Order } from '../src/types';

describe('kitchen routing', () => {
  it('sends focaccia to the pastry station from the menu item', () => {
    const focaccia = initialMenuItems.find((m) => m.id === 'item-1');
    expect(focaccia?.station).toBe('pastry');

    const order = {
      id: 'order-1',
      orderNumber: 'T-1',
      type: 'dine_in',
      tableNumber: 4,
      guestCount: 2,
      operatorName: 'Maja Novak',
      prepNote: '',
      serviceStatus: 'sent',
      courseCalled: 1,
      lines: [
        {
          id: 'line-1',
          menuItemId: 'item-1',
          nameSnapshot: 'Fokača iz krušne peči',
          station: '',
          quantity: 1,
          sent: true,
                    sentAt: new Date().toISOString(),
                    voided: false,
                    bumpedAt: null,
        },
      ],
    } as unknown as Order;

    const { activeTickets } = buildTickets([order], [focaccia!]);
        expect(activeTickets).toHaveLength(1);
    expect(activeTickets[0].station).toBe('pastry');
  });
});