import type { Operator } from '../types';

export function requiresManagerPriceApproval(
  editingItem: { priceCents: number } | null,
  priceCents: number,
  role: Operator['role']
): boolean {
  const priceChanged = !editingItem || priceCents !== editingItem.priceCents;
  return priceChanged && role !== 'manager';
}