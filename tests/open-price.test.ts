import { describe, expect, it } from 'vitest';
import { MAX_OPEN_PRICE_CENTS, validateOpenPrice } from '../src/lib/openPrice';

describe('open price limit', () => {
  it('accepts up to 999,99 €', () => {
    const result = validateOpenPrice('999,99');
    expect(result.ok).toBe(true);
    expect(result.cents).toBe(MAX_OPEN_PRICE_CENTS);
  });

  it('rejects 1.000,00 €', () => {
    const result = validateOpenPrice('1.000,00');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('999,99');
    expect(result.error).toContain('presega');
  });

  it('rejects 999.999.999 without a decimal separator', () => {
    const result = validateOpenPrice('999.999.999');
    expect(result.ok).toBe(false);
  });

  it('rejects zero and non-numeric strings', () => {
    expect(validateOpenPrice('0,00').ok).toBe(false);
    expect(validateOpenPrice('abc').ok).toBe(false);
    expect(validateOpenPrice('').ok).toBe(false);
  });
});