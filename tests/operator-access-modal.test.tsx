import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OperatorAccessModal } from '../src/components/OperatorAccessModal';
import { makeOperator } from './fixtures';

const maja = makeOperator({
  id: 'op-1',
  name: 'Maja Novak',
  initials: 'MN',
  role: 'manager',
  pin: '1234',
  active: true,
});

describe('OperatorAccessModal', () => {
  it('v načinu lock skrije gumba za zapiranje in preklic', () => {
    render(
      <OperatorAccessModal
        open
        mode="lock"
        operators={[maja]}
        activeOperatorId={maja.id}
        onApprove={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /zapri prijavo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /prekliči/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^prijava$/i })).toBeDisabled();
  });

  it('omogoča vnos PIN kode s fizično tipkovnico in prijavo', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();

    render(
      <OperatorAccessModal
        open
        mode="lock"
        operators={[maja]}
        activeOperatorId={maja.id}
        onApprove={onApprove}
        onCancel={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /maja novak/i }));
    await user.keyboard('129{Backspace}34');

    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledWith(maja);
  });

  it('v načinu switch zapre okno ob pritisku Escape', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <OperatorAccessModal
        open
        mode="switch"
        operators={[maja]}
        activeOperatorId={maja.id}
        onApprove={vi.fn()}
        onCancel={onCancel}
      />
    );

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('v načinu lock ignorira Escape', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <OperatorAccessModal
        open
        mode="lock"
        operators={[maja]}
        activeOperatorId={maja.id}
        onApprove={vi.fn()}
        onCancel={onCancel}
      />
    );

    await user.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('ob napačnem PIN-u prikaže napako in ponastavi vnos', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();

    render(
      <OperatorAccessModal
        open
        mode="lock"
        operators={[maja]}
        activeOperatorId={maja.id}
        onApprove={onApprove}
        onCancel={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /maja novak/i }));
    await user.keyboard('9999');

    expect(onApprove).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/napačna pin koda/i);
    expect(screen.getByText('0/4')).toBeInTheDocument();
  });
});
