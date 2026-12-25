import { describe, expect, it } from 'vitest';
import { canCloseOrder, type CloseOrderGuard } from '../src/lib/orderClose';
import { makeLine, makeOrder } from './fixtures';

describe('order close / payment guard', () => {
  it('allows a table order with all lines sent', () => {
    expect(canCloseOrder(makeOrder({ tableNumber: 4, lines: [makeLine({ sent: true })] })).ok).toBe(true);
  });

  it('blocks dine-in without a table unless it is already paid', () => {
    const guard = canCloseOrder(makeOrder({ tableNumber: null, lines: [makeLine({ sent: true })] }));
    expect(guard.ok).toBe(false);
    if (!guard.ok) expect((guard as Extract<CloseOrderGuard, { ok: false }>).message).toContain('miza');
  });

  it('allows a paid dine-in without a table', () => {
    expect(
      canCloseOrder(
        makeOrder({ tableNumber: null, paymentStatus: 'paid', lines: [makeLine({ sent: true })] })
      ).ok
    ).toBe(true);
  });

  it('blocks payment while any article is not sent to the kitchen', () => {
    const guard = canCloseOrder(
      makeOrder({ tableNumber: 4, lines: [makeLine({ sent: true }), makeLine({ sent: false })] })
    );
    expect(guard.ok).toBe(false);
    if (!guard.ok) expect((guard as Extract<CloseOrderGuard, { ok: false }>).message).toContain('poslano');
  });

  it('allows takeaway without a table', () => {
    expect(
      canCloseOrder(
        makeOrder({ type: 'takeaway', tableNumber: null, lines: [makeLine({ sent: true })] })
      ).ok
    ).toBe(true);
  });
});