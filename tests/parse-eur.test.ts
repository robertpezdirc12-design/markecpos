import { describe, expect, it } from 'vitest';
import { parseEurToCents } from '../src/lib/totals';

describe('parseEurToCents', () => {
  it('handles Slovenian decimal comma and thousands dot', () => {
    expect(parseEurToCents('12,50')).toBe(1250);
    expect(parseEurToCents('1.234,56')).toBe(123456);
    expect(parseEurToCents('999.999')).toBe(99999900);
  });
});