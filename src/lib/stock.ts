import { Category, MenuItem, Order, OrderLine, StockChange } from '../types';
import { foldSearchText } from './search';

export type StockStatus = 'untracked' | 'ok' | 'low' | 'out' | 'below_par';
export type StockScope = 'drinks' | 'food' | 'all';

const DRINK_CATEGORY_IDS = new Set(['drinks', 'coffee', 'beer', 'wine', 'alcohol', 'cocktails']);
const DRINK_CATEGORY_NAME_RE = /pijac|napit|kav|vino|pivo|zgan|koktajl|sank|bar|radler|drink|beverage/;

export function isDrinkMenuItem(
  item: Pick<MenuItem, 'station' | 'category'>,
  categories?: Category[]
): boolean {
  if (item.station === 'bar') return true;
  if (DRINK_CATEGORY_IDS.has(item.category)) return true;
  if (categories) {
    const cat = categories.find((c) => c.id === item.category);
    if (cat && DRINK_CATEGORY_NAME_RE.test(foldSearchText(cat.name))) return true;
  }
  return false;
}

export function roundStockQty(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function formatStockQty(qty: number, unit?: string): string {
  const rounded = roundStockQty(qty);
  const str = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  return unit && unit !== 'kos' ? `${str} ${unit}` : str;
}

export function stockStatus(
  item: Pick<MenuItem, 'trackStock' | 'stockOnHand' | 'lowStockAt' | 'parLevel'>
): StockStatus {
  if (!item.trackStock) return 'untracked';
  if (item.stockOnHand <= 0) return 'out';
  if (item.stockOnHand <= item.lowStockAt) return 'low';
  if (item.stockOnHand < item.parLevel) return 'below_par';
  return 'ok';
}

export function availableToAdd(item: MenuItem, currentOrder: Order | null): number {
  if (!item.trackStock) return Infinity;
  const onUnsent = currentOrder
    ? currentOrder.lines
        .filter((l) => !l.sent && !l.voided && l.menuItemId === item.id)
        .reduce((sum, l) => sum + l.quantity, 0)
    : 0;
  return Math.max(0, roundStockQty(item.stockOnHand - onUnsent));
}

function accumulateNeededStock(
  lines: OrderLine[],
  menuMap: Map<string, MenuItem>,
  onlyUnsent: boolean
): Map<string, number> {
  const neededByItem = new Map<string, number>();

  for (const line of lines) {
    if (line.voided) continue;
    if (onlyUnsent && line.sent) continue;
    const item = menuMap.get(line.menuItemId);
    if (!item) continue;

    if (item.trackStock) {
      const prev = neededByItem.get(item.id) || 0;
      neededByItem.set(item.id, roundStockQty(prev + line.quantity));
    }

    if (Array.isArray(item.recipeIngredients) && item.recipeIngredients.length > 0) {
      for (const ing of item.recipeIngredients) {
        if (!ing.ingredientItemId || ing.ingredientItemId === item.id) continue;
        if (!Number.isFinite(ing.quantityPerUnit) || ing.quantityPerUnit <= 0) continue;
        const ingItem = menuMap.get(ing.ingredientItemId);
        if (!ingItem || !ingItem.trackStock) continue;
        const prev = neededByItem.get(ingItem.id) || 0;
        neededByItem.set(
          ingItem.id,
          roundStockQty(prev + ing.quantityPerUnit * line.quantity)
        );
      }
    }
  }

  return neededByItem;
}

export function canSend(
  linesToSend: OrderLine[],
  menuItems: MenuItem[]
): { ok: true } | { ok: false; itemName: string; remaining: number } {
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  const neededByItem = accumulateNeededStock(linesToSend, menuMap, true);

  for (const [menuItemId, needed] of neededByItem.entries()) {
    const item = menuMap.get(menuItemId);
    if (!item || !item.trackStock) continue;
    if (needed > roundStockQty(item.stockOnHand) + 1e-6) {
      return { ok: false, itemName: item.name, remaining: roundStockQty(item.stockOnHand) };
    }
  }

  return { ok: true };
}

export function computeSendStockChanges(
  newlySentLines: OrderLine[],
  menuItems: MenuItem[],
  orderNumber: string
): { changes: StockChange[]; deductedByItem: Map<string, number> } {
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  const neededByItem = accumulateNeededStock(newlySentLines, menuMap, false);
  const changes: StockChange[] = [];

  for (const [menuItemId, qty] of neededByItem.entries()) {
    if (qty <= 0) continue;
    const isIngredientOnly = !newlySentLines.some((l) => l.menuItemId === menuItemId && !l.voided);
    changes.push({
      menuItemId,
      change: -roundStockQty(qty),
      reason: 'sale',
      note: isIngredientOnly ? `${orderNumber} (normativ)` : orderNumber,
    });
  }

  return { changes, deductedByItem: neededByItem };
}
