import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MenuView } from '../src/components/MenuView';
import { OrdersView } from '../src/components/OrdersView';
import { makeLine, makeOperator, makeOrder, makeSettings } from './fixtures';

describe('Batch 7 MenuView & OrdersView modal UX', () => {
  it('MenuView new-item modal opens as dialog and closes on Escape and backdrop click', () => {
    const op = makeOperator({ role: 'manager' });
    render(
      <MenuView
        menuItems={[]}
        categories={[{ id: 'mains', name: 'Glavne jedi', sortOrder: 1, visible: true }]}
        modifierGroups={[]}
        settings={makeSettings()}
        activeOperator={op}
        operators={[op]}
        onSaveMenuItem={vi.fn()}
        onSaveCategory={vi.fn()}
        onSaveCategoriesBatch={vi.fn()}
        onSaveModifierGroup={vi.fn()}
        onApplyStockChanges={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Nova jed/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Nova jed/i }));
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('OrdersView detail modal closes on Escape and Move Table shows corrected Slovenian grammar', () => {
    const op = makeOperator({ role: 'manager' });
    const order = makeOrder({
      id: 'ord-1',
      orderNumber: 'RAC-0099',
      serviceStatus: 'sent',
      guestCount: 2,
      tableNumber: 1,
      lines: [makeLine({ lineTotalCents: 1000 })],
      totalDueCents: 1000,
    });

    render(
      <OrdersView
        orders={[order]}
        tables={[{ id: 't1', number: 1, area: 'Jedilnica', capacity: 4, shape: 'square', status: 'seated', currentOrderId: 'ord-1' }]}
        operators={[op]}
        settings={makeSettings()}
        activeOperator={op}
        currentShift={undefined}
        onSelectOrderForRegister={vi.fn()}
        onUpdateOrder={vi.fn()}
        onCloseOrder={vi.fn()}
        onIssueStorno={vi.fn(() => order)}
        onReopenInvoice={vi.fn(() => ({ creditNote: order, draft: order }))}
        onSyncFiscalQueue={vi.fn(async () => ({ synced: 0, failed: 0 }))}
        onOpenReceipt={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Podrobnosti/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Zamenjava mize/i }));
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    expect(
      screen.getByText(/Nobena prosta miza nima dovolj mest za 2 osebi\. Najprej sprostite mizo\./i)
    ).toBeTruthy();

    // First Escape closes Move Table sub-modal, leaving Order Detail open
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.queryByText(/Nobena prosta miza/i)).toBeNull();

    // Second Escape closes Order Detail
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
