import { formatCents } from './totals';

export const MAX_CASH_MOVEMENT_CENTS = 500000;

export interface CashMovementValidationInput {
  type: 'paid_in' | 'paid_out';
  amountCents: number;
  availableCents: number;
  isOpen: boolean;
}

export function validateCashMovement(input: CashMovementValidationInput): {
  ok: boolean;
  error?: string;
} {
  if (!Number.isFinite(input.amountCents) || input.amountCents <= 0) {
    return { ok: false, error: 'Vnesite veljavni pozitivni znesek.' };
  }
  if (!input.isOpen) {
    return { ok: false, error: 'Dvig/polog je mogoče le ob odprti izmeni.' };
  }
  if (input.amountCents > MAX_CASH_MOVEMENT_CENTS) {
    return {
      ok: false,
      error: `Znesek preseče zgornjo mejo ${formatCents(MAX_CASH_MOVEMENT_CENTS)}.`,
    };
  }
  if (input.type === 'paid_out' && input.amountCents > input.availableCents) {
    return {
      ok: false,
      error: `Dvig preseče pričakovano gotovino (${formatCents(input.availableCents)}).`,
    };
  }
  return { ok: true };
}