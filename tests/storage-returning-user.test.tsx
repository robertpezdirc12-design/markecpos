import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useStorage } from '../src/storage';
import { makeLine, makeOrder } from './fixtures';

function Probe() {
  const { orders } = useStorage();
  return <div>orders:{orders.length}</div>;
}

describe('useStorage – obstoječi podatki', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('ne sproži ReferenceError foldSearchText z obstoječimi naročili', () => {
    localStorage.setItem('counter_pos_seeded_at_si_v1', '2026-12-24T00:00:00.000Z');
    localStorage.setItem('counter_pos_catalog_version_si_v1', '2026_12_full_917_v3');
    localStorage.setItem(
      'counter_pos_orders_si_v1',
      JSON.stringify([
        makeOrder({
          id: 'order-existing',
          orderNumber: 'RAC-0042',
          lines: [makeLine({ id: 'line-existing', nameSnapshot: 'Čevapčiči', quantity: 1 })],
        }),
      ])
    );

    render(<Probe />);

    expect(screen.getByText(/orders:\d+/)).toHaveTextContent('orders:1');
  });
});