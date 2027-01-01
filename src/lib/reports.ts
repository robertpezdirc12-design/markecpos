import {
  Category,
  MenuItem,
  Order,
  RestaurantSettings,
  Shift,
} from '../types';
import { addDaysKey, dateKey, daysSince2025, formatDateShort } from './time';
import { formatCents } from './totals';
import { loadArticleMetaMap } from './articleMetaStore';

export interface HourlyBucket {
  hour: number;
  avgNetCents: number;
  totalNetCents: number;
  checks: number;
}

export interface TopSellerRow {
  menuItemId: string;
  name: string;
  quantity: number;
  netCents: number;
  unitPriceCents?: number;
}

export interface CategoryMixRow {
  categoryId: string;
  categoryName: string;
  netCents: number;
  sharePercent: number;
  itemsSold: number;
}

export interface DailyNetRow {
  dateKey: string;
  dateLabel: string;
  netCents: number;
  checks: number;
}

export interface OperatorSalesRow {
  operatorId: string;
  operatorName: string;
  checks: number;
  netCents: number;
  cashCents: number;
  cardCents: number;
  tipsCents: number;
  refundsCents: number;
  avgCheckCents: number;
}

/** Prodaja po operaterjih za izbrano obdobje (zaključeni računi, vključno s storni). */
export function buildOperatorSalesRows(orders: Order[]): OperatorSalesRow[] {
  const map = new Map<string, OperatorSalesRow>();
  for (const o of orders) {
    const id = o.operatorId || o.operatorName || 'neznan';
    let row = map.get(id);
    if (!row) {
      row = {
        operatorId: id,
        operatorName: o.operatorName || 'Neznan operater',
        checks: 0,
        netCents: 0,
        cashCents: 0,
        cardCents: 0,
        tipsCents: 0,
        refundsCents: 0,
        avgCheckCents: 0,
      };
      map.set(id, row);
    }
    const orderNet =
      o.documentType === 'credit_note'
        ? o.totalDueCents
        : Math.max(0, o.subtotalCents - o.discountCents);
    row.netCents += orderNet;
    if (o.documentType !== 'credit_note') row.checks += 1;
    for (const p of o.payments) {
      if (p.method === 'card_demo') {
        row.cardCents += p.amountCents;
        row.tipsCents += p.tipCents || 0;
      } else {
        row.cashCents += p.amountCents;
      }
    }
    for (const r of o.refunds) row.refundsCents += r.amountCents;
  }
  const rows = Array.from(map.values());
  for (const row of rows) {
    row.avgCheckCents = row.checks > 0 ? Math.round(row.netCents / row.checks) : 0;
  }
  return rows.sort((a, b) => b.netCents - a.netCents || a.operatorName.localeCompare(b.operatorName, 'sl'));
}

export interface ReasonRow {
  reason: string;
  count: number;
  amountCents: number;
}

export interface PeriodReport {
  fromKey: string;
  toKey: string;
  daysCount: number;
  checks: number;
  dineInChecks: number;
  takeawayChecks: number;
  covers: number;
  grossCents: number;
  happyHourCents: number;
  itemDiscountCents: number;
  compCents: number;
  staffDiscountCents: number;
  couponDiscountCents: number;
  orderDiscountCents: number;
  discountsTotalCents: number;
  netCents: number;
  serviceChargeCents: number;
  taxCents: number;
  totalCollectedCents: number;
  avgCheckCents: number;
  avgCoverCents: number;
  tableTurns: number;
  cardPaymentsCount: number;
  cardPaymentsCents: number;
  cardTipsCents: number;
  cashPaymentsCount: number;
  cashPaymentsCents: number;
  refundsCount: number;
  refundsCents: number;
  cashRefundsCents: number;
  netTendersCents: number;
  voidsCount: number;
  voidsCents: number;
  compReasons: ReasonRow[];
  voidReasons: ReasonRow[];
  hourly: HourlyBucket[];
  topSellersByQty: TopSellerRow[];
  topSellersByRev: TopSellerRow[];
  categoryMix: CategoryMixRow[];
  dailyNet: DailyNetRow[];
  nonFiscal: {
    internalCount: number;
    internalCents: number;
    representationCount: number;
    representationCents: number;
    deliveryCount: number;
    deliveryCents: number;
  };
}

export function isFiscalSaleOrder(order: Pick<Order, 'settlementKind'>): boolean {
  return !order.settlementKind || order.settlementKind === 'sale';
}

export function orderBusinessDateKey(order: Pick<Order, 'openedAt'>): string {
  return dateKey(new Date(order.openedAt));
}

export function closedOrdersInRange(
  allOrders: Order[],
  fromKey: string,
  toKey: string
): Order[] {
  return allOrders.filter((o) => {
    if (o.serviceStatus !== 'closed') return false;
    if (!isFiscalSaleOrder(o)) return false;
    const dk = orderBusinessDateKey(o);
    return dk >= fromKey && dk <= toKey;
  });
}

export function closedNonFiscalOrdersInRange(
  allOrders: Order[],
  fromKey: string,
  toKey: string
): Order[] {
  return allOrders.filter((o) => {
    if (o.serviceStatus !== 'closed') return false;
    if (isFiscalSaleOrder(o)) return false;
    const dk = orderBusinessDateKey(o);
    return dk >= fromKey && dk <= toKey;
  });
}

export function paidUnclosedOrdersInRange(
  allOrders: Order[],
  fromKey: string,
  toKey: string
): Order[] {
  return allOrders.filter((o) => {
    if (o.serviceStatus === 'closed' || o.serviceStatus === 'canceled') return false;
    if (o.amountPaidCents <= 0) return false;
    const dk = orderBusinessDateKey(o);
    return dk >= fromKey && dk <= toKey;
  });
}

export function paidUnclosedNotice(count: number, amountCents: number): string {
  const amount = formatCents(amountCents);
  if (count === 1) {
    return `V tem obdobju je še 1 odprt račun z zabeleženim plačilom (${amount}) — poročilo ga upošteva šele ob zaključku.`;
  }
  if (count === 2) {
    return `V tem obdobju sta še 2 odprta računa z zabeleženim plačilom (${amount}) — poročilo ju upošteva šele ob zaključku.`;
  }
  if (count <= 4) {
    return `V tem obdobju so še ${count} odprta računa z zabeleženim plačilom (${amount}) — poročilo jih upošteva šele ob zaključku.`;
  }
  return `V tem obdobju je še ${count} odprtih računov z zabeleženim plačilom (${amount}) — poročilo jih upošteva šele ob zaključku.`;
}

export function computePeriodReport(
  allOrders: Order[],
  fromKey: string,
  toKey: string,
  menuItems: MenuItem[],
  categories: Category[],
  tableCount = 12
): PeriodReport {
  const closed = closedOrdersInRange(allOrders, fromKey, toKey);
  const nonFiscalOrders = closedNonFiscalOrdersInRange(allOrders, fromKey, toKey);
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));

  // Count calendar days in [fromKey, toKey]
  let daysCount = 0;
  const dayKeys: string[] = [];
  let cursor = fromKey;
  while (cursor <= toKey && daysCount < 60) {
    dayKeys.push(cursor);
    daysCount++;
    cursor = addDaysKey(cursor, 1);
  }
  if (daysCount === 0) daysCount = 1;

  let dineInChecks = 0;
  let takeawayChecks = 0;
  let covers = 0;
  let grossCents = 0;
  let happyHourCents = 0;
  let itemDiscountCents = 0;
  let compCents = 0;
  let staffDiscountCents = 0;
  let couponDiscountCents = 0;
  let orderDiscountCents = 0;
  let serviceChargeCents = 0;
  let taxCents = 0;

  let cardPaymentsCount = 0;
  let cardPaymentsCents = 0;
  let cardTipsCents = 0;
  let cashPaymentsCount = 0;
  let cashPaymentsCents = 0;
  let refundsCount = 0;
  let refundsCents = 0;
  let cashRefundsCents = 0;

  let voidsCount = 0;
  let voidsCents = 0;

  const compReasonMap = new Map<string, ReasonRow>();
  const voidReasonMap = new Map<string, ReasonRow>();

  const hourlyMap = new Map<number, { netCents: number; checks: number }>();
  for (let h = 11; h <= 22; h++) {
    hourlyMap.set(h, { netCents: 0, checks: 0 });
  }

  const itemStatsMap = new Map<string, TopSellerRow>();
  const catStatsMap = new Map<string, { netCents: number; itemsSold: number }>();
  for (const c of categories) {
    catStatsMap.set(c.id, { netCents: 0, itemsSold: 0 });
  }

  const dailyMap = new Map<string, { netCents: number; checks: number }>();
  for (const dk of dayKeys) {
    dailyMap.set(dk, { netCents: 0, checks: 0 });
  }

  for (const o of closed) {
    if (o.type === 'dine_in') dineInChecks++;
    else takeawayChecks++;

    covers += o.guestCount;
    grossCents += o.subtotalCents;
    happyHourCents += o.happyHourCents;
    itemDiscountCents += Math.max(0, o.lineDiscountCents - o.happyHourCents);
    compCents += o.compCents;
    orderDiscountCents += o.orderDiscountCents;
    serviceChargeCents += o.serviceChargeCents;
    taxCents += o.taxCents;

    for (const od of o.orderDiscounts) {
      if (od.source === 'coupon') couponDiscountCents += od.amountCents;
      else staffDiscountCents += od.amountCents;
    }

    const orderNet = Math.max(0, o.subtotalCents - o.discountCents);
    const dk = orderBusinessDateKey(o);
    const dEntry = dailyMap.get(dk);
    if (dEntry) {
      dEntry.netCents += orderNet;
      dEntry.checks += 1;
    }

    const openHour = new Date(o.openedAt).getHours();
    const hBucket = hourlyMap.get(openHour);
    if (hBucket) {
      hBucket.netCents += orderNet;
      hBucket.checks += 1;
    }

    for (const l of o.lines) {
      if (l.voided) {
        if (l.sent) {
          voidsCount += l.quantity;
          voidsCents += l.lineTotalCents;
          const rKey = l.voidReason || 'Drugo';
          const prev = voidReasonMap.get(rKey) || { reason: rKey, count: 0, amountCents: 0 };
          prev.count += l.quantity;
          prev.amountCents += l.lineTotalCents;
          voidReasonMap.set(rKey, prev);
        }
        continue;
      }

      if (l.lineDiscountType === 'comp') {
        const rKey = l.compReason || 'Drugo';
        const prev = compReasonMap.get(rKey) || { reason: rKey, count: 0, amountCents: 0 };
        prev.count += l.quantity;
        prev.amountCents += l.lineDiscountCents;
        compReasonMap.set(rKey, prev);
      }

      const lineNet = Math.max(0, l.lineTotalCents - l.lineDiscountCents);
      const articleMetaMap = loadArticleMetaMap();
      if (!articleMetaMap[l.menuItemId]?.hideInRegisterSales) {
        const existingItem = itemStatsMap.get(l.menuItemId);
        const unitPriceCents = menuMap.get(l.menuItemId)?.priceCents ?? 0;
        if (existingItem) {
          existingItem.quantity += l.quantity;
          existingItem.netCents += lineNet;
          existingItem.unitPriceCents = unitPriceCents;
        } else {
          itemStatsMap.set(l.menuItemId, {
            menuItemId: l.menuItemId,
            name: l.nameSnapshot,
            quantity: l.quantity,
            netCents: lineNet,
            unitPriceCents,
          });
        }
      }

      const menuItem = menuMap.get(l.menuItemId);
      if (menuItem) {
        const cEntry = catStatsMap.get(menuItem.category) || { netCents: 0, itemsSold: 0 };
        cEntry.netCents += lineNet;
        cEntry.itemsSold += l.quantity;
        catStatsMap.set(menuItem.category, cEntry);
      }
    }

    for (const p of o.payments) {
      if (p.method === 'card_demo') {
        cardPaymentsCount++;
        cardPaymentsCents += p.amountCents;
        cardTipsCents += p.tipCents || 0;
      } else {
        cashPaymentsCount++;
        cashPaymentsCents += p.amountCents;
      }
    }

    for (const r of o.refunds) {
      refundsCount++;
      refundsCents += r.amountCents;
      if (r.method === 'cash') {
        cashRefundsCents += r.amountCents;
      }
    }
  }

  const checks = closed.length;
  const discountsTotalCents = compCents + happyHourCents + itemDiscountCents + orderDiscountCents;
  const netCents = Math.max(0, grossCents - discountsTotalCents);
  const totalCollectedCents = netCents + serviceChargeCents;
  const avgCheckCents = checks > 0 ? Math.round(netCents / checks) : 0;
  const avgCoverCents = covers > 0 ? Math.round(netCents / covers) : 0;
  const safeDays = daysCount > 0 ? daysCount : 1;
  const tableTurns =
    tableCount > 0 && daysCount > 0
      ? Number((dineInChecks / (tableCount * daysCount)).toFixed(1))
      : 0;
  const netTendersCents = cardPaymentsCents + cashPaymentsCents - refundsCents;

  const hourly: HourlyBucket[] = [];
  for (let h = 11; h <= 22; h++) {
    const b = hourlyMap.get(h)!;
    hourly.push({
      hour: h,
      avgNetCents: Math.round(b.netCents / safeDays),
      totalNetCents: b.netCents,
      checks: b.checks,
    });
  }

  const allItems = Array.from(itemStatsMap.values());
  const topSellersByQty = [...allItems]
    .sort((a, b) => b.quantity - a.quantity || b.netCents - a.netCents)
    .slice(0, 10);
  const topSellersByRev = [...allItems]
    .sort((a, b) => b.netCents - a.netCents || b.quantity - a.quantity)
    .slice(0, 10);

  const totalCatNet = Array.from(catStatsMap.values()).reduce((s, c) => s + c.netCents, 0);
  const rawCats = categories.map((c) => {
    const entry = catStatsMap.get(c.id) || { netCents: 0, itemsSold: 0 };
    return {
      categoryId: c.id,
      categoryName: c.name,
      netCents: entry.netCents,
      itemsSold: entry.itemsSold,
      rawPct: totalCatNet > 0 ? (entry.netCents * 100) / totalCatNet : 0,
    };
  });

  let pctSum = 0;
  const categoryMix: CategoryMixRow[] = rawCats.map((c, idx) => {
    let sharePercent = 0;
    if (totalCatNet > 0) {
      if (idx === rawCats.length - 1) {
        sharePercent = Math.max(0, 100 - pctSum);
      } else {
        sharePercent = Math.round(c.rawPct);
        pctSum += sharePercent;
      }
    }
    return {
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      netCents: c.netCents,
      sharePercent,
      itemsSold: c.itemsSold,
    };
  });

  const dailyNet: DailyNetRow[] = dayKeys.map((dk) => {
    const d = dailyMap.get(dk)!;
    return {
      dateKey: dk,
      dateLabel: formatDateShort(dk),
      netCents: d.netCents,
      checks: d.checks,
    };
  });

  return {
    fromKey,
    toKey,
    daysCount,
    checks,
    dineInChecks,
    takeawayChecks,
    covers,
    grossCents,
    happyHourCents,
    itemDiscountCents,
    compCents,
    staffDiscountCents,
    couponDiscountCents,
    orderDiscountCents,
    discountsTotalCents,
    netCents,
    serviceChargeCents,
    taxCents,
    totalCollectedCents,
    avgCheckCents,
    avgCoverCents,
    tableTurns,
    cardPaymentsCount,
    cardPaymentsCents,
    cardTipsCents,
    cashPaymentsCount,
    cashPaymentsCents,
    refundsCount,
    refundsCents,
    cashRefundsCents,
    netTendersCents,
    voidsCount,
    voidsCents,
    compReasons: Array.from(compReasonMap.values()).sort((a, b) => b.amountCents - a.amountCents),
    voidReasons: Array.from(voidReasonMap.values()).sort((a, b) => b.amountCents - a.amountCents),
    hourly,
    topSellersByQty,
    topSellersByRev,
    categoryMix,
    dailyNet,
    nonFiscal: nonFiscalOrders.reduce(
      (acc, ord) => {
        const val = Math.max(0, ord.totalDueCents);
        if (ord.settlementKind === 'internal_consumption') {
          acc.internalCount += 1;
          acc.internalCents += val;
        } else if (ord.settlementKind === 'representation') {
          acc.representationCount += 1;
          acc.representationCents += val;
        } else if (ord.settlementKind === 'delivery_note') {
          acc.deliveryCount += 1;
          acc.deliveryCents += val;
        }
        return acc;
      },
      {
        internalCount: 0,
        internalCents: 0,
        representationCount: 0,
        representationCents: 0,
        deliveryCount: 0,
        deliveryCents: 0,
      }
    ),
  };
}

export interface ZReportData {
  dateKey: string;
  dateLabel: string;
  zNumber: number;
  report: PeriodReport;
  shift: {
    openingFloatCents: number;
    cashSalesCents: number;
    cashRefundsCents: number;
    paidInCents: number;
    paidOutCents: number;
    expectedCashCents: number;
    countedCashCents: number | null;
    varianceCents: number | null;
    status: 'open' | 'closed';
  } | null;
  fiscal: {
    liveCount: number;
    demoCount: number;
    pendingOfflineCount: number;
    creditNotesCount: number;
    creditNotesCents: number;
  };
}

export function buildZReport(
  targetDateKey: string,
  allOrders: Order[],
  shifts: Shift[],
  menuItems: MenuItem[],
  categories: Category[],
  settings: RestaurantSettings
): ZReportData {
  const report = computePeriodReport(
    allOrders,
    targetDateKey,
    targetDateKey,
    menuItems,
    categories,
    12
  );

  const shift = shifts.find((s) => dateKey(new Date(s.openedAt)) === targetDateKey) || null;
  let shiftSummary: ZReportData['shift'] = null;
  if (shift) {
    const cashSalesCents = report.cashPaymentsCents;
    const cashRefundsCents = report.cashRefundsCents;
    const expectedCashCents =
      shift.openingFloatCents +
      cashSalesCents -
      cashRefundsCents +
      shift.paidInCents -
      shift.paidOutCents;
    const counted = shift.countedCashCents ?? shift.closingCountedCashCents ?? null;
    const variance = counted !== null ? counted - expectedCashCents : null;
    shiftSummary = {
      openingFloatCents: shift.openingFloatCents,
      cashSalesCents,
      cashRefundsCents,
      paidInCents: shift.paidInCents,
      paidOutCents: shift.paidOutCents,
      expectedCashCents,
      countedCashCents: counted,
      varianceCents: variance,
      status: shift.status,
    };
  }

  const dayClosedOrders = closedOrdersInRange(allOrders, targetDateKey, targetDateKey);
  let liveCount = 0;
  let demoCount = 0;
  let pendingOfflineCount = 0;
  let creditNotesCount = 0;
  let creditNotesCents = 0;
  for (const o of dayClosedOrders) {
    if (o.documentType === 'credit_note') {
      creditNotesCount++;
      creditNotesCents += Math.abs(o.totalDueCents);
    }
    if (o.fiscalStatus === 'pending_sync' || o.fiscalStatus === 'failed') {
      pendingOfflineCount++;
    } else if (o.fiscalMode === 'live') {
      liveCount++;
    } else {
      demoCount++;
    }
  }

  return {
    dateKey: targetDateKey,
    dateLabel: formatDateShort(targetDateKey),
    zNumber: 1000 + daysSince2025(targetDateKey),
    report,
    shift: shiftSummary,
    fiscal: {
      liveCount,
      demoCount,
      pendingOfflineCount,
      creditNotesCount,
      creditNotesCents,
    },
  };
}

export function percentDelta(current: number, previous: number): { label: string; direction: 'up' | 'down' | 'flat' } {
  if (previous === 0) {
    return { label: '–', direction: 'flat' };
  }
  const pct = ((current - previous) / previous) * 100;
  const roundedStr = pct.toFixed(1).replace('.', ',');
  const roundedNum = Number(pct.toFixed(1));
  if (roundedNum > 0) return { label: `+${roundedStr}%`, direction: 'up' };
  if (roundedNum < 0) return { label: `${roundedStr}%`, direction: 'down' };
  return { label: '0,0%', direction: 'flat' };
}

export function generateReportCSV(
  allOrders: Order[],
  fromKey: string,
  toKey: string,
  menuItems: MenuItem[],
  categories: Category[]
): string {
  const headers = [
    'Datum',
    'Računi',
    'Gosti',
    'Bruto',
    'Vesela ura',
    'Popusti na postavke',
    'Gratis',
    'Popusti na račun',
    'Neto',
    'DDV',
    'Postrežnina',
    'Gotovina',
    'Kartica',
    'Vračila',
    'Št. stornacij',
    'Vrednost stornacij',
  ];

  const rows: string[][] = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromKey) && /^\d{4}-\d{2}-\d{2}$/.test(toKey)) {
    let cursor = fromKey;
    let guard = 0;
    while (cursor <= toKey && guard < 60) {
      const r = computePeriodReport(allOrders, cursor, cursor, menuItems, categories);
      rows.push([
        cursor,
        String(r.checks),
        String(r.covers),
        (r.grossCents / 100).toFixed(2),
        (r.happyHourCents / 100).toFixed(2),
        (r.itemDiscountCents / 100).toFixed(2),
        (r.compCents / 100).toFixed(2),
        (r.orderDiscountCents / 100).toFixed(2),
        (r.netCents / 100).toFixed(2),
        (r.taxCents / 100).toFixed(2),
        (r.serviceChargeCents / 100).toFixed(2),
        (r.cashPaymentsCents / 100).toFixed(2),
        (r.cardPaymentsCents / 100).toFixed(2),
        (r.refundsCents / 100).toFixed(2),
        String(r.voidsCount),
        (r.voidsCents / 100).toFixed(2),
      ]);
      const next = addDaysKey(cursor, 1);
      if (next <= cursor) break;
      cursor = next;
      guard++;
    }
  }

  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

export function sanitizeCsvValue(value: string): string {
  const isNumeric = /^-?\d+(?:[.,]\d+)?$/.test(value);
  return !isNumeric && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function escapeCsvCell(value: string): string {
  const safe = sanitizeCsvValue(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** CSV izvoz zbirnega poročila po operaterjih za izbrano obdobje. */
export function generateOperatorReportCSV(
  allOrders: Order[],
  fromKey: string,
  toKey: string
): string {
  const headers = [
    'Operater',
    'Računi',
    'Neto prodaja',
    'Gotovina',
    'Kartica',
    'Napitnine',
    'Vračila',
    'Povprečen račun',
  ];
  const rows = buildOperatorSalesRows(closedOrdersInRange(allOrders, fromKey, toKey)).map((r) => [
    r.operatorName,
    String(r.checks),
    (r.netCents / 100).toFixed(2),
    (r.cashCents / 100).toFixed(2),
    (r.cardCents / 100).toFixed(2),
    (r.tipsCents / 100).toFixed(2),
    (r.refundsCents / 100).toFixed(2),
    (r.avgCheckCents / 100).toFixed(2),
  ]);
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

