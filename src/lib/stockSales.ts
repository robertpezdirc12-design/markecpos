import type { StockLogEntry } from '../types';
import { roundStockQty } from './stock';
import { dateKey } from './time';

/**
 * Number of stock units sold on a local calendar day.
 * Sale entries are counted by their absolute change so negative movements
 * still represent units leaving the shelf.
 */
export function unitsSoldOn(entries: StockLogEntry[], dayKey: string): number {
  return roundStockQty(
    entries
      .filter((entry) => entry.reason === 'sale' && dateKey(new Date(entry.timestamp)) === dayKey)
      .reduce((sum, entry) => sum + Math.abs(entry.change), 0)
  );
}