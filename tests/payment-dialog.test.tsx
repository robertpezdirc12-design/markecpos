import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaymentDialog } from '../src/components/PaymentDialog';
import type { Shift } from '../src/types';
import { makeOperator, makeOrder, makeSettings } from './fixtures';

const openShift: Shift = {
  id: 'shift-1',
  status: 'open',
  openedAt: '2026-12-24T08:00:00.000Z',
  closedAt: null,
  operatorId: 'op-1',
  operatorName: 'Ana',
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
  varianceCents: null,
  varianceNote: null,
  movements: [],
};

describe('PaymentDialog – gotovina neodvisna od napitnine na kartici', () => {
  it('omogoči gotovinsko plačilo tudi po neveljavnem vnosu napitnine po meri na kartičnem zavihku', async () => {
    const user = userEvent.setup();
    const order = makeOrder({ totalDueCents: 1500, subtotalCents: 1500, amountPaidCents: 0 });
    const onRecordPayment = vi.fn((payments) => ({
      ...order,
      payments,
      amountPaidCents: 1500,
      paymentStatus: 'paid' as const,
    }));

    render(
      <PaymentDialog
        isOpen
        order={order}
        currentShift={openShift}
        operators={[makeOperator()]}
        activeOperator={makeOperator()}
        settings={makeSettings()}
        onClose={vi.fn()}
        onRecordPayment={onRecordPayment}
        onOpenReceipt={vi.fn()}
      />
    );

    // Na kartičnem zavihku vnesemo neveljavno napitnino po meri
    await user.click(screen.getByRole('button', { name: /po meri/i }));
    await user.type(screen.getByLabelText('Znesek napitnine'), 'abc');

    // Preklopimo na gotovino in potrdimo plačilo — napaka kartične napitnine ne sme blokirati
    await user.click(screen.getByRole('button', { name: /^gotovina$/i }));
    await user.click(screen.getByRole('button', { name: /zabeleži plačilo z gotovino/i }));

    expect(onRecordPayment).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Plačilo zabeleženo')).toBeInTheDocument();
  });
});
