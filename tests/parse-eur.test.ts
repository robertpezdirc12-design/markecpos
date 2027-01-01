import { describe, expect, it } from 'vitest';
import { parseDecimalSl, parseEurToCents } from '../src/lib/totals';

describe('parseEurToCents', () => {
  it('handles Slovenian decimal comma and thousands dot', () => {
    expect(parseEurToCents('12,50')).toBe(1250);
    expect(parseEurToCents('1.234,56')).toBe(123456);
    expect(parseEurToCents('999.999')).toBe(99999900);
    expect(parseEurToCents('abc')).toBeNaN();
    expect(parseEurToCents('')).toBeNaN();
  });
});

describe('parseDecimalSl', () => {
  it('razčleni slovenske in angleške decimalne zapise ter zavrne neveljavne', () => {
    expect(parseDecimalSl('9,5')).toBe(9.5);
    expect(parseDecimalSl('9.5')).toBe(9.5);
    expect(parseDecimalSl(' 22 ')).toBe(22);
    expect(parseDecimalSl('1.234,56')).toBe(1234.56);
    expect(parseDecimalSl('')).toBeNaN();
    expect(parseDecimalSl('9,5abc')).toBeNaN();
  });
});