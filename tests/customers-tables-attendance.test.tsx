import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CustomersView } from '../src/components/CustomersView';
import { TablesView } from '../src/components/TablesView';
import { AttendanceModal } from '../src/components/attendance/AttendanceModal';
import { makeOperator, makeSettings } from './fixtures';
import { RestaurantTable } from '../src/types';

describe('Batch 6 modal UX & grammar regressions', () => {
  it('CustomersView modal closes on Escape and backdrop click', () => {
    render(
      <CustomersView
        customers={[]}
        orders={[]}
        onSaveCustomer={vi.fn()}
        onStartOrderForCustomer={vi.fn()}
        onViewOrderDetail={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Dodaj stranko/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Dodaj stranko/i }));
    const backdrop = screen.getByRole('dialog').parentElement as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('TablesView release modal uses corrected Slovenian grammar and closes on Escape', () => {
    const tables: RestaurantTable[] = [
      {
        id: 't1',
        number: 1,
        area: 'Jedilnica',
        capacity: 4,
        shape: 'square',
        status: 'seated',
        seatedAt: new Date().toISOString(),
        currentGuestCount: 2,
        currentOrderId: null,
      },
    ];
    render(
      <TablesView
        tables={tables}
        orders={[]}
        reservations={[]}
        activeOperator={makeOperator()}
        settings={makeSettings()}
        onUpdateTable={vi.fn()}
        onUpdateTablesBatch={vi.fn()}
        onUpdateOrder={vi.fn()}
        onSeatParty={vi.fn()}
        onOpenOrderInRegister={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Sprosti/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Miza se bo sprostila in postala prosta\./i)).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('AttendanceModal closes on Escape and backdrop click', () => {
    const onClose = vi.fn();
    render(
      <AttendanceModal
        isOpen
        onClose={onClose}
        operators={[makeOperator()]}
        activeOperator={makeOperator()}
        attendance={[]}
        orders={[]}
        onClockIn={vi.fn(() => ({ ok: true }))}
        onStartBreak={vi.fn()}
        onEndBreak={vi.fn()}
        onStartBusinessTrip={vi.fn()}
        onEndBusinessTrip={vi.fn()}
        onClockOut={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
