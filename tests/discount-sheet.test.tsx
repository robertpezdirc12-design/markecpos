import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DiscountSheet } from '../src/components/discounts/DiscountSheet';
import { makeLine, makeOrder, makeOperator } from './fixtures';

describe('DiscountSheet – 150 % popust', () => {
  it('zavrne odstotek 150 % in ne doda popusta', async () => {
    const user = userEvent.setup();
    const onAddOrderDiscount = vi.fn();
    const manager = makeOperator({ role: 'manager' });

    render(
      <DiscountSheet
        open
        order={makeOrder({ lines: [makeLine({ lineTotalCents: 6710 })] })}
        discountRules={[]}
        operators={[manager]}
        activeOperator={manager}
        onAddOrderDiscount={onAddOrderDiscount}
        onRemoveOrderDiscount={vi.fn()}
        onShowToast={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const valueInput = screen.getByLabelText('Vrednost popusta po meri');
    await user.type(valueInput, '150');
    await user.click(screen.getByRole('button', { name: 'Uporabi' }));

    expect(screen.getByText('Odstotek ne more preseči 100 %.')).toBeInTheDocument();
    expect(onAddOrderDiscount).not.toHaveBeenCalled();
  });
});