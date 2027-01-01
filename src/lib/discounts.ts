import { DiscountRule, MenuItem, Order } from '../types';
import { dateKey, formatHHMM, formatMonthDay, parseHHMM } from './time';
import { formatCents } from './totals';

const DAY_NAMES_FULL = [
  'nedelja',
  'ponedeljek',
  'torek',
  'sreda',
  'četrtek',
  'petek',
  'sobota',
];

const DAY_NAMES_SHORT = ['ned', 'pon', 'tor', 'sre', 'čet', 'pet', 'sob'];

export function formatDaysShort(days: number[]): string {
  if (days.length === 0 || days.length === 7) return 'Vsak dan';
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join(',') === '1,2,3,4,5') return 'Pon–pet';
  if (sorted.join(',') === '0,6') return 'Sob–ned';
  if (sorted.join(',') === '4,5,6') return 'Čet–sob';
  return sorted.map((d) => DAY_NAMES_SHORT[d]).join(', ');
}

function formatDaysFull(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  const ordered =
    sorted.join(',') === '0,6' ? [6, 0] : sorted;
  const names = ordered.map((d) => DAY_NAMES_FULL[d]);
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} in ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} in ${names[names.length - 1]}`;
}

export function activeScheduledRules(rules: DiscountRule[], now: Date): DiscountRule[] {
  const day = now.getDay();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  return rules.filter((r) => {
    if (!r.active || r.trigger !== 'scheduled') return false;
    if (!r.startTime || !r.endTime) return false;
    const startMin = parseHHMM(r.startTime);
    const endMin = parseHHMM(r.endTime);
    if (startMin === endMin) return false;
    const hasDayRestriction = r.days.length > 0;
    if (endMin > startMin) {
      if (hasDayRestriction && !r.days.includes(day)) return false;
      return nowMin >= startMin && nowMin < endMin;
    }
    // Overnight window (e.g. 22:00–02:00)
    const prevDay = (day + 6) % 7;
    if (nowMin >= startMin) return !hasDayRestriction || r.days.includes(day);
    if (nowMin < endMin) return !hasDayRestriction || r.days.includes(prevDay);
    return false;
  });
}

export function scheduledRuleMatchesItem(rule: DiscountRule, item: MenuItem): boolean {
  if (rule.scope === 'category') {
    return rule.categoryIds.includes(item.category);
  }
  if (rule.scope === 'item') {
    return rule.itemIds.includes(item.id);
  }
  return false;
}

export function scheduledRuleForItem(
  rules: DiscountRule[],
  item: MenuItem,
  now: Date
): DiscountRule | null {
  const active = activeScheduledRules(rules, now).filter((r) =>
    scheduledRuleMatchesItem(r, item)
  );
  if (active.length === 0) return null;

  const saving = (r: DiscountRule) =>
    r.kind === 'percent'
      ? Math.round((item.priceCents * r.value) / 100)
      : Math.min(item.priceCents, r.value);

  active.sort((a, b) => {
    const diff = saving(b) - saving(a);
    if (diff !== 0) return diff;
    return a.createdAt.localeCompare(b.createdAt);
  });
  return active[0];
}

export function scheduledRuleLabel(rule: DiscountRule): string {
  if (rule.id === 'hh-drinks') return `Vesela ura ${rule.value} %`;
  if (rule.id === 'hh-bites') {
    return rule.kind === 'amount'
      ? `Vesela ura −${Math.round(rule.value / 100)} €`
      : `Vesela ura ${rule.value} %`;
  }
  return rule.kind === 'percent'
    ? `${rule.name} ${rule.value} %`
    : `${rule.name} −${formatCents(rule.value)}`;
}

export function scheduledRuleBadgeText(rule: DiscountRule): string {
  if (rule.kind === 'percent') return `−${rule.value} %`;
  const euros = rule.value / 100;
  return Number.isInteger(euros) ? `−${euros} €` : `−${formatCents(rule.value)}`;
}

export function scheduledRuleDiscountCents(rule: DiscountRule, unitPriceCents: number): number {
  if (rule.kind === 'percent') {
    return Math.round((unitPriceCents * rule.value) / 100);
  }
  return Math.min(unitPriceCents, rule.value);
}

export function nextHappyHour(
  rules: DiscountRule[],
  now: Date
): { dayLabel: string; startTimeFormatted: string; ruleName: string } | null {
  const scheduled = rules.filter(
    (r) =>
      r.active &&
      r.trigger === 'scheduled' &&
      r.startTime &&
      r.endTime &&
      parseHHMM(r.startTime) !== parseHHMM(r.endTime)
  );
  if (scheduled.length === 0) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let offset = 0; offset < 7; offset++) {
    const day = (now.getDay() + offset) % 7;
    const candidates = scheduled
      .filter((r) => r.days.length === 0 || r.days.includes(day))
      .filter((r) => offset > 0 || parseHHMM(r.startTime!) > nowMin)
      .sort((a, b) => parseHHMM(a.startTime!) - parseHHMM(b.startTime!));

    if (candidates.length > 0) {
      const first = candidates[0];
      return {
        dayLabel: offset === 0 ? 'Danes' : DAY_NAMES_SHORT[day],
        startTimeFormatted: formatHHMM(first.startTime!),
        ruleName: first.name,
      };
    }
  }
  return null;
}

export function validateCoupon(
  rawCode: string,
  rules: DiscountRule[],
  order: Order,
  now: Date
): { ok: true; rule: DiscountRule } | { ok: false; error: string } {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, error: 'Te kode ne prepoznamo.' };
  }

  const rule = rules.find(
    (r) => r.trigger === 'coupon' && r.couponCode?.toUpperCase() === code && r.active
  );
  if (!rule) {
    return { ok: false, error: 'Te kode ne prepoznamo.' };
  }

  const todayKey = dateKey(now);
  if (rule.expiresOn && todayKey > rule.expiresOn) {
    return {
      ok: false,
      error: `Koda ${code} je potekla ${formatMonthDay(rule.expiresOn)}.`,
    };
  }

  if (rule.days.length > 0 && !rule.days.includes(now.getDay())) {
    return {
      ok: false,
      error: `Koda ${code} velja samo ob dnevih: ${formatDaysFull(rule.days)}.`,
    };
  }

  const existingCoupons = order.orderDiscounts.filter((d) => d.source === 'coupon');
  if (existingCoupons.some((d) => d.couponCode?.toUpperCase() === code)) {
    return { ok: false, error: `Koda ${code} je že uporabljena na tem računu.` };
  }
  if (existingCoupons.length > 0) {
    return { ok: false, error: 'Na račun je dovoljen samo en kupon.' };
  }

  const afterLines = Math.max(
    0,
    order.subtotalCents - order.compCents - order.lineDiscountCents
  );
  if (rule.minSubtotalCents > 0 && afterLines < rule.minSubtotalCents) {
    return {
      ok: false,
      error: `Za kodo ${code} mora račun pred popusti znašati najmanj ${formatCents(rule.minSubtotalCents)}.`,
    };
  }

  return { ok: true, rule };
}

export function needsManagerForOrderDiscount(
  kind: 'percent' | 'amount',
  value: number,
  ruleRequiresManager: boolean
): boolean {
  if (ruleRequiresManager) return true;
  return kind === 'percent' ? value > 20 : value > 2000;
}

export function needsManagerForItemDiscount(
  kind: 'percent' | 'amount',
  value: number
): boolean {
  return kind === 'percent' ? value > 20 : value > 1000;
}
