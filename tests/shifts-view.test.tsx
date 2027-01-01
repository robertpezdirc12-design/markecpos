import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShiftsView } from '../src/components/ShiftsView';
import type { Shift } from '../src/types';
import { makeOperator, makeOrder } from './fixtures';

const openShift: Shift = {
  id: 'shift-1',
  status: 'open',
  openedAt: '2026-12-24T08:00:00.000Z',
  closedAt: null,
  operatorId: 'op-1',
  operatorName: 'Ana',
  openedByOperatorName: 'Ana',
  openingFloatCents: 20000,
  cashSalesCents: 0,
  cardSalesCents: 0,
  cashRefundsCents: 0,
  paidInCents: 0,
  paidOutCents: 0,
  totalSalesCents: 0,
  totalTaxCents: 0,
  totalDiscountCents: 0,
  totalRefundsCents: 0,
  expectedCashCents: 20000,
  countedCashCents: null,
  closingCountedCashCents: null,
  varianceCents: null,
  varianceNote: null,
  closingNotes: '',
  cashMovements: [],
  movements: [],
};

const closedShiftPositive: Shift = {
  ...openShift,
  id: 'shift-2',
  status: 'closed',
  closedAt: '2026-12-23T22:00:00.000Z',
  closingCountedCashCents: 20500,
  countedCashCents: 20500,
  varianceCents: 500,
};

describe('ShiftsView – opozorila, Escape in format razlike', () => {
  it('pri zaključku izmene opozori na odprta naročila', async () => {
    const user = userEvent.setup();
    render(
      <ShiftsView
        shifts={[openShift]}
        currentShift={openShift}
        activeOperator={makeOperator()}
        orders={[makeOrder({ serviceStatus: 'sent', totalDueCents: 2450 })]}
        onOpenShift={vi.fn()}
        onCloseShift={vi.fn()}
        onAddCashMovement={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /zaključi izmeno/i }));
    expect(screen.getByRole('dialog', { name: /zaključi in uskladi izmeno/i })).toBeInTheDocument();
    expect(screen.getByText(/Odprtih je še/i)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /zaključi in uskladi izmeno/i })).not.toBeInTheDocument();
  });

  it('prikaže predznak + za presežek v podrobnostih zaprte izmene', async () => {
    const user = userEvent.setup();
    render(
      <ShiftsView
        shifts={[closedShiftPositive]}
        currentShift={undefined}
        activeOperator={makeOperator()}
        orders={[]}
        onOpenShift={vi.fn()}
        onCloseShift={vi.fn()}
        onAddCashMovement={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /poglej poročilo/i }));
    const dialog = screen.getByRole('dialog', { name: /povzetek poročila izmene/i });
    expect(dialog).toHaveTextContent('+5,00 €');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /povzetek poročila izmene/i })).not.toBeInTheDocument();
  });
});
