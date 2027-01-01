import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VoidDialog } from '../src/components/VoidDialog';
import { QuickCalculatorModal } from '../src/components/QuickCalculatorModal';
import { FiscalXmlModal } from '../src/components/FiscalXmlModal';
import { makeLine } from './fixtures';

describe('Batch 4 dialog UX regressions', () => {
  it('VoidDialog closes on Escape and resets custom reason when reopened for a new line', () => {
    const onClose = vi.fn();
    const onConfirmVoid = vi.fn();
    const line1 = makeLine({ id: 'l1', nameSnapshot: 'Čevapčiči', sent: true, lineTotalCents: 500 });
    const line2 = makeLine({ id: 'l2', nameSnapshot: 'Pleskavica', sent: true, lineTotalCents: 500 });

    const { rerender } = render(
      <VoidDialog isOpen line={line1} onClose={onClose} onConfirmVoid={onConfirmVoid} />
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    const input = screen.getByPlaceholderText('Vnesite točen razlog...') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Napačna porcija' } });
    expect(input.value).toBe('Napačna porcija');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<VoidDialog isOpen line={line2} onClose={onClose} onConfirmVoid={onConfirmVoid} />);
    const refreshedInput = screen.getByPlaceholderText('Vnesite točen razlog...') as HTMLInputElement;
    expect(refreshedInput.value).toBe('');
  });

  it('QuickCalculatorModal closes on Escape and backdrop click and labels split buttons', () => {
    const onClose = vi.fn();
    const { container } = render(
      <QuickCalculatorModal isOpen onClose={onClose} orderTotalCents={2000} />
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zmanjšaj število oseb' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Povečaj število oseb' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.firstChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('QuickCalculatorModal supports keyboard entry and recovers cleanly from division by zero', () => {
    render(<QuickCalculatorModal isOpen onClose={vi.fn()} orderTotalCents={0} />);

    fireEvent.keyDown(document, { key: '1' });
    fireEvent.keyDown(document, { key: '2' });
    fireEvent.keyDown(document, { key: '+' });
    fireEvent.keyDown(document, { key: '3' });
    fireEvent.keyDown(document, { key: ',' });
    fireEvent.keyDown(document, { key: '5' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.getByRole('status').textContent).toBe('15,5');

    fireEvent.keyDown(document, { key: '/' });
    fireEvent.keyDown(document, { key: '0' });
    fireEvent.keyDown(document, { key: '=' });
    expect(screen.getByRole('status').textContent).toBe('Napaka');

    fireEvent.keyDown(document, { key: '+' });
    fireEvent.keyDown(document, { key: '4' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.getByRole('status').textContent).toBe('4');
  });

  it('FiscalXmlModal closes on Escape and backdrop click', () => {
    const onClose = vi.fn();
    const { container } = render(
      <FiscalXmlModal isOpen onClose={onClose} title="SOAP XML" xml="<xml />" />
    );

    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.firstChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
