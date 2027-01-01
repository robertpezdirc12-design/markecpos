import { describe, expect, it } from 'vitest';
import type { DiscountRule, OrderLine } from '../src/types';
import { removeStaleHappyHour } from '../src/lib/happyHourCleanup';
import { activeScheduledRules, nextHappyHour } from '../src/lib/discounts';
import { makeLine } from './fixtures';

const rule = {
  id: 'hh-1618',
  name: 'Vesela ura 16-18',
  description: 'Test',
  trigger: 'scheduled',
  scope: 'category',
  kind: 'percent',
  value: 18,
  categoryIds: ['drinks'],
  itemIds: [],
  days: [1, 2, 3, 4, 5, 6, 0],
  startTime: '16:00',
  endTime: '18:00',
  couponCode: null,
  minSubtotalCents: 0,
  expiresOn: null,
  requiresManager: false,
  active: true,
  createdAt: new Date().toISOString(),
} as unknown as DiscountRule;

const happyLine = (id: string): OrderLine => ({
  ...makeLine({ id }),
  lineDiscountType: 'happy_hour',
  lineDiscountKind: 'percent',
  lineDiscountValue: 18,
  lineDiscountLabel: 'Vesela ura 16-18',
  lineDiscountRuleId: 'hh-1618',
  lineDiscountCents: 100,
});

describe('happy hour expiry cleanup', () => {
  it('keeps the rule while 16-18 is active', () => {
    const result = removeStaleHappyHour([happyLine('l1')], [rule], new Date(2026, 11, 25, 17, 0));
    expect(result.removed).toBe(0);
    expect(result.lines[0].lineDiscountType).toBe('happy_hour');
  });

  it('removes the rule when the window has expired (e.g. 07:26)', () => {
    const result = removeStaleHappyHour([happyLine('l1')], [rule], new Date(2026, 11, 25, 7, 26));
    expect(result.removed).toBe(1);
    expect(result.lines[0].lineDiscountType).toBe('none');
    expect(result.lines[0].lineDiscountRuleId).toBeNull();
    expect(result.lines[0].lineDiscountCents).toBe(0);
  });

  it('leaves normal discounts untouched', () => {
    const normal = { ...makeLine({ id: 'l2' }), lineDiscountType: 'item' as const };
    const result = removeStaleHappyHour([normal], [rule], new Date(2026, 11, 25, 7, 26));
    expect(result.removed).toBe(0);
    expect(result.lines[0]).toBe(normal);
  });

  it('supports overnight scheduled rules crossing midnight with day restriction', () => {
    const overnight: DiscountRule = {
      ...rule,
      id: 'hh-night',
      days: [5], // Friday only
      startTime: '22:00',
      endTime: '02:00',
    };
    // Friday 23:00 -> active
    expect(activeScheduledRules([overnight], new Date(2026, 11, 25, 23, 0))).toHaveLength(1);
    // Saturday 01:00 -> active (started on Friday night)
    expect(activeScheduledRules([overnight], new Date(2026, 11, 26, 1, 0))).toHaveLength(1);
    // Saturday 03:00 -> inactive
    expect(activeScheduledRules([overnight], new Date(2026, 11, 26, 3, 0))).toHaveLength(0);
    // Friday 01:00 -> inactive (Thursday was not enabled)
    expect(activeScheduledRules([overnight], new Date(2026, 11, 25, 1, 0))).toHaveLength(0);
  });

  it('ignores zero-length scheduled rules in nextHappyHour', () => {
    const zeroLen: DiscountRule = {
      ...rule,
      id: 'hh-zero',
      startTime: '18:00',
      endTime: '18:00',
    };
    expect(nextHappyHour([zeroLen], new Date(2026, 11, 25, 12, 0))).toBeNull();
  });
});