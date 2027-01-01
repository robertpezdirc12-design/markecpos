import { describe, expect, it } from 'vitest';
import { MAX_CASH_MOVEMENT_CENTS, validateCashMovement } from '../src/lib/cashMovement';

describe('cash movement limit', () => {
  it('blocks a payout above the expected drawer', () => {
    const result = validateCashMovement({
      type: 'paid_out',
      amountCents: 100000,
      availableCents: 15000,
      isOpen: true,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('pričakovano gotovino');
  });

  it('allows a payout within the expected drawer', () => {
    const result = validateCashMovement({
      type: 'paid_out',
      amountCents: 10000,
      availableCents: 15000,
      isOpen: true,
    });
    expect(result.ok).toBe(true);
  });

  it('blocks amounts above the upper limit', () => {
    const result = validateCashMovement({
      type: 'paid_in',
      amountCents: MAX_CASH_MOVEMENT_CENTS + 1,
      availableCents: 99999999,
      isOpen: true,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('zgornjo mejo');
  });

  it('blocks cash movement without an open shift', () => {
    const result = validateCashMovement({
      type: 'paid_in',
      amountCents: 10000,
      availableCents: 999999,
      isOpen: false,
    });
    expect(result.ok).toBe(false);
  });

  it('rejects zero or NaN amount with corrected Slovenian message', () => {
    const result = validateCashMovement({
      type: 'paid_in',
      amountCents: Number.NaN,
      availableCents: 10000,
      isOpen: true,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Vnesite veljaven pozitiven znesek.');
  });
});