import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { InternalActModal } from '../src/components/office/InternalActModal';
import { EInvoicePackageModal } from '../src/components/office/EInvoicePackageModal';
import { MenuPrintModal } from '../src/components/menu/MenuPrintModal';
import { PrinterTestModal } from '../src/components/PrinterTestModal';
import { ReceiptModal } from '../src/components/ReceiptModal';
import { makeLine, makeOrder, makeSettings } from './fixtures';

describe('Batch 5 printable modal dismissal & semantics', () => {
  const settings = makeSettings();

  it('InternalActModal closes on Escape and backdrop click', () => {
    const onClose = vi.fn();
    const { container } = render(<InternalActModal isOpen onClose={onClose} settings={settings} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('MenuPrintModal closes on Escape and backdrop click', () => {
    const onClose = vi.fn();
    const { container } = render(
      <MenuPrintModal
        open
        onClose={onClose}
        menuItems={[]}
        categories={[]}
        settings={settings}
        articleMetaMap={{}}
        categoryMetaMap={{}}
        onShowToast={vi.fn()}
      />
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('PrinterTestModal closes on Escape and backdrop click', () => {
    const onClose = vi.fn();
    const { container } = render(
      <PrinterTestModal isOpen onClose={onClose} settings={settings} paperWidth="80mm" />
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('ReceiptModal closes on Escape and backdrop click', () => {
    const onClose = vi.fn();
    const order = makeOrder({
      lines: [makeLine({ lineTotalCents: 500 })],
      totalDueCents: 500,
    });
    const { container } = render(
      <ReceiptModal isOpen order={order} settings={settings} onClose={onClose} />
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('EInvoicePackageModal closes on Escape/backdrop and formats VAT with formatPercentSl', () => {
    const onClose = vi.fn();
    const order = makeOrder({
      lines: [makeLine({ lineTotalCents: 1000 })],
      totalDueCents: 1000,
      taxReducedBaseCents: 913,
      taxReducedCents: 87,
    });
    const { container } = render(
      <EInvoicePackageModal
        isOpen
        onClose={onClose}
        order={order}
        settings={settings}
        onShowToast={vi.fn()}
      />
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getAllByText(/9,5 %/).length).toBeGreaterThan(0);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
