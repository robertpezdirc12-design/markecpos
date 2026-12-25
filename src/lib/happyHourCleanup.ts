import type { DiscountRule, OrderLine } from '../types';
import { activeScheduledRules } from './discounts';

export type HappyHourCleanup = {
  lines: OrderLine[];
  removed: number;
};

/**
 * Vesela ura se uporabiva le ob istem času kot pri dodajanju artikla.
 * Čas se spremeni (drugi dan/ur), zato zastareli popust ob rihemu odstrani.
 */
export function removeStaleHappyHour(
  lines: OrderLine[],
  rules: DiscountRule[],
  now: Date
): HappyHourCleanup {
  const activeIds = new Set(activeScheduledRules(rules, now).map((r) => r.id));
  let removed = 0;
  const nextLines = lines.map((line) => {
    if (
      line.lineDiscountType === 'happy_hour' &&
      line.lineDiscountRuleId &&
      !activeIds.has(line.lineDiscountRuleId)
    ) {
      removed += 1;
      return {
        ...line,
        lineDiscountType: 'none' as const,
        lineDiscountKind: null,
        lineDiscountValue: 0,
        lineDiscountLabel: null,
        lineDiscountRuleId: null,
        lineDiscountCents: 0,
      };
    }
    return line;
  });
  return { lines: nextLines, removed };
}