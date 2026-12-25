import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { RestaurantTable } from '../src/types';
import { SeatPartyDialog } from '../src/components/reservations/SeatPartyDialog';

const table = (number: number, capacity: number): RestaurantTable => ({
  id: `tbl-${number}`,
  number,
  area: 'Jedilnica',
  capacity,
  shape: 'square',
  status: 'available',
  currentOrderId: null,
  currentGuestCount: null,
  seatedAt: null,
});

describe('SeatPartyDialog', () => {
  it('moves the selection to a fitting table when the party grows and disables the button when none fits', () => {
    const onConfirm = vi.fn();
    const tables = [table(1, 2), table(2, 4)];
    render(
      <SeatPartyDialog
        open
        guestName="Testna skupina"
        initialPartySize={2}
        allowPartyEdit
        tables={tables}
        onConfirm={onConfirm}
        onClose={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: /namesti in odpri račun/i })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: /povečaj število oseb/i }));
    expect(screen.getByRole('button', { name: /namesti in odpri račun/i })).toBeEnabled();

    // 3 osebi: avtomatsko izbere se Miza 2 (4 mesti), ne premajhna Miza 1.
    fireEvent.click(screen.getByRole('button', { name: /namesti in odpri račun/i }));
    expect(onConfirm).toHaveBeenCalledWith(2, 3);

    onConfirm.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /povečaj število oseb/i }));
    fireEvent.click(screen.getByRole('button', { name: /povečaj število oseb/i }));
    // 5 oseb: nobena miza ni dovolj.
    expect(screen.getByRole('button', { name: /namesti in odpri račun/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /povečaj število oseb/i }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});