import {
  DiscountRule,
  MenuItem,
  Order,
  OrderDiscount,
  OrderLine,
  PaymentStatus,
  RestaurantSettings,
} from '../types';

export function formatCents(cents: number): string {
  if (!Number.isFinite(cents) || cents === 0) return '0,00 €';
  const isNegative = cents < 0;
  const absEur = Math.abs(Math.round(cents)) / 100;
  const formatted = `${absEur.toLocaleString('sl-SI', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
  return isNegative ? `-${formatted}` : formatted;
}

export function formatDiscountCents(cents: number): string {
  if (!Number.isFinite(cents) || cents <= 0) return formatCents(0);
  return `-${formatCents(cents)}`;
}

export function formatDollarsWhole(cents: number): string {
  const roundedEur = Math.round(cents / 100);
  return `${roundedEur.toLocaleString('sl-SI')} €`;
}

/** Oblikuje število po slovenskih pravilih z decimalno vejico (npr. 9.5 -> "9,5"). */
export function formatNumberSl(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(value).replace('.', ',');
}

/** Oblikuje odstotek po slovenskih pravilih s presledkom in decimalno vejico (npr. 9.5 -> "9,5 %"). */
export function formatPercentSl(value: number): string {
  return `${formatNumberSl(value)} %`;
}

/** Oblikuje število na določeno število decimalk s slovensko vejico (npr. 8.5 -> "8,50"). */
export function formatFixedSl(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return (0).toFixed(decimals).replace('.', ',');
  return value.toFixed(decimals).replace('.', ',');
}

export function computeLineDiscountCents(line: OrderLine): number {
  if (line.voided) return 0;
  const lineTotal = Math.round(line.unitPriceCentsSnapshot * line.quantity);
  if (line.lineDiscountType === 'comp') {
    return lineTotal;
  }
  if (line.lineDiscountType === 'none' || !line.lineDiscountKind) {
    return 0;
  }
  if (line.lineDiscountKind === 'percent') {
    return Math.round((lineTotal * line.lineDiscountValue) / 100);
  }
  return Math.min(lineTotal, line.lineDiscountValue * line.quantity);
}

/**
 * Slovenski izračun DDV: cene na jedilniku so bruto (z vključenim DDV).
 * - 'reduced' (9,5 % DDV): hrana in brezalkoholne pijače
 * - 'standard' (22 % DDV): alkoholne pijače in ostalo blago
 * - 'exempt' (0 % DDV): oproščeno DDV
 */
export function recalculateOrderTotals(
  order: Order,
  settings: RestaurantSettings,
  menuItemsMap: Map<string, MenuItem>,
  discountRulesMap?: Map<string, DiscountRule>
): Order {
  // Storno računi / dobropisi ohranijo negativne zneske in DDV/PDV osnove izvornega računa
  if (order.documentType === 'credit_note') {
    return order;
  }

  let subtotalCents = 0;
  let compCents = 0;
  let happyHourCents = 0;
  let lineDiscountCents = 0;

  const updatedLines = order.lines.map((line) => {
    const lineTotalCents = Math.round(line.unitPriceCentsSnapshot * line.quantity);
    if (line.voided) {
      return {
        ...line,
        lineTotalCents,
        lineDiscountCents: 0,
      };
    }
    const ld = computeLineDiscountCents({ ...line, lineTotalCents });
    subtotalCents += lineTotalCents;
    if (line.lineDiscountType === 'comp') {
      compCents += ld;
    } else if (line.lineDiscountType === 'happy_hour') {
      happyHourCents += ld;
      lineDiscountCents += ld;
    } else if (line.lineDiscountType === 'item') {
      lineDiscountCents += ld;
    }
    return {
      ...line,
      lineTotalCents,
      lineDiscountCents: ld,
    };
  });

  const afterLines = Math.max(0, subtotalCents - compCents - lineDiscountCents);
  let remaining = afterLines;

  const sortedDiscounts = [...(order.orderDiscounts || [])].sort((a, b) =>
    a.appliedAt.localeCompare(b.appliedAt)
  );

  let orderDiscountCents = 0;
  const updatedOrderDiscounts: OrderDiscount[] = sortedDiscounts.map((od) => {
    const rule = od.ruleId && discountRulesMap ? discountRulesMap.get(od.ruleId) : undefined;
    const minSubtotal = rule ? rule.minSubtotalCents : 0;
    if (od.source === 'coupon' && minSubtotal > afterLines) {
      return {
        ...od,
        amountCents: 0,
        note: `Min. znesek ${formatCents(minSubtotal)} pred popusti`,
      };
    }
    const amt =
      od.kind === 'percent'
        ? Math.round((remaining * od.value) / 100)
        : Math.min(remaining, od.value);
    remaining = Math.max(0, remaining - amt);
    orderDiscountCents += amt;
    return {
      ...od,
      amountCents: amt,
      note: null,
    };
  });

  const discountCents = compCents + lineDiscountCents + orderDiscountCents;
  const discountedSubtotal = Math.max(0, subtotalCents - discountCents);

  const serviceChargeCents = settings.serviceChargeEnabled
    ? Math.round((discountedSubtotal * settings.serviceChargePercent) / 100)
    : 0;

  let reducedGross = 0;
  let standardGross = 0;
  for (const line of updatedLines) {
    if (line.voided) continue;
    const item = menuItemsMap.get(line.menuItemId);
    const lineAfterDisc = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
    if (item && item.taxCategory === 'exempt') continue;
    if (item && item.taxCategory === 'reduced') {
      reducedGross += lineAfterDisc;
    } else {
      standardGross += lineAfterDisc;
    }
  }

  const ratio = afterLines > 0 ? Math.max(0, afterLines - orderDiscountCents) / afterLines : 1;
  const reducedGrossAdj = Math.round(reducedGross * ratio);
  const standardGrossAdj = Math.round(standardGross * ratio);

  const reducedRate = settings.taxRateReducedPercent ?? 9.5;
  const standardRate = settings.taxRatePercent ?? 22;

  const taxReducedBaseCents =
    reducedGrossAdj > 0 ? Math.round(reducedGrossAdj / (1 + reducedRate / 100)) : 0;
  const taxReducedCents = reducedGrossAdj - taxReducedBaseCents;

  const taxStandardBaseCents =
    standardGrossAdj > 0 ? Math.round(standardGrossAdj / (1 + standardRate / 100)) : 0;
  const taxStandardCents = standardGrossAdj - taxStandardBaseCents;

  const taxCents = taxReducedCents + taxStandardCents;

  // V Sloveniji je DDV že vključen v bruto ceni
  const totalDueCents = discountedSubtotal + serviceChargeCents;

  const amountPaidCents = order.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const refundedAmountCents = order.refunds.reduce((sum, r) => sum + r.amountCents, 0);
  const netPaid = amountPaidCents - refundedAmountCents;

  let paymentStatus: PaymentStatus = 'unpaid';
  if (refundedAmountCents > 0) {
    paymentStatus = netPaid <= 0 ? 'refunded' : 'partially_refunded';
  } else if (amountPaidCents >= totalDueCents && (totalDueCents > 0 || amountPaidCents > 0)) {
    paymentStatus = 'paid';
  } else if (amountPaidCents > 0) {
    paymentStatus = 'partially_paid';
  }

  return {
    ...order,
    lines: updatedLines,
    orderDiscounts: updatedOrderDiscounts,
    subtotalCents,
    lineDiscountCents,
    compCents,
    happyHourCents,
    orderDiscountCents,
    discountCents,
    serviceChargeCents,
    taxCents,
    taxReducedBaseCents,
    taxReducedCents,
    taxStandardBaseCents,
    taxStandardCents,
    totalDueCents,
    amountPaidCents,
    refundedAmountCents,
    paymentStatus,
  };
}

/** Deterministični demo ZOI / EOR za slovenski predogled računa (FURS simulacija). */
export function buildDemoFiscalCodes(orderNumber: string, openedAt: string): { zoi: string; eor: string } {
  const seedStr = `${orderNumber}|${openedAt}|SI-DEMO`;
  let h1 = 0xdeadbeef ^ seedStr.length;
  let h2 = 0x41c6ce57 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    const ch = seedStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const zoi = `${part(h1)}${part(h2)}${part(h1 ^ 0x9e3779b9)}${part(h2 ^ 0x85ebca6b)}`;
  const eor = `${part(h2).slice(0, 8)}-${part(h1).slice(0, 4)}-${part(h1 ^ h2).slice(0, 4)}-${part(h2 ^ 0x27d4eb2f).slice(0, 4)}-${part(h1).slice(0, 8)}${part(h2).slice(0, 4)}`;
  return { zoi, eor };
}

/** Sestavi polno številko računa glede na državo: SI (PROSTOR-NAPRAVA-ŠT) ali HR (ŠT/PROSTOR/NAPRAVA). */
export function formatFiscalReceiptNumber(
  orderNumber: string,
  settings: Pick<RestaurantSettings, 'businessPremiseId' | 'deviceId' | 'fiscalCountry'>
): string {
  const isHr = settings.fiscalCountry === 'HR';
  const premise = (settings.businessPremiseId || (isHr ? 'POSL1' : 'PROSTOR-1')).trim();
  const device = (settings.deviceId || (isHr ? '1' : 'BLAG-1')).trim();
  const numPart = orderNumber.replace(/^(RAC|ST|OSNUTEK)-/, '').replace(/^[A-Z]+-/, '');
  return isHr ? `${numPart}/${premise}/${device}` : `${premise}-${device}-${numPart}`;
}

/** Varno razčleni slovenski ali angleški decimalni zapis števila (npr. "9,5", "9.5", "1.234,56"). */
export function parseDecimalSl(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;
  let normalized: string;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  } else {
    normalized = cleaned;
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

/** Varno razčleni slovenski ali angleški zapis zneska v EUR (npr. "12,50" ali "12.50") v cente. */
export function parseEurToCents(raw: string): number {
  const cleaned = raw.trim().replace(/€/g, '').replace(/\s+/g, '');
  if (!cleaned) return NaN;
  const num = parseDecimalSl(cleaned);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
}
