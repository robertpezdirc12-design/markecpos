import { describe, expect, it } from 'vitest';
import { validateStockThresholds } from '../src/lib/stockThresholds';

describe('stock thresholds', () => {
  it('rejects an inverted 20 / 5 threshold pair', () => {
    expect(validateStockThresholds(12, 5, 20)).toContain('Prag opozorila');
  });

  it('accepts normal thresholds', () => {
    expect(validateStockThresholds(12, 20, 5)).toBeNull();
  });

  it('rejects negative values', () => {
    expect(validateStockThresholds(-1, 20, 5)).toContain('negativne');
  });

  it('rejects NaN and Infinity values', () => {
    expect(validateStockThresholds(Number.NaN, 20, 5)).toContain('veljavna števila');
    expect(validateStockThresholds(10, Number.POSITIVE_INFINITY, 5)).toContain('veljavna števila');
  });
});