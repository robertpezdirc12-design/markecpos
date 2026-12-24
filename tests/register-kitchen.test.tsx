import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RegisterView } from '../src/components/RegisterView';
import { makeLine, makeMenuItem, makeOperator, makeOrder, makeSettings } from './fixtures';

describe('RegisterView – pošiljanje v kuhinjo', () => {
  it('blokira pošiljanje za dine_in brez mize z opozorilom "Izberite mizo"', async () => {
    const user = userEvent.setup();
    const onSendOrder = vi.fn(() => true);
    const onShowToast = vi.fn();
    const operator = makeOperator({ role: 'manager' });

    const order = makeOrder({
      type: 'dine_in',
      tableNumber: null,
      lines: [makeLine({ quantity: 1, lineTotalCents: 990, unitPriceCentsSnapshot: 990 })],
      subtotalCents: 990,
      totalDueCents: 990,
    });

    render(
      <RegisterView
        currentOrder={order}
        menuItems={[makeMenuItem({ id: 'item-1', name: 'Pizza', priceCents: 990 })]}
        categories={[]}
        modifierGroups={[]}
        tables={[]}
        customers={[]}
        operators={[operator]}
        activeOperator={operator}
        settings={makeSettings()}
        currentShift={undefined}
        discountRules={[]}
        onSaveSettings={vi.fn()}
        onUpdateOrder={vi.fn((o) => o)}
        onHoldOrder={vi.fn()}
        onSendOrder={onSendOrder}
        onSplitOrder={vi.fn((o) => o)}
        onCloseOrder={vi.fn()}
        onIssuePurchaseOrder={vi.fn((o) => o)}
        onOpenReceipt={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    const sendButton = screen.getByRole('button', { name: /izberite mizo/i });
    await user.click(sendButton);

    expect(onShowToast).toHaveBeenCalledWith('Izberite mizo', 'error');
    expect(onSendOrder).not.toHaveBeenCalled();
  });
});