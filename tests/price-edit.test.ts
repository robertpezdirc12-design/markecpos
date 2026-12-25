import { describe, expect, it } from 'vitest';
import { requiresManagerPriceApproval } from '../src/lib/priceEdit';

const item = { priceCents: 650 };

describe('manager approval for menu price edits', () => {
  it('requires manager PIN for a waiter price change', () => {
    expect(requiresManagerPriceApproval(item, 651, 'server')).toBe(true);
  });

  it('does not require PIN for a manager', () => {
    expect(requiresManagerPriceApproval(item, 651, 'manager')).toBe(false);
  });

  it('does not require PIN when the price is unchanged', () => {
    expect(requiresManagerPriceApproval(item, 650, 'server')).toBe(false);
  });

  it('requires PIN when creating an item with a price', () => {
    expect(requiresManagerPriceApproval(null, 650, 'server')).toBe(true);
  });
});