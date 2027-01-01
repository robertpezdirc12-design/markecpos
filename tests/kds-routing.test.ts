import { describe, expect, it } from 'vitest';
import { buildTickets, ticketState } from '../src/lib/kds';
import { initialMenuItems } from '../src/demoData';
import type { Order } from '../src/types';

describe('kitchen routing', () => {
  it('sends focaccia to the oven station, not pastry', () => {
    const focaccia = initialMenuItems.find((m) => m.id === 'item-1');
    expect(focaccia?.category).toBe('starters');
    expect(focaccia?.station).toBe('oven');
    expect(focaccia?.station).not.toBe('pastry');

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
    expect(activeTickets[0].station).toBe('oven');
  });

  it('sends the baked salmon to the oven station', () => {
    const salmon = initialMenuItems.find((m) => m.id === 'item-9');
    expect(salmon?.station).toBe('oven');

    const order = {
      id: 'order-2',
      orderNumber: 'T-2',
      type: 'dine_in',
      tableNumber: 5,
      guestCount: 2,
      operatorName: 'Maja Novak',
      prepNote: '',
      serviceStatus: 'sent',
      courseCalled: 1,
      lines: [
        {
          id: 'line-2',
          menuItemId: 'item-9',
          nameSnapshot: 'Pečen losos na leči',
          station: '',
          quantity: 1,
          sent: true,
          sentAt: new Date().toISOString(),
          voided: false,
          bumpedAt: null,
        },
      ],
    } as unknown as Order;

    const { activeTickets } = buildTickets([order], [salmon!]);
    expect(activeTickets).toHaveLength(1);
    expect(activeTickets[0].station).toBe('oven');
  });

  it('uses ?? for empty operator names and returns on_time for invalid sentAt', () => {
    const order = {
      id: 'order-3',
      orderNumber: 'T-3',
      type: 'dine_in',
      tableNumber: 1,
      guestCount: 1,
      operatorName: '   ',
      prepNote: '',
      serviceStatus: 'sent',
      courseCalled: 1,
      lines: [
        {
          id: 'line-3',
          menuItemId: 'item-1',
          nameSnapshot: 'Fokača',
          station: 'oven',
          quantity: 1,
          sent: true,
          sentAt: new Date().toISOString(),
          voided: false,
          bumpedAt: null,
        },
      ],
    } as unknown as Order;

    const { activeTickets } = buildTickets([order]);
    expect(activeTickets[0].operatorInitials).toBe('??');
    expect(
      ticketState({ sentAt: 'not-a-date' }, new Date(), {
        kdsWarnMinutes: 10,
        kdsLateMinutes: 20,
      })
    ).toBe('on_time');
  });
});