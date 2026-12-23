import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  auth,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutUser,
  type User,
} from './firebase';
import {
  ensureWorkspaceExists,
  resetWorkspaceInCloud,
  saveConfigDoc,
  subscribeWorkspace,
  upsertWorkspaceBatch,
  upsertWorkspaceDoc,
  type WorkspaceSeedData,
} from './cloudSync';
import {
  RestaurantSettings,
  Operator,
  Category,
  ModifierGroup,
  MenuItem,
  RestaurantTable,
  Customer,
  Order,
  Shift,
  Reservation,
  WaitlistEntry,
  DiscountRule,
  StockLogEntry,
  StockChange,
  DeliveryNote,
  DeliveryNoteDraftInput,
  DeliveryNoteLineItem,
  AttendanceRecord,
} from './types';
import {
  buildSeed,
  initialCategories,
  initialMenuItems,
  initialModifierGroups,
  normalizeDishImageUrl,
} from './demoData';
import {
  buildDemoFiscalCodes,
  formatCents,
  formatFiscalReceiptNumber,
  recalculateOrderTotals,
} from './lib/totals';
import {
  buildFiscalQrPayload,
  buildStornoCreditNoteOrder,
  getFiscalCountry,
  resolveOrderPaymentCode,
} from './lib/fiscal';
import { requestFiscalSign } from './lib/fiscalClient';
import { computeAttendanceTotals } from './lib/attendance';

export { formatCents, recalculateOrderTotals };

/** Izračuna točne seštevke izmene iz vseh naročil, vezanih na to izmeno. */
export function computeShiftAggregates(shift: Shift, allOrders: Order[]) {
  const shiftOrders = allOrders.filter((o) => o.shiftId === shift.id);
  let cashSalesCents = 0;
  let cardSalesCents = 0;
  let cashRefundsCents = 0;
  let totalRefundsCents = 0;
  let totalDiscountCents = 0;
  let totalTaxCents = 0;

  for (const ord of shiftOrders) {
    const isFiscalSale = !ord.settlementKind || ord.settlementKind === 'sale';
    if (ord.serviceStatus !== 'canceled' && isFiscalSale) {
      totalDiscountCents += ord.discountCents || 0;
      totalTaxCents += ord.taxCents || 0;
    }
    totalRefundsCents += ord.refundedAmountCents || 0;
    for (const p of ord.payments || []) {
      if (p.shiftId === shift.id || (!p.shiftId && ord.shiftId === shift.id)) {
        if (p.method === 'cash') cashSalesCents += p.amountCents;
        else cardSalesCents += p.amountCents;
      }
    }
    for (const r of ord.refunds || []) {
      if (r.shiftId === shift.id || (!r.shiftId && ord.shiftId === shift.id)) {
        if (r.method === 'cash') cashRefundsCents += r.amountCents;
      }
    }
  }

  // Dodamo še plačila/vračila, zabeležena na starejših naročilih med to izmeno
  const shiftOrderIds = new Set(shiftOrders.map((o) => o.id));
  for (const ord of allOrders) {
    if (shiftOrderIds.has(ord.id)) continue;
    for (const p of ord.payments || []) {
      if (p.shiftId === shift.id) {
        if (p.method === 'cash') cashSalesCents += p.amountCents;
        else cardSalesCents += p.amountCents;
      }
    }
    for (const r of ord.refunds || []) {
      if (r.shiftId === shift.id) {
        totalRefundsCents += r.amountCents;
        if (r.method === 'cash') cashRefundsCents += r.amountCents;
      }
    }
  }

  const movementsList = shift.cashMovements || shift.movements || [];
  let paidInCents = 0;
  let paidOutCents = 0;
  for (const m of movementsList) {
    if (m.type === 'paid_in') paidInCents += m.amountCents;
    else paidOutCents += m.amountCents;
  }

  const expectedCashCents =
    shift.openingFloatCents + cashSalesCents - cashRefundsCents + paidInCents - paidOutCents;

  return {
    orderCount: shiftOrders.length,
    cashSalesCents,
    cardSalesCents,
    totalSalesCents: cashSalesCents + cardSalesCents,
    cashRefundsCents,
    totalRefundsCents,
    totalDiscountCents,
    totalTaxCents,
    paidInCents,
    paidOutCents,
    expectedCashCents,
  };
}

export const STORAGE_KEYS = {
  SETTINGS: 'counter_pos_settings_si_v1',
  OPERATORS: 'counter_pos_operators_si_v1',
  ACTIVE_OPERATOR_ID: 'counter_pos_active_operator_id_si_v1',
  CATEGORIES: 'counter_pos_categories_si_v1',
  MODIFIER_GROUPS: 'counter_pos_modifier_groups_si_v1',
  MENU_ITEMS: 'counter_pos_menu_items_si_v1',
  TABLES: 'counter_pos_tables_si_v1',
  CUSTOMERS: 'counter_pos_customers_si_v1',
  SHIFTS: 'counter_pos_shifts_si_v1',
  ORDERS: 'counter_pos_orders_si_v1',
  ORDER_HISTORY: 'counter_pos_order_history_si_v1',
  RESERVATIONS: 'counter_pos_reservations_si_v1',
  WAITLIST: 'counter_pos_waitlist_si_v1',
  DISCOUNT_RULES: 'counter_pos_discount_rules_si_v1',
  STOCK_LOG: 'counter_pos_stock_log_si_v1',
  DELIVERY_NOTES: 'counter_pos_delivery_notes_si_v1',
  ATTENDANCE: 'counter_pos_attendance_si_v1',
  CURRENT_REGISTER_ORDER_ID: 'counter_pos_current_reg_order_id_si_v1',
  SEEDED_AT: 'counter_pos_seeded_at_si_v1',
  CATALOG_VERSION: 'counter_pos_catalog_version_si_v1',
} as const;

const CURRENT_CATALOG_VERSION = '2026_12_full_917';

let quotaHandler: (() => void) | null = null;
export function registerQuotaErrorHandler(fn: (() => void) | null) {
  quotaHandler = fn;
}

export function writeKey(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014)
    ) {
      quotaHandler?.();
    }
    return false;
  }
}

function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeMenuItems(items: MenuItem[]): MenuItem[] {
  return items.map((item) => {
    const normalizedImage = normalizeDishImageUrl(item.image);
    return normalizedImage === item.image ? item : { ...item, image: normalizedImage };
  });
}

function removeV1Keys() {
  const toDelete: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('counter_pos_') && k.endsWith('_v1')) {
      toDelete.push(k);
    }
  }
  for (const k of toDelete) {
    localStorage.removeItem(k);
  }
}

function writeSeedToStorage(seed: ReturnType<typeof buildSeed>) {
  writeKey(STORAGE_KEYS.SETTINGS, JSON.stringify(seed.settings));
  writeKey(STORAGE_KEYS.OPERATORS, JSON.stringify(seed.operators));
  writeKey(STORAGE_KEYS.ACTIVE_OPERATOR_ID, seed.operators[0].id);
  writeKey(STORAGE_KEYS.CATEGORIES, JSON.stringify(seed.categories));
  writeKey(STORAGE_KEYS.MODIFIER_GROUPS, JSON.stringify(seed.modifierGroups));
  writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify(seed.menuItems));
  writeKey(STORAGE_KEYS.TABLES, JSON.stringify(seed.tables));
  writeKey(STORAGE_KEYS.CUSTOMERS, JSON.stringify(seed.customers));
  writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(seed.shifts));
  writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(seed.orders));
  writeKey(STORAGE_KEYS.ORDER_HISTORY, JSON.stringify(seed.orderHistory));
  writeKey(STORAGE_KEYS.RESERVATIONS, JSON.stringify(seed.reservations));
  writeKey(STORAGE_KEYS.WAITLIST, JSON.stringify(seed.waitlist));
  writeKey(STORAGE_KEYS.DISCOUNT_RULES, JSON.stringify(seed.discountRules));
  writeKey(STORAGE_KEYS.STOCK_LOG, JSON.stringify(seed.stockLog));
  writeKey(STORAGE_KEYS.DELIVERY_NOTES, JSON.stringify(seed.deliveryNotes));
  writeKey(STORAGE_KEYS.CURRENT_REGISTER_ORDER_ID, seed.currentRegisterOrderId);
  writeKey(STORAGE_KEYS.SEEDED_AT, new Date().toISOString());
  writeKey(STORAGE_KEYS.CATALOG_VERSION, CURRENT_CATALOG_VERSION);
}

function mergeCatalogDefaultsIntoLocalStorage(): void {
  const existingCats = readJson<Category[]>(STORAGE_KEYS.CATEGORIES, []);
  const existingCatIds = new Set(existingCats.map((c) => c.id));
  const missingCats = initialCategories.filter((c) => !existingCatIds.has(c.id));
  if (missingCats.length > 0 || existingCats.length === 0) {
    const nextCats = [...existingCats, ...missingCats].sort((a, b) => a.sortOrder - b.sortOrder);
    writeKey(STORAGE_KEYS.CATEGORIES, JSON.stringify(nextCats));
  }

  const existingGroups = readJson<ModifierGroup[]>(STORAGE_KEYS.MODIFIER_GROUPS, []);
  const existingGroupIds = new Set(existingGroups.map((g) => g.id));
  const missingGroups = initialModifierGroups.filter((g) => !existingGroupIds.has(g.id));
  if (missingGroups.length > 0 || existingGroups.length === 0) {
    writeKey(STORAGE_KEYS.MODIFIER_GROUPS, JSON.stringify([...existingGroups, ...missingGroups]));
  }

  const existingItems = normalizeMenuItems(readJson<MenuItem[]>(STORAGE_KEYS.MENU_ITEMS, []));
  const existingItemIds = new Set(existingItems.map((m) => m.id));
  const existingItemNames = new Set(existingItems.map((m) => m.name.trim().toLowerCase()));
  const missingItems = initialMenuItems.filter(
    (m) => !existingItemIds.has(m.id) && !existingItemNames.has(m.name.trim().toLowerCase())
  );
  if (missingItems.length > 0) {
    writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify([...existingItems, ...missingItems]));
  }

  const existingRules = readJson<DiscountRule[]>(STORAGE_KEYS.DISCOUNT_RULES, []);
  let rulesChanged = false;
  const nextRules = existingRules.map((r) => {
    if (
      r.id === 'hh-drinks' &&
      !r.categoryIds.includes('beer') &&
      !r.categoryIds.includes('wine')
    ) {
      rulesChanged = true;
      return {
        ...r,
        categoryIds: Array.from(new Set([...r.categoryIds, 'beer', 'wine', 'cocktails'])),
      };
    }
    return r;
  });
  if (rulesChanged) {
    writeKey(STORAGE_KEYS.DISCOUNT_RULES, JSON.stringify(nextRules));
  }

  writeKey(STORAGE_KEYS.CATALOG_VERSION, CURRENT_CATALOG_VERSION);
}

function ensureSeeded(): ReturnType<typeof buildSeed> | null {
  if (!localStorage.getItem(STORAGE_KEYS.SEEDED_AT)) {
    const seed = buildSeed(new Date());
    writeSeedToStorage(seed);
    removeV1Keys();
    return seed;
  }
  if (localStorage.getItem(STORAGE_KEYS.CATALOG_VERSION) !== CURRENT_CATALOG_VERSION) {
    mergeCatalogDefaultsIntoLocalStorage();
  }
  return null;
}

export function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return isoString;
  }
}

export function formatDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString('sl-SI', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

function downloadCSV(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportOrdersCSV(orders: Order[], filename = `pos_blagajna_narocila_${new Date().toISOString().split('T')[0]}.csv`): void {
  const headers = [
    'Številka naročila',
    'Odprto',
    'Zaprto',
    'Vrsta',
    'Miza',
    'Gosti',
    'Stranka',
    'Operater',
    'Status postrežbe',
    'Status plačila',
    'Vmesni znesek',
    'Popusti',
    'Gratis',
    'Neto',
    'Postrežnina',
    'DDV',
    'Skupaj za plačilo',
    'Plačano',
    'Vrnjeno',
  ];
  const rows = orders.map((o) => {
    const net = Math.max(0, o.subtotalCents - o.discountCents);
    return [
      o.orderNumber,
      o.openedAt,
      o.closedAt || '',
      o.type === 'dine_in' ? 'V lokalu' : 'Za s seboj',
      o.tableNumber ? String(o.tableNumber) : 'Za s seboj',
      String(o.guestCount),
      o.customerName || '',
      o.operatorName,
      o.serviceStatus,
      o.paymentStatus,
      (o.subtotalCents / 100).toFixed(2),
      ((o.lineDiscountCents + o.orderDiscountCents) / 100).toFixed(2),
      (o.compCents / 100).toFixed(2),
      (net / 100).toFixed(2),
      (o.serviceChargeCents / 100).toFixed(2),
      (o.taxCents / 100).toFixed(2),
      (o.totalDueCents / 100).toFixed(2),
      (o.amountPaidCents / 100).toFixed(2),
      (o.refundedAmountCents / 100).toFixed(2),
    ];
  });
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(filename, csv);
}

export function exportPaymentsCSV(orders: Order[]): void {
  const headers = ['Čas', 'Številka naročila', 'Način', 'Znesek', 'Napitnina', 'Prejeto', 'Vračilo', 'Operater', 'ID izmene'];
  const rows: string[][] = [];
  orders.forEach((o) => {
    o.payments.forEach((p) => {
      rows.push([
        p.timestamp,
        o.orderNumber,
        p.method === 'cash' ? 'Gotovina' : 'Kartica (demo)',
        (p.amountCents / 100).toFixed(2),
        ((p.tipCents || 0) / 100).toFixed(2),
        p.tenderedCents ? (p.tenderedCents / 100).toFixed(2) : '',
        p.changeDueCents ? (p.changeDueCents / 100).toFixed(2) : '',
        p.operatorName,
        p.shiftId || '',
      ]);
    });
  });
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`pos_blagajna_placila_${new Date().toISOString().split('T')[0]}.csv`, csv);
}

export function exportShiftsCSV(shifts: Shift[]): void {
  const headers = ['ID izmene', 'Operater', 'Status', 'Odprta', 'Zaprta', 'Začetni polog', 'Gotovinska prodaja', 'Vračila gotovine', 'Pologi', 'Dvigi', 'Pričakovana gotovina', 'Prešteta gotovina', 'Razlika', 'Opomba'];
  const rows = shifts.map((s) => [
    s.id,
    s.operatorName,
    s.status === 'open' ? 'Odprta' : 'Zaprta',
    s.openedAt,
    s.closedAt || '',
    (s.openingFloatCents / 100).toFixed(2),
    (s.cashSalesCents / 100).toFixed(2),
    (s.cashRefundsCents / 100).toFixed(2),
    (s.paidInCents / 100).toFixed(2),
    (s.paidOutCents / 100).toFixed(2),
    (s.expectedCashCents / 100).toFixed(2),
    s.countedCashCents !== null ? (s.countedCashCents / 100).toFixed(2) : '',
    s.varianceCents !== null ? (s.varianceCents / 100).toFixed(2) : '',
    s.varianceNote || '',
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`pos_blagajna_izmene_${new Date().toISOString().split('T')[0]}.csv`, csv);
}

export function exportAttendanceCSV(attendance: AttendanceRecord[]): void {
  const headers = [
    'ID zapisa',
    'Zaposleni',
    'Datum',
    'Prihod na delo',
    'Odhod z dela',
    'Odmor / Malica (min)',
    'Službeni izhod (min)',
    'Redne ure (do 8h)',
    'Nadure',
    'Nočne ure (22:00-06:00)',
    'Nedeljske ure',
    'Skupaj opravljene ure',
    'Status prisotnosti',
    'Popravil vodja',
    'Razlog popravka / Opomba',
  ];
  const rows = attendance.map((a) => {
    const totals = computeAttendanceTotals(a.clockIn, a.clockOut, a.breakMinutes);
    const dateStr = a.clockIn.split('T')[0];
    const statusLabel =
      a.state === 'present'
        ? 'Prisoten'
        : a.state === 'on_break'
        ? 'Na malici'
        : a.state === 'on_business_trip'
        ? 'Službeni izhod'
        : 'Zaključeno';
    return [
      a.id,
      a.operatorName,
      dateStr,
      a.clockIn,
      a.clockOut || '',
      a.breakMinutes,
      a.businessTripMinutes || 0,
      totals.regularHours.toFixed(2),
      totals.overtimeHours.toFixed(2),
      totals.nightHours.toFixed(2),
      totals.sundayHours.toFixed(2),
      totals.totalHours.toFixed(2),
      statusLabel,
      a.correctedBy || '',
      a.correctionReason || a.note || '',
    ];
  });
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`evidenca_delovnega_casa_zepdsv_${new Date().toISOString().split('T')[0]}.csv`, csv);
}

export function exportMenuCSV(menuItems: MenuItem[], categories: Category[]): void {
  const headers = ['Šifra', 'Naziv', 'Kategorija', 'Postaja', 'Cena', 'Stopnja DDV', 'Na voljo', 'Sledi zalogi', 'Na zalogi', 'Ciljna zaloga', 'Opis'];
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const rows = menuItems.map((m) => [
    m.code,
    m.name,
    catMap.get(m.category) || m.category,
    m.station,
    (m.priceCents / 100).toFixed(2),
    m.taxCategory === 'reduced' ? '9,5 %' : m.taxCategory === 'exempt' ? '0 %' : '22 %',
    m.available ? 'Da' : 'Ne',
    m.trackStock ? 'Da' : 'Ne',
    String(m.stockOnHand),
    String(m.parLevel),
    m.description,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`pos_blagajna_jedilnik_${new Date().toISOString().split('T')[0]}.csv`, csv);
}

export function exportCustomersCSV(customers: Customer[]): void {
  const headers = ['Ime', 'Telefon', 'E-pošta', 'Naročila', 'Zadnji obisk', 'Skupna poraba', 'Opombe'];
  const rows = customers.map((c) => [
    c.name,
    c.phone,
    c.email,
    String(c.orderCount),
    c.lastVisit || '',
    (c.netPaidCents / 100).toFixed(2),
    c.serviceNotes,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`pos_blagajna_stranke_${new Date().toISOString().split('T')[0]}.csv`, csv);
}

export function exportDeliveryNotesCSV(notes: DeliveryNote[]): void {
  const headers = [
    'Številka dobavnice',
    'Datum dokumenta',
    'Čas prevzema',
    'Dobavitelj',
    'Sklop',
    'Šifra artikla',
    'Artikel',
    'Prejeta količina',
    'Enota',
    'Nabavna cena (€)',
    'Vrednost postavke (€)',
    'Zaloga po prevzemu',
    'Skupaj dobavnica (€)',
    'Prevzel',
    'Opomba',
  ];
  const rows: string[][] = [];
  for (const note of notes) {
    const scopeLbl =
      note.scope === 'drinks' ? 'Pijača (Šank)' : note.scope === 'food' ? 'Hrana (Kuhinja)' : 'Vse';
    for (const line of note.lines) {
      rows.push([
        note.docNumber,
        note.docDate,
        note.receivedAt,
        note.supplier,
        scopeLbl,
        line.itemCode,
        line.itemName,
        String(line.qty).replace('.', ','),
        line.unit,
        line.unitCostCents !== null ? (line.unitCostCents / 100).toFixed(2).replace('.', ',') : '',
        line.lineTotalCents !== null ? (line.lineTotalCents / 100).toFixed(2).replace('.', ',') : '',
        String(line.stockAfter).replace('.', ','),
        (note.totalCostCents / 100).toFixed(2).replace('.', ','),
        note.operatorName,
        note.note,
      ]);
    }
  }
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(
    `pos_blagajna_dobavnice_${new Date().toISOString().split('T')[0]}.csv`,
    `\uFEFF${csv}`
  );
}

export function exportStockLogCSV(stockLog: StockLogEntry[]): void {
  const headers = ['Čas', 'Artikel', 'Sprememba', 'Stanje po', 'Razlog', 'Opomba / Dokument', 'Operater'];
  const rows = stockLog.map((e) => [
    e.timestamp,
    e.itemName,
    String(e.change).replace('.', ','),
    String(e.balanceAfter).replace('.', ','),
    e.reason,
    e.note,
    e.operatorName,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`pos_blagajna_gibanje_zaloge_${new Date().toISOString().split('T')[0]}.csv`, `\uFEFF${csv}`);
}

export function exportStockSnapshotCSV(
  menuItems: MenuItem[],
  categories: Category[],
  lastCostByItemId: Map<string, number>
): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const headers = [
    'Šifra',
    'Artikel',
    'Kategorija',
    'Postaja',
    'Sledi zalogi',
    'Na zalogi',
    'Enota',
    'Ciljna zaloga',
    'Manjka do cilja',
    'Zadnja nabavna cena (€)',
    'Ocenjena vrednost zaloge (€)',
  ];
  const rows = menuItems
    .filter((m) => !m.archived)
    .map((m) => {
      const unitCostCents = lastCostByItemId.get(m.id);
      const valCents =
        unitCostCents !== undefined && m.trackStock ? Math.round(unitCostCents * m.stockOnHand) : null;
      const deficit = m.trackStock && m.stockOnHand < m.parLevel ? m.parLevel - m.stockOnHand : 0;
      return [
        m.code,
        m.name,
        catMap.get(m.category) || m.category,
        m.station,
        m.trackStock ? 'Da' : 'Ne',
        m.trackStock ? String(m.stockOnHand).replace('.', ',') : '',
        m.stockUnit || 'kos',
        m.trackStock ? String(m.parLevel).replace('.', ',') : '',
        deficit > 0 ? String(Math.round(deficit * 100) / 100).replace('.', ',') : '0',
        unitCostCents !== undefined ? (unitCostCents / 100).toFixed(2).replace('.', ',') : '',
        valCents !== null ? (valCents / 100).toFixed(2).replace('.', ',') : '',
      ];
    });
  const csv = [headers, ...rows]
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  downloadCSV(`pos_blagajna_stanje_zaloge_${new Date().toISOString().split('T')[0]}.csv`, `\uFEFF${csv}`);
}

export function computeStorageBytesUsed(): number {
  let chars = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('counter_pos_')) {
      const v = localStorage.getItem(k) || '';
      chars += k.length + v.length;
    }
  }
  return chars * 2;
}

export function useStorage() {
  const initialSeed = useMemo(() => ensureSeeded(), []);

  const [settings, setSettingsState] = useState<RestaurantSettings>(() =>
    initialSeed ? initialSeed.settings : readJson(STORAGE_KEYS.SETTINGS, buildSeed(new Date()).settings)
  );
  const [operators, setOperatorsState] = useState<Operator[]>(() =>
    initialSeed ? initialSeed.operators : readJson(STORAGE_KEYS.OPERATORS, [])
  );
  const [activeOperatorId, setActiveOperatorIdState] = useState<string>(() =>
    localStorage.getItem(STORAGE_KEYS.ACTIVE_OPERATOR_ID) || 'op-1'
  );
  const [categories, setCategoriesState] = useState<Category[]>(() =>
    initialSeed ? initialSeed.categories : readJson(STORAGE_KEYS.CATEGORIES, [])
  );
  const [modifierGroups, setModifierGroupsState] = useState<ModifierGroup[]>(() =>
    initialSeed ? initialSeed.modifierGroups : readJson(STORAGE_KEYS.MODIFIER_GROUPS, [])
  );
  const [menuItems, setMenuItemsState] = useState<MenuItem[]>(() =>
    initialSeed
      ? initialSeed.menuItems
      : normalizeMenuItems(readJson(STORAGE_KEYS.MENU_ITEMS, []))
  );
  const [tables, setTablesState] = useState<RestaurantTable[]>(() =>
    initialSeed ? initialSeed.tables : readJson(STORAGE_KEYS.TABLES, [])
  );
  const [customers, setCustomersState] = useState<Customer[]>(() =>
    initialSeed ? initialSeed.customers : readJson(STORAGE_KEYS.CUSTOMERS, [])
  );
  const [shifts, setShiftsState] = useState<Shift[]>(() =>
    initialSeed ? initialSeed.shifts : readJson(STORAGE_KEYS.SHIFTS, [])
  );
  const [orders, setOrdersState] = useState<Order[]>(() =>
    initialSeed ? initialSeed.orders : readJson(STORAGE_KEYS.ORDERS, [])
  );
  const [orderHistory, setOrderHistoryState] = useState<Order[]>(() =>
    initialSeed ? initialSeed.orderHistory : readJson(STORAGE_KEYS.ORDER_HISTORY, [])
  );
  const [reservations, setReservationsState] = useState<Reservation[]>(() =>
    initialSeed ? initialSeed.reservations : readJson(STORAGE_KEYS.RESERVATIONS, [])
  );
  const [waitlist, setWaitlistState] = useState<WaitlistEntry[]>(() =>
    initialSeed ? initialSeed.waitlist : readJson(STORAGE_KEYS.WAITLIST, [])
  );
  const [discountRules, setDiscountRulesState] = useState<DiscountRule[]>(() =>
    initialSeed ? initialSeed.discountRules : readJson(STORAGE_KEYS.DISCOUNT_RULES, [])
  );
  const [stockLog, setStockLogState] = useState<StockLogEntry[]>(() =>
    initialSeed ? initialSeed.stockLog : readJson(STORAGE_KEYS.STOCK_LOG, [])
  );
  const [deliveryNotes, setDeliveryNotesState] = useState<DeliveryNote[]>(() =>
    initialSeed ? initialSeed.deliveryNotes : readJson(STORAGE_KEYS.DELIVERY_NOTES, [])
  );
  const [attendance, setAttendanceState] = useState<AttendanceRecord[]>(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    const yestStr = yesterday.toISOString().split('T')[0];

    return readJson(STORAGE_KEYS.ATTENDANCE, [
      {
        id: 'att-demo-1',
        operatorId: 'op-1',
        operatorName: 'Maja Novak',
        clockIn: `${todayStr}T08:00:00.000Z`,
        clockOut: null,
        breakMinutes: 30,
        state: 'present',
        regularHours: 5.5,
        overtimeHours: 0,
        nightHours: 0,
        sundayHours: 0,
        holidayHours: 0,
        note: 'Dopoldanska izmena',
      },
      {
        id: 'att-demo-2',
        operatorId: 'op-2',
        operatorName: 'Luka Horvat',
        clockIn: `${todayStr}T10:30:00.000Z`,
        clockOut: null,
        breakStart: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
        breakMinutes: 15,
        state: 'on_break',
        regularHours: 3.0,
        overtimeHours: 0,
        nightHours: 0,
        sundayHours: 0,
        holidayHours: 0,
        note: 'Trenutno na malici',
      },
      {
        id: 'att-demo-3',
        operatorId: 'op-3',
        operatorName: 'Ana Kovač',
        clockIn: `${yestStr}T15:00:00.000Z`,
        clockOut: `${yestStr}T23:30:00.000Z`,
        breakMinutes: 30,
        state: 'completed',
        regularHours: 8.0,
        overtimeHours: 0.0,
        nightHours: 1.5, // 22:00 to 23:30
        sundayHours: 0,
        holidayHours: 0,
        note: 'Popoldanska izmena z nočnim delom',
      },
    ]);
  });

  const clockIn = useCallback((operatorId: string, operatorName: string) => {
    const now = new Date().toISOString();
    const record: AttendanceRecord = {
      id: `att-${Date.now()}`,
      operatorId,
      operatorName,
      clockIn: now,
      clockOut: null,
      breakMinutes: 0,
      state: 'present',
      regularHours: 0,
      overtimeHours: 0,
      nightHours: 0,
      sundayHours: 0,
      holidayHours: 0,
    };
    setAttendanceState((prev) => {
      // If already active, don't duplicate
      const alreadyActive = prev.some((a) => a.operatorId === operatorId && a.state !== 'completed');
      if (alreadyActive) return prev;
      const next = [record, ...prev];
      writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
      return next;
    });
  }, []);

  const startBreak = useCallback((operatorId: string) => {
    const now = new Date().toISOString();
    setAttendanceState((prev) => {
      const next = prev.map((a) => {
        if (a.operatorId !== operatorId || a.state !== 'present') return a;
        return { ...a, state: 'on_break' as const, breakStart: now };
      });
      writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
      return next;
    });
  }, []);

  const endBreak = useCallback((operatorId: string) => {
    const now = new Date().toISOString();
    setAttendanceState((prev) => {
      const next = prev.map((a) => {
        if (a.operatorId !== operatorId || a.state !== 'on_break') return a;
        const startMs = a.breakStart ? new Date(a.breakStart).getTime() : Date.now() - 30 * 60 * 1000;
        const elapsedMin = Math.max(1, Math.round((new Date(now).getTime() - startMs) / 60000));
        return {
          ...a,
          state: 'present' as const,
          breakEnd: now,
          breakMinutes: (a.breakMinutes || 0) + elapsedMin,
        };
      });
      writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
      return next;
    });
  }, []);

  const startBusinessTrip = useCallback((operatorId: string) => {
    const now = new Date().toISOString();
    setAttendanceState((prev) => {
      const next = prev.map((a) => {
        if (a.operatorId !== operatorId || a.state !== 'present') return a;
        return { ...a, state: 'on_business_trip' as const, businessTripStart: now };
      });
      writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
      return next;
    });
  }, []);

  const endBusinessTrip = useCallback((operatorId: string) => {
    const now = new Date().toISOString();
    setAttendanceState((prev) => {
      const next = prev.map((a) => {
        if (a.operatorId !== operatorId || a.state !== 'on_business_trip') return a;
        const startMs = a.businessTripStart ? new Date(a.businessTripStart).getTime() : Date.now() - 15 * 60 * 1000;
        const elapsedMin = Math.max(1, Math.round((new Date(now).getTime() - startMs) / 60000));
        return {
          ...a,
          state: 'present' as const,
          businessTripEnd: now,
          businessTripMinutes: (a.businessTripMinutes || 0) + elapsedMin,
        };
      });
      writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
      return next;
    });
  }, []);

  const clockOut = useCallback((operatorId: string, customBreakMinutes?: number) => {
    const now = new Date().toISOString();
    setAttendanceState((prev) => {
      const next = prev.map((a) => {
        if (a.operatorId !== operatorId || a.state === 'completed') return a;
        const breakMin = customBreakMinutes !== undefined ? customBreakMinutes : a.breakMinutes;
        const totals = computeAttendanceTotals(a.clockIn, now, breakMin);
        return {
          ...a,
          clockOut: now,
          state: 'completed' as const,
          breakMinutes: breakMin,
          regularHours: totals.regularHours,
          overtimeHours: totals.overtimeHours,
          nightHours: totals.nightHours,
          sundayHours: totals.sundayHours,
        };
      });
      writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateAttendanceRecord = useCallback(
    (recordId: string, updates: Partial<AttendanceRecord>, managerName: string, reason: string) => {
      setAttendanceState((prev) => {
        const next = prev.map((a) => {
          if (a.id !== recordId) return a;
          const clockIn = updates.clockIn || a.clockIn;
          const clockOut = updates.clockOut !== undefined ? updates.clockOut : a.clockOut;
          const breakMinutes =
            updates.breakMinutes !== undefined ? updates.breakMinutes : a.breakMinutes;
          const totals = computeAttendanceTotals(clockIn, clockOut, breakMinutes);
          return {
            ...a,
            ...updates,
            clockIn,
            clockOut,
            breakMinutes,
            regularHours: totals.regularHours,
            overtimeHours: totals.overtimeHours,
            nightHours: totals.nightHours,
            sundayHours: totals.sundayHours,
            correctedBy: managerName,
            correctionReason: reason,
            updatedAt: new Date().toISOString(),
          };
        });
        writeKey(STORAGE_KEYS.ATTENDANCE, JSON.stringify(next));
        return next;
      });
    },
    []
  );
  const [currentRegisterOrderId, setCurrentRegisterOrderIdState] = useState<string>(() =>
    localStorage.getItem(STORAGE_KEYS.CURRENT_REGISTER_ORDER_ID) || ''
  );
  const [storageBytesUsed, setStorageBytesUsed] = useState<number>(() => computeStorageBytesUsed());
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const cloudUidRef = useRef<string | null>(null);
  const latestDataRef = useRef<WorkspaceSeedData | null>(null);

  latestDataRef.current = {
    settings,
    operators,
    categories,
    modifierGroups,
    menuItems,
    tables,
    customers,
    shifts,
    orders,
    orderHistory,
    reservations,
    waitlist,
    discountRules,
    stockLog,
    deliveryNotes,
  };

  const refreshStorageBytes = useCallback(() => {
    setStorageBytesUsed(computeStorageBytesUsed());
  }, []);

  const syncCloudError = useCallback((err: unknown) => {
    console.error('Cloud sync error:', err);
    setCloudStatus('error');
  }, []);

  // Spremljanje Googlove prijave in sprotne sinhronizacije v oblaku
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }
      setAuthUser(user);
      setAuthReady(true);

      if (!user || !user.emailVerified) {
        cloudUidRef.current = null;
        setCloudStatus('local');
        return;
      }

      cloudUidRef.current = user.uid;
      setCloudStatus('syncing');

      try {
        const snapshot = latestDataRef.current ?? buildSeed(new Date());
        await ensureWorkspaceExists(user.uid, snapshot);
        if (cancelled) return;

        unsubWorkspace = subscribeWorkspace(
          user.uid,
          {
            onSettings: (s) => {
              setSettingsState(s);
              writeKey(STORAGE_KEYS.SETTINGS, JSON.stringify(s));
            },
            onOperators: (ops) => {
              setOperatorsState(ops);
              writeKey(STORAGE_KEYS.OPERATORS, JSON.stringify(ops));
            },
            onCategories: (cats) => {
              setCategoriesState(cats);
              writeKey(STORAGE_KEYS.CATEGORIES, JSON.stringify(cats));
            },
            onModifierGroups: (grps) => {
              setModifierGroupsState(grps);
              writeKey(STORAGE_KEYS.MODIFIER_GROUPS, JSON.stringify(grps));
            },
            onDiscountRules: (rules) => {
              setDiscountRulesState(rules);
              writeKey(STORAGE_KEYS.DISCOUNT_RULES, JSON.stringify(rules));
            },
            onMenuItems: (items) => {
              const norm = normalizeMenuItems(items);
              setMenuItemsState(norm);
              writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify(norm));
            },
            onTables: (tabs) => {
              setTablesState(tabs);
              writeKey(STORAGE_KEYS.TABLES, JSON.stringify(tabs));
            },
            onOrders: (ords) => {
              setOrdersState(ords);
              writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(ords));
            },
            onOrderHistory: (hist) => {
              setOrderHistoryState(hist);
              writeKey(STORAGE_KEYS.ORDER_HISTORY, JSON.stringify(hist));
            },
            onShifts: (sh) => {
              setShiftsState(sh);
              writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(sh));
            },
            onCustomers: (custs) => {
              setCustomersState(custs);
              writeKey(STORAGE_KEYS.CUSTOMERS, JSON.stringify(custs));
            },
            onReservations: (res) => {
              setReservationsState(res);
              writeKey(STORAGE_KEYS.RESERVATIONS, JSON.stringify(res));
            },
            onWaitlist: (wl) => {
              setWaitlistState(wl);
              writeKey(STORAGE_KEYS.WAITLIST, JSON.stringify(wl));
            },
            onStockLog: (log) => {
              setStockLogState(log);
              writeKey(STORAGE_KEYS.STOCK_LOG, JSON.stringify(log));
            },
            onDeliveryNotes: (notes) => {
              setDeliveryNotesState(notes);
              writeKey(STORAGE_KEYS.DELIVERY_NOTES, JSON.stringify(notes));
            },
          },
          () => setCloudStatus('error')
        );
        setCloudStatus('synced');
      } catch (err) {
        if (!cancelled) syncCloudError(err);
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubWorkspace) unsubWorkspace();
    };
  }, [syncCloudError]);

  const signInCloudFn = useCallback(async () => {
    setCloudStatus('syncing');
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setCloudStatus(cloudUidRef.current ? 'error' : 'local');
      throw err;
    }
  }, []);

  const signOutCloudFn = useCallback(async () => {
    await signOutUser();
    cloudUidRef.current = null;
    setCloudStatus('local');
  }, []);

  // Cross-tab live updates
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || !e.key.startsWith('counter_pos_') || !e.key.endsWith('_si_v1')) return;
      switch (e.key) {
        case STORAGE_KEYS.SETTINGS:
          setSettingsState((prev) => readJson(STORAGE_KEYS.SETTINGS, prev));
          break;
        case STORAGE_KEYS.OPERATORS:
          setOperatorsState((prev) => readJson(STORAGE_KEYS.OPERATORS, prev));
          break;
        case STORAGE_KEYS.ACTIVE_OPERATOR_ID:
          setActiveOperatorIdState(localStorage.getItem(STORAGE_KEYS.ACTIVE_OPERATOR_ID) || 'op-1');
          break;
        case STORAGE_KEYS.CATEGORIES:
          setCategoriesState((prev) => readJson(STORAGE_KEYS.CATEGORIES, prev));
          break;
        case STORAGE_KEYS.MODIFIER_GROUPS:
          setModifierGroupsState((prev) => readJson(STORAGE_KEYS.MODIFIER_GROUPS, prev));
          break;
        case STORAGE_KEYS.MENU_ITEMS:
          setMenuItemsState((prev) =>
            normalizeMenuItems(readJson(STORAGE_KEYS.MENU_ITEMS, prev))
          );
          break;
        case STORAGE_KEYS.TABLES:
          setTablesState((prev) => readJson(STORAGE_KEYS.TABLES, prev));
          break;
        case STORAGE_KEYS.CUSTOMERS:
          setCustomersState((prev) => readJson(STORAGE_KEYS.CUSTOMERS, prev));
          break;
        case STORAGE_KEYS.SHIFTS:
          setShiftsState((prev) => readJson(STORAGE_KEYS.SHIFTS, prev));
          break;
        case STORAGE_KEYS.ORDERS:
          setOrdersState((prev) => readJson(STORAGE_KEYS.ORDERS, prev));
          break;
        case STORAGE_KEYS.ORDER_HISTORY:
          setOrderHistoryState((prev) => readJson(STORAGE_KEYS.ORDER_HISTORY, prev));
          break;
        case STORAGE_KEYS.RESERVATIONS:
          setReservationsState((prev) => readJson(STORAGE_KEYS.RESERVATIONS, prev));
          break;
        case STORAGE_KEYS.WAITLIST:
          setWaitlistState((prev) => readJson(STORAGE_KEYS.WAITLIST, prev));
          break;
        case STORAGE_KEYS.DISCOUNT_RULES:
          setDiscountRulesState((prev) => readJson(STORAGE_KEYS.DISCOUNT_RULES, prev));
          break;
        case STORAGE_KEYS.STOCK_LOG:
          setStockLogState((prev) => readJson(STORAGE_KEYS.STOCK_LOG, prev));
          break;
        case STORAGE_KEYS.DELIVERY_NOTES:
          setDeliveryNotesState((prev) => readJson(STORAGE_KEYS.DELIVERY_NOTES, prev));
          break;
        case STORAGE_KEYS.CURRENT_REGISTER_ORDER_ID:
          setCurrentRegisterOrderIdState(localStorage.getItem(STORAGE_KEYS.CURRENT_REGISTER_ORDER_ID) || '');
          break;
      }
      refreshStorageBytes();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshStorageBytes]);

  const activeOperator =
    operators.find((o) => o.id === activeOperatorId) || operators[0];
  const currentShift = shifts.find((s) => s.status === 'open');

  const saveSettingsFn = useCallback((newSettings: RestaurantSettings) => {
    setSettingsState(newSettings);
    writeKey(STORAGE_KEYS.SETTINGS, JSON.stringify(newSettings));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'settings', newSettings).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveOperatorsFn = useCallback((newOperators: Operator[]) => {
    setOperatorsState(newOperators);
    writeKey(STORAGE_KEYS.OPERATORS, JSON.stringify(newOperators));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'operators', newOperators).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const setActiveOperatorIdFn = useCallback((id: string) => {
    setActiveOperatorIdState(id);
    writeKey(STORAGE_KEYS.ACTIVE_OPERATOR_ID, id);
  }, []);

  const setCurrentRegisterOrderIdFn = useCallback((id: string) => {
    setCurrentRegisterOrderIdState(id);
    writeKey(STORAGE_KEYS.CURRENT_REGISTER_ORDER_ID, id);
  }, []);

  const saveMenuItemFn = useCallback((item: MenuItem) => {
    setMenuItemsState((prev) => {
      const exists = prev.some((m) => m.id === item.id);
      const next = exists ? prev.map((m) => (m.id === item.id ? item : m)) : [...prev, item];
      writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify(next));
      return next;
    });
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void upsertWorkspaceDoc(cloudUidRef.current, 'menuItems', item).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveCategoryFn = useCallback((cat: Category) => {
    const exists = categories.some((c) => c.id === cat.id);
    const next = exists ? categories.map((c) => (c.id === cat.id ? cat : c)) : [...categories, cat];
    setCategoriesState(next);
    writeKey(STORAGE_KEYS.CATEGORIES, JSON.stringify(next));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'categories', next).catch(syncCloudError);
    }
  }, [categories, refreshStorageBytes, syncCloudError]);

  const saveCategoriesBatchFn = useCallback((newCategories: Category[]) => {
    setCategoriesState(newCategories);
    writeKey(STORAGE_KEYS.CATEGORIES, JSON.stringify(newCategories));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'categories', newCategories).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveModifierGroupFn = useCallback((group: ModifierGroup) => {
    const exists = modifierGroups.some((g) => g.id === group.id);
    const next = exists ? modifierGroups.map((g) => (g.id === group.id ? group : g)) : [...modifierGroups, group];
    setModifierGroupsState(next);
    writeKey(STORAGE_KEYS.MODIFIER_GROUPS, JSON.stringify(next));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'modifierGroups', next).catch(syncCloudError);
    }
  }, [modifierGroups, refreshStorageBytes, syncCloudError]);

  const saveTableFn = useCallback((table: RestaurantTable) => {
    setTablesState((prev) => {
      const exists = prev.some((t) => t.id === table.id);
      const next = exists ? prev.map((t) => (t.id === table.id ? table : t)) : [...prev, table];
      writeKey(STORAGE_KEYS.TABLES, JSON.stringify(next));
      return next;
    });
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void upsertWorkspaceDoc(cloudUidRef.current, 'tables', table).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveTablesBatchFn = useCallback((newTables: RestaurantTable[]) => {
    setTablesState((prev) => {
      const map = new Map(newTables.map((t) => [t.id, t]));
      const merged = prev.map((t) => map.get(t.id) || t);
      for (const nt of newTables) {
        if (!prev.some((t) => t.id === nt.id)) merged.push(nt);
      }
      writeKey(STORAGE_KEYS.TABLES, JSON.stringify(merged));
      return merged;
    });
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void upsertWorkspaceBatch(cloudUidRef.current, 'tables', newTables).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveOrderFn = useCallback(
    (order: Order) => {
      const menuMap = new Map<string, MenuItem>(menuItems.map((m) => [m.id, m]));
      const ruleMap = new Map<string, DiscountRule>(discountRules.map((r) => [r.id, r]));
      let prepared = order;

      const isNonFiscal = Boolean(prepared.settlementKind && prepared.settlementKind !== 'sale');

      // Zaporedno številko računa dodelimo šele ob pošiljanju, plačilu ali zaključku,
      // da prazni osnutki ne porabljajo številk računov.
      // Negotovinski dokumenti dobijo svojo oznako (INT-/REP-/DOB-) brez porabe davčne številke.
      const needsSeqNumber =
        prepared.orderNumber.startsWith('OSNUTEK-') &&
        (prepared.serviceStatus !== 'draft' ||
          prepared.payments.length > 0 ||
          prepared.lines.some((l) => l.sent));

      if (needsSeqNumber && isNonFiscal) {
        const prefixMap = {
          internal_consumption: 'INT-',
          representation: 'REP-',
          delivery_note: 'DOB-',
        } as const;
        const prefix =
          prefixMap[prepared.settlementKind as keyof typeof prefixMap] || 'DOK-';
        const existingCount = orders.filter((o) =>
          o.orderNumber.startsWith(prefix)
        ).length;
        prepared = {
          ...prepared,
          orderNumber: `${prefix}${101 + existingCount}`,
        };
      } else if (needsSeqNumber) {
        const assignedNumber = `${settings.receiptPrefix}${settings.nextReceiptNumber}`;
        prepared = { ...prepared, orderNumber: assignedNumber };
        saveSettingsFn({
          ...settings,
          nextReceiptNumber: settings.nextReceiptNumber + 1,
        });
      }

      // Ob prvem plačilu vezujemo naročilo na odprto izmeno, če še ni vezano
      if (!prepared.shiftId && currentShift && currentShift.status === 'open' && prepared.payments.length > 0) {
        prepared = { ...prepared, shiftId: currentShift.id };
      }

      let recalculated = recalculateOrderTotals(prepared, settings, menuMap, ruleMap);

      if (isNonFiscal && recalculated.serviceStatus === 'closed') {
        recalculated = {
          ...recalculated,
          fiscalStatus: 'not_required',
          fiscalError: null,
          immutableLocked: true,
        };
      }

      // Trajno zapišemo fiskalne podatke (SI ZOI/EOR ali HR ZKI/JIR + QR zapis), ko je davčni račun plačan ali zaprt
      const needsFiscalRecord =
        !isNonFiscal &&
        (recalculated.paymentStatus === 'paid' ||
          recalculated.paymentStatus === 'partially_refunded' ||
          recalculated.paymentStatus === 'refunded' ||
          recalculated.serviceStatus === 'closed') &&
        !recalculated.orderNumber.startsWith('OSNUTEK-');

      if (needsFiscalRecord && !recalculated.zoi) {
        const country = recalculated.fiscalCountry || getFiscalCountry(settings);
        const fullNum = formatFiscalReceiptNumber(recalculated.orderNumber, {
          ...settings,
          fiscalCountry: country,
        });
        const issuedAtIso = recalculated.closedAt || recalculated.openedAt;
        const codes = buildDemoFiscalCodes(fullNum, issuedAtIso);
        const opRecord = operators.find((op) => op.id === recalculated.operatorId) || activeOperator;
        const isOffline = Boolean(settings.fiscalOfflineMode);
        const eorValue = isOffline ? '' : codes.eor;
        const qrPayload = buildFiscalQrPayload({
          country,
          zoi: codes.zoi,
          eor: eorValue,
          taxId: settings.receiptTaxId || '',
          issuedAtIso,
          totalDueCents: recalculated.totalDueCents,
        });

        recalculated = {
          ...recalculated,
          fiscalCountry: country,
          fiscalReceiptNumber: fullNum,
          operatorTaxId: recalculated.operatorTaxId || opRecord?.taxId || '',
          paymentCode: recalculated.paymentCode || resolveOrderPaymentCode(recalculated),
          documentType: recalculated.documentType || 'invoice',
          zoi: codes.zoi,
          eor: eorValue,
          fiscalQrPayload: qrPayload,
          fiscalStatus: isOffline ? 'pending_sync' : 'fiscalized',
          fiscalMode: isOffline ? 'offline_queued' : 'demo',
          fiscalSubmittedAt: isOffline ? null : new Date().toISOString(),
          fiscalRetryCount: recalculated.fiscalRetryCount ?? 0,
          fiscalError: null,
          immutableLocked: true,
        };
      } else if (needsFiscalRecord && recalculated.zoi && !recalculated.fiscalQrPayload) {
        const country = recalculated.fiscalCountry || getFiscalCountry(settings);
        const fullNum = recalculated.fiscalReceiptNumber || formatFiscalReceiptNumber(recalculated.orderNumber, {
          ...settings,
          fiscalCountry: country,
        });
        const issuedAtIso = recalculated.closedAt || recalculated.openedAt;
        const qrPayload = buildFiscalQrPayload({
          country,
          zoi: recalculated.zoi,
          eor: recalculated.eor || '',
          taxId: settings.receiptTaxId || '',
          issuedAtIso,
          totalDueCents: recalculated.totalDueCents,
        });
        recalculated = {
          ...recalculated,
          fiscalCountry: country,
          fiscalReceiptNumber: fullNum,
          fiscalQrPayload: qrPayload,
          fiscalStatus: recalculated.eor ? (recalculated.fiscalStatus || 'fiscalized') : 'pending_sync',
          fiscalMode: recalculated.fiscalMode || (recalculated.eor ? 'demo' : 'offline_queued'),
          paymentCode: recalculated.paymentCode || resolveOrderPaymentCode(recalculated),
          immutableLocked: true,
        };
      }

      const nextOrders = orders.some((o) => o.id === recalculated.id)
        ? orders.map((o) => (o.id === recalculated.id ? recalculated : o))
        : [recalculated, ...orders];
      setOrdersState(nextOrders);
      writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(nextOrders));

      // Posodobimo seštevke vseh odprtih izmen, na katere vpliva to naročilo
      const affectedShiftIds = new Set<string>();
      if (recalculated.shiftId) affectedShiftIds.add(recalculated.shiftId);
      for (const p of recalculated.payments) if (p.shiftId) affectedShiftIds.add(p.shiftId);
      for (const r of recalculated.refunds) if (r.shiftId) affectedShiftIds.add(r.shiftId);

      const changedShifts: Shift[] = [];
      if (affectedShiftIds.size > 0) {
        const nextShifts = shifts.map((s) => {
          if (!affectedShiftIds.has(s.id) || s.status !== 'open') return s;
          const agg = computeShiftAggregates(s, nextOrders);
          const updated: Shift = {
            ...s,
            cashSalesCents: agg.cashSalesCents,
            cardSalesCents: agg.cardSalesCents,
            totalSalesCents: agg.totalSalesCents,
            cashRefundsCents: agg.cashRefundsCents,
            totalRefundsCents: agg.totalRefundsCents,
            totalDiscountCents: agg.totalDiscountCents,
            totalTaxCents: agg.totalTaxCents,
            paidInCents: agg.paidInCents,
            paidOutCents: agg.paidOutCents,
            expectedCashCents: agg.expectedCashCents,
          };
          changedShifts.push(updated);
          return updated;
        });
        if (changedShifts.length > 0) {
          setShiftsState(nextShifts);
          writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(nextShifts));
        }
      }

      if (cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'orders', recalculated).catch(syncCloudError);
        if (changedShifts.length > 0) {
          void upsertWorkspaceBatch(cloudUidRef.current, 'shifts', changedShifts).catch(syncCloudError);
        }
      }

      refreshStorageBytes();
      return recalculated;
    },
    [menuItems, discountRules, settings, operators, activeOperator, currentShift, orders, shifts, saveSettingsFn, refreshStorageBytes, syncCloudError]
  );

  const issueStornoCreditNoteFn = useCallback(
    (originalOrder: Order, reason: string, approvedBy?: string | null): Order => {
      const creditNote = buildStornoCreditNoteOrder(
        originalOrder,
        settings,
        activeOperator,
        reason.trim() || 'Stornacija računa',
        approvedBy
      );

      const nextSettings: RestaurantSettings = {
        ...settings,
        nextReceiptNumber: settings.nextReceiptNumber + 1,
      };
      saveSettingsFn(nextSettings);

      const nextOrders = [creditNote, ...orders];
      setOrdersState(nextOrders);
      writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(nextOrders));

      const changedShifts: Shift[] = [];
      if (creditNote.shiftId) {
        const nextShifts = shifts.map((s) => {
          if (s.id !== creditNote.shiftId || s.status !== 'open') return s;
          const agg = computeShiftAggregates(s, nextOrders);
          const updated: Shift = {
            ...s,
            cashSalesCents: agg.cashSalesCents,
            cardSalesCents: agg.cardSalesCents,
            totalSalesCents: agg.totalSalesCents,
            cashRefundsCents: agg.cashRefundsCents,
            totalRefundsCents: agg.totalRefundsCents,
            totalDiscountCents: agg.totalDiscountCents,
            totalTaxCents: agg.totalTaxCents,
            paidInCents: agg.paidInCents,
            paidOutCents: agg.paidOutCents,
            expectedCashCents: agg.expectedCashCents,
          };
          changedShifts.push(updated);
          return updated;
        });
        if (changedShifts.length > 0) {
          setShiftsState(nextShifts);
          writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(nextShifts));
        }
      }

      if (cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'orders', creditNote).catch(syncCloudError);
        if (changedShifts.length > 0) {
          void upsertWorkspaceBatch(cloudUidRef.current, 'shifts', changedShifts).catch(syncCloudError);
        }
      }

      refreshStorageBytes();
      return creditNote;
    },
    [settings, activeOperator, orders, shifts, saveSettingsFn, refreshStorageBytes, syncCloudError]
  );

  const reopenInvoiceAsDraftFn = useCallback(
    (
      originalOrder: Order,
      reason: string,
      approvedBy?: string | null
    ): { creditNote: Order; draft: Order } => {
      const nowIso = new Date().toISOString();
      const cleanReason = reason.trim() || 'Popravek izdanega računa';
      const creditNote = buildStornoCreditNoteOrder(
        originalOrder,
        settings,
        activeOperator,
        cleanReason,
        approvedBy
      );

      const nextSettings: RestaurantSettings = {
        ...settings,
        nextReceiptNumber: settings.nextReceiptNumber + 1,
      };
      saveSettingsFn(nextSettings);

      const menuMap = new Map<string, MenuItem>(menuItems.map((m) => [m.id, m]));
      const ruleMap = new Map<string, DiscountRule>(discountRules.map((r) => [r.id, r]));

      const clonedLines = originalOrder.lines
        .filter((l) => !l.voided)
        .map((l, idx) => ({
          ...l,
          id: `line-fix-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          sent: false,
          sentAt: null,
          bumpedAt: null,
        }));

      const rawDraft: Order = {
        id: `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        orderNumber: `OSNUTEK-${String(Date.now()).slice(-4)}`,
        type: originalOrder.type,
        tableNumber: originalOrder.tableNumber,
        guestCount: originalOrder.guestCount,
        customerId: originalOrder.customerId,
        customerName: originalOrder.customerName,
        operatorId: activeOperator.id,
        operatorName: activeOperator.name,
        shiftId: currentShift?.id || null,
        serviceStatus: 'draft',
        paymentStatus: 'unpaid',
        openedAt: nowIso,
        sentAt: null,
        closedAt: null,
        lines: clonedLines,
        prepNote: originalOrder.prepNote || '',
        internalNote: `Popravek računa ${originalOrder.fiscalReceiptNumber || originalOrder.orderNumber}: ${cleanReason}`,
        orderDiscounts: originalOrder.orderDiscounts || [],
        subtotalCents: 0,
        lineDiscountCents: 0,
        compCents: 0,
        happyHourCents: 0,
        orderDiscountCents: 0,
        discountCents: 0,
        serviceChargeCents: 0,
        taxCents: 0,
        totalDueCents: 0,
        amountPaidCents: 0,
        refundedAmountCents: 0,
        payments: [],
        refunds: [],
        timeline: [
          {
            timestamp: nowIso,
            description: `Odprt popravek iz računa ${originalOrder.orderNumber} (${cleanReason})${
              approvedBy && approvedBy !== activeOperator.name
                ? ` · odobril vodja ${approvedBy}`
                : ''
            }`,
            operatorName: activeOperator.name,
          },
        ],
        reservationId: null,
        correctedFromOrderId: originalOrder.id,
        correctedFromOrderNumber:
          originalOrder.fiscalReceiptNumber || originalOrder.orderNumber,
      };

      const draft = recalculateOrderTotals(rawDraft, nextSettings, menuMap, ruleMap);
      const nextOrders = [draft, creditNote, ...orders];
      setOrdersState(nextOrders);
      writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(nextOrders));

      const changedShifts: Shift[] = [];
      if (creditNote.shiftId) {
        const nextShifts = shifts.map((s) => {
          if (s.id !== creditNote.shiftId || s.status !== 'open') return s;
          const agg = computeShiftAggregates(s, nextOrders);
          const updated: Shift = {
            ...s,
            cashSalesCents: agg.cashSalesCents,
            cardSalesCents: agg.cardSalesCents,
            totalSalesCents: agg.totalSalesCents,
            cashRefundsCents: agg.cashRefundsCents,
            totalRefundsCents: agg.totalRefundsCents,
            totalDiscountCents: agg.totalDiscountCents,
            totalTaxCents: agg.totalTaxCents,
            paidInCents: agg.paidInCents,
            paidOutCents: agg.paidOutCents,
            expectedCashCents: agg.expectedCashCents,
          };
          changedShifts.push(updated);
          return updated;
        });
        if (changedShifts.length > 0) {
          setShiftsState(nextShifts);
          writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(nextShifts));
        }
      }

      if (cloudUidRef.current) {
        void upsertWorkspaceBatch(cloudUidRef.current, 'orders', [creditNote, draft]).catch(
          syncCloudError
        );
        if (changedShifts.length > 0) {
          void upsertWorkspaceBatch(cloudUidRef.current, 'shifts', changedShifts).catch(
            syncCloudError
          );
        }
      }

      refreshStorageBytes();
      return { creditNote, draft };
    },
    [
      settings,
      activeOperator,
      menuItems,
      discountRules,
      currentShift,
      orders,
      shifts,
      saveSettingsFn,
      refreshStorageBytes,
      syncCloudError,
    ]
  );

  const syncFiscalQueueFn = useCallback(
    async (orderIds?: string[]): Promise<{ synced: number; failed: number }> => {
      const targets = orders.filter((o) => {
        if (orderIds && orderIds.length > 0 && !orderIds.includes(o.id)) return false;
        return o.fiscalStatus === 'pending_sync' || o.fiscalStatus === 'failed';
      });
      if (targets.length === 0) return { synced: 0, failed: 0 };

      let synced = 0;
      let failed = 0;
      const updatedMap = new Map<string, Order>();

      for (const ord of targets) {
        try {
          const res = await requestFiscalSign(ord, settings);
          const nowIso = new Date().toISOString();
          const updated: Order = {
            ...ord,
            fiscalCountry: res.country,
            fiscalReceiptNumber: res.fiscalReceiptNumber,
            zoi: res.zoi || ord.zoi,
            eor: res.eor,
            fiscalQrPayload: res.qrPayload,
            fiscalStatus: 'fiscalized',
            fiscalMode: res.mode,
            fiscalSubmittedAt: res.submittedAt || nowIso,
            fiscalError: null,
            immutableLocked: true,
            timeline: [
              ...ord.timeline,
              {
                timestamp: nowIso,
                description:
                  res.mode === 'live'
                    ? `Fiskalizirano v živo (${res.country}): ${res.eor}`
                    : `Uspešno poslano iz čakalne vrste (${res.country} demo): ${res.eor}`,
                operatorName: activeOperator.name,
              },
            ],
          };
          updatedMap.set(ord.id, updated);
          synced += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Napaka pri pošiljanju';
          updatedMap.set(ord.id, {
            ...ord,
            fiscalStatus: 'failed',
            fiscalError: message,
            fiscalRetryCount: (ord.fiscalRetryCount ?? 0) + 1,
          });
          failed += 1;
        }
      }

      if (updatedMap.size > 0) {
        const nextOrders = orders.map((o) => updatedMap.get(o.id) || o);
        setOrdersState(nextOrders);
        writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(nextOrders));
        if (cloudUidRef.current) {
          void upsertWorkspaceBatch(
            cloudUidRef.current,
            'orders',
            Array.from(updatedMap.values())
          ).catch(syncCloudError);
        }
        refreshStorageBytes();
      }
      return { synced, failed };
    },
    [orders, settings, activeOperator, refreshStorageBytes, syncCloudError]
  );

  const createDraftOrderFn = useCallback(
    (
      type: 'dine_in' | 'takeaway',
      tableNumber: number | null,
      guestCount: number,
      customer: Customer | null = null,
      reservationId: string | null = null
    ): Order => {
      const nowIso = new Date().toISOString();
      const draftTag = `OSNUTEK-${String(Date.now()).slice(-4)}`;
      return {
        id: `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        orderNumber: draftTag,
        type,
        tableNumber,
        guestCount,
        customerId: customer?.id || null,
        customerName: customer?.name || null,
        operatorId: activeOperator.id,
        operatorName: activeOperator.name,
        shiftId: currentShift?.id || null,
        serviceStatus: 'draft',
        paymentStatus: 'unpaid',
        openedAt: nowIso,
        sentAt: null,
        closedAt: null,
        lines: [],
        prepNote: '',
        internalNote: '',
        orderDiscounts: [],
        subtotalCents: 0,
        lineDiscountCents: 0,
        compCents: 0,
        happyHourCents: 0,
        orderDiscountCents: 0,
        discountCents: 0,
        serviceChargeCents: 0,
        taxCents: 0,
        totalDueCents: 0,
        amountPaidCents: 0,
        refundedAmountCents: 0,
        payments: [],
        refunds: [],
        timeline: [
          {
            timestamp: nowIso,
            description: 'Osnutek naročila ustvarjen',
            operatorName: activeOperator.name,
          },
        ],
        reservationId,
      };
    },
    [activeOperator, currentShift]
  );

  const openShiftFn = useCallback(
    (
      openingFloatCents: number,
      notes: string,
      handoff?: { fromShiftId?: string | null; fromOperatorName?: string | null }
    ) => {
      const now = new Date().toISOString();
      const newShift: Shift = {
        id: `shift-${Date.now()}`,
        operatorId: activeOperator.id,
        operatorName: activeOperator.name,
        openedByOperatorName: activeOperator.name,
        openedAt: now,
        closedAt: null,
        openingFloatCents,
        status: 'open',
        cashSalesCents: 0,
        cardSalesCents: 0,
        totalSalesCents: 0,
        totalTaxCents: 0,
        totalDiscountCents: 0,
        totalRefundsCents: 0,
        cashRefundsCents: 0,
        paidInCents: 0,
        paidOutCents: 0,
        expectedCashCents: openingFloatCents,
        countedCashCents: null,
        closingCountedCashCents: null,
        varianceCents: null,
        varianceNote: notes || null,
        closingNotes: null,
        movements: [],
        cashMovements: [],
        handoffFromShiftId: handoff?.fromShiftId || null,
        handoffFromOperatorName: handoff?.fromOperatorName || null,
      };
      setShiftsState((prev) => {
        const next = [newShift, ...prev];
        writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(next));
        return next;
      });
      if (cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'shifts', newShift).catch(syncCloudError);
      }
      refreshStorageBytes();
    },
    [activeOperator, refreshStorageBytes, syncCloudError]
  );

  const closeShiftFn = useCallback(
    (
      countedCashCents: number,
      closingNotes: string,
      expectedCashOverride?: number,
      handoff?: {
        toOperatorId?: string | null;
        toOperatorName?: string | null;
        handoffAmountCents?: number | null;
      }
    ) => {
      if (!currentShift) return;
      const now = new Date().toISOString();
      const agg = computeShiftAggregates(currentShift, orders);
      const expected =
        expectedCashOverride !== undefined ? expectedCashOverride : agg.expectedCashCents;
      const variance = countedCashCents - expected;
      const updatedShift: Shift = {
        ...currentShift,
        status: 'closed',
        closedAt: now,
        cashSalesCents: agg.cashSalesCents,
        cardSalesCents: agg.cardSalesCents,
        totalSalesCents: agg.totalSalesCents,
        cashRefundsCents: agg.cashRefundsCents,
        totalRefundsCents: agg.totalRefundsCents,
        totalDiscountCents: agg.totalDiscountCents,
        totalTaxCents: agg.totalTaxCents,
        paidInCents: agg.paidInCents,
        paidOutCents: agg.paidOutCents,
        expectedCashCents: expected,
        countedCashCents,
        closingCountedCashCents: countedCashCents,
        varianceCents: variance,
        varianceNote: closingNotes || currentShift.varianceNote,
        closingNotes: closingNotes || null,
        handoffToOperatorId: handoff?.toOperatorId || null,
        handoffToOperatorName: handoff?.toOperatorName || null,
        handoffAmountCents: handoff?.handoffAmountCents ?? null,
      };
      setShiftsState((prev) => {
        const next = prev.map((s) => (s.id === currentShift.id ? updatedShift : s));
        writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(next));
        return next;
      });
      if (cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'shifts', updatedShift).catch(syncCloudError);
      }
      refreshStorageBytes();
    },
    [currentShift, orders, refreshStorageBytes, syncCloudError]
  );

  const addCashMovementFn = useCallback(
    (type: 'paid_in' | 'paid_out', amountCents: number, reason: string) => {
      if (!currentShift) return;
      const now = new Date().toISOString();
      const movement = {
        id: `mov-${Date.now()}`,
        timestamp: now,
        type,
        amountCents,
        reason,
        operatorId: activeOperator.id,
        operatorName: activeOperator.name,
      };
      const baseMovements = currentShift.cashMovements || currentShift.movements || [];
      const nextMovements = [...baseMovements, movement];
      const tempShift: Shift = {
        ...currentShift,
        movements: nextMovements,
        cashMovements: nextMovements,
      };
      const agg = computeShiftAggregates(tempShift, orders);

      const updatedShift: Shift = {
        ...tempShift,
        cashSalesCents: agg.cashSalesCents,
        cardSalesCents: agg.cardSalesCents,
        totalSalesCents: agg.totalSalesCents,
        cashRefundsCents: agg.cashRefundsCents,
        totalRefundsCents: agg.totalRefundsCents,
        totalDiscountCents: agg.totalDiscountCents,
        totalTaxCents: agg.totalTaxCents,
        paidInCents: agg.paidInCents,
        paidOutCents: agg.paidOutCents,
        expectedCashCents: agg.expectedCashCents,
      };

      setShiftsState((prev) => {
        const next = prev.map((s) => (s.id === currentShift.id ? updatedShift : s));
        writeKey(STORAGE_KEYS.SHIFTS, JSON.stringify(next));
        return next;
      });
      if (cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'shifts', updatedShift).catch(syncCloudError);
      }
      refreshStorageBytes();
    },
    [currentShift, activeOperator, orders, refreshStorageBytes, syncCloudError]
  );

  const saveCustomerFn = useCallback((cust: Customer) => {
    setCustomersState((prev) => {
      const exists = prev.some((c) => c.id === cust.id);
      const next = exists ? prev.map((c) => (c.id === cust.id ? cust : c)) : [...prev, cust];
      writeKey(STORAGE_KEYS.CUSTOMERS, JSON.stringify(next));
      return next;
    });
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void upsertWorkspaceDoc(cloudUidRef.current, 'customers', cust).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveReservationFn = useCallback((r: Reservation) => {
    setReservationsState((prev) => {
      const exists = prev.some((x) => x.id === r.id);
      const next = exists ? prev.map((x) => (x.id === r.id ? r : x)) : [...prev, r];
      writeKey(STORAGE_KEYS.RESERVATIONS, JSON.stringify(next));
      return next;
    });
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void upsertWorkspaceDoc(cloudUidRef.current, 'reservations', r).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveWaitlistEntryFn = useCallback((w: WaitlistEntry) => {
    setWaitlistState((prev) => {
      const exists = prev.some((x) => x.id === w.id);
      const next = exists ? prev.map((x) => (x.id === w.id ? w : x)) : [...prev, w];
      writeKey(STORAGE_KEYS.WAITLIST, JSON.stringify(next));
      return next;
    });
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void upsertWorkspaceDoc(cloudUidRef.current, 'waitlist', w).catch(syncCloudError);
    }
  }, [refreshStorageBytes, syncCloudError]);

  const saveDiscountRuleFn = useCallback((rule: DiscountRule) => {
    const exists = discountRules.some((x) => x.id === rule.id);
    const next = exists ? discountRules.map((x) => (x.id === rule.id ? rule : x)) : [...discountRules, rule];
    setDiscountRulesState(next);
    writeKey(STORAGE_KEYS.DISCOUNT_RULES, JSON.stringify(next));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'discountRules', next).catch(syncCloudError);
    }
  }, [discountRules, refreshStorageBytes, syncCloudError]);

  const deleteDiscountRuleFn = useCallback((id: string) => {
    const next = discountRules.filter((x) => x.id !== id);
    setDiscountRulesState(next);
    writeKey(STORAGE_KEYS.DISCOUNT_RULES, JSON.stringify(next));
    refreshStorageBytes();
    if (cloudUidRef.current) {
      void saveConfigDoc(cloudUidRef.current, 'discountRules', next).catch(syncCloudError);
    }
  }, [discountRules, refreshStorageBytes, syncCloudError]);

  const applyStockChangesFn = useCallback(
    (changes: StockChange[]) => {
      if (changes.length === 0) return;
      const nowIso = new Date().toISOString();
      const opName = activeOperator?.name || 'Staff';
      const newLogs: StockLogEntry[] = [];

      const changedItems: MenuItem[] = [];
      const nextItems = menuItems.map((item) => {
        const itemChanges = changes.filter((c) => c.menuItemId === item.id);
        if (itemChanges.length === 0) return item;
        const shouldEnable = itemChanges.some((c) => c.enableTracking);
        if (!item.trackStock && !shouldEnable) return item;

        let updated = {
          ...item,
          ...(shouldEnable && !item.trackStock
            ? {
                trackStock: true,
                parLevel: item.parLevel > 0 ? item.parLevel : 24,
                lowStockAt: item.lowStockAt > 0 ? item.lowStockAt : 4,
              }
            : {}),
        };
        for (const c of itemChanges) {
          const prevQty = updated.stockOnHand;
          let nextQty = prevQty;
          let delta = 0;
          if (c.setTo !== undefined) {
            nextQty = Math.max(0, Math.round(c.setTo * 100) / 100);
            delta = Math.round((nextQty - prevQty) * 100) / 100;
          } else if (c.change !== undefined) {
            nextQty = Math.max(0, Math.round((prevQty + c.change) * 100) / 100);
            delta = Math.round((nextQty - prevQty) * 100) / 100;
          }
          updated.stockOnHand = nextQty;
          newLogs.push({
            id: `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: nowIso,
            menuItemId: updated.id,
            itemName: updated.name,
            change: delta,
            balanceAfter: nextQty,
            reason: c.reason,
            note: c.note,
            operatorName: opName,
          });

          if (nextQty === 0) {
            if (updated.available || !updated.autoEightySixed) {
              updated.available = false;
              updated.autoEightySixed = true;
              newLogs.push({
                id: `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                timestamp: nowIso,
                menuItemId: updated.id,
                itemName: updated.name,
                change: 0,
                balanceAfter: 0,
                reason: 'auto_86',
                note: 'Razprodano: samodejno skrito pri 0',
                operatorName: opName,
              });
            }
          } else if (nextQty > 0 && updated.autoEightySixed) {
            updated.available = true;
            updated.autoEightySixed = false;
            newLogs.push({
              id: `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              timestamp: nowIso,
              menuItemId: updated.id,
              itemName: updated.name,
              change: 0,
              balanceAfter: nextQty,
              reason: 'back_in_stock',
              note: 'Spet na zalogi',
              operatorName: opName,
            });
          }
        }
        changedItems.push(updated);
        return updated;
      });

      setMenuItemsState(nextItems);
      writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify(nextItems));

      if (newLogs.length > 0) {
        const reversedLogs = [...newLogs].reverse();
        setStockLogState((prevLog) => {
          const nextLog = [...reversedLogs, ...prevLog];
          writeKey(STORAGE_KEYS.STOCK_LOG, JSON.stringify(nextLog));
          return nextLog;
        });
        if (cloudUidRef.current) {
          void upsertWorkspaceBatch(cloudUidRef.current, 'stockLog', reversedLogs).catch(syncCloudError);
        }
      }
      if (changedItems.length > 0 && cloudUidRef.current) {
        void upsertWorkspaceBatch(cloudUidRef.current, 'menuItems', changedItems).catch(syncCloudError);
      }
      refreshStorageBytes();
    },
    [activeOperator, menuItems, refreshStorageBytes, syncCloudError]
  );

  const receiveDeliveryNoteFn = useCallback(
    (draft: DeliveryNoteDraftInput): DeliveryNote | null => {
      if (!draft.lines || draft.lines.length === 0) return null;
      const nowIso = new Date().toISOString();
      const opName = activeOperator?.name || 'Osebje';
      const docNumber = (draft.docNumber || 'DOB').trim().slice(0, 64);
      const supplier = (draft.supplier || 'Dobavitelj').trim().slice(0, 160);
      const docDate = (draft.docDate || nowIso.split('T')[0]).trim().slice(0, 32);
      const noteText = (draft.note || '').trim().slice(0, 500);

      const newLogs: StockLogEntry[] = [];
      const changedItems: MenuItem[] = [];
      const noteLines: DeliveryNoteLineItem[] = [];
      let totalCostCents = 0;

      const qtyByItem = new Map<string, { qty: number; unitCostCents: number | null }>();
      for (const l of draft.lines) {
        if (!Number.isFinite(l.qty) || l.qty <= 0) continue;
        qtyByItem.set(l.menuItemId, {
          qty: Math.round(l.qty * 100) / 100,
          unitCostCents: l.unitCostCents,
        });
      }
      if (qtyByItem.size === 0) return null;

      const nextItems = menuItems.map((item) => {
        const entry = qtyByItem.get(item.id);
        if (!entry) return item;

        const prevQty = item.stockOnHand;
        const nextQty = Math.max(0, Math.round((prevQty + entry.qty) * 100) / 100);
        const delta = Math.round((nextQty - prevQty) * 100) / 100;
        const wasZeroAuto = item.autoEightySixed;

        const updated: MenuItem = {
          ...item,
          trackStock: true,
          parLevel: item.parLevel > 0 ? item.parLevel : 24,
          lowStockAt: item.lowStockAt > 0 ? item.lowStockAt : 4,
          stockOnHand: nextQty,
          ...(nextQty > 0 && wasZeroAuto ? { available: true, autoEightySixed: false } : {}),
        };
        changedItems.push(updated);

        const unit = updated.stockUnit || 'kos';
        const lineTotalCents =
          entry.unitCostCents !== null && entry.unitCostCents > 0
            ? Math.round(entry.unitCostCents * entry.qty)
            : null;
        if (lineTotalCents !== null) totalCostCents += lineTotalCents;

        noteLines.push({
          menuItemId: updated.id,
          itemCode: updated.code,
          itemName: updated.name,
          unit,
          qty: entry.qty,
          unitCostCents: entry.unitCostCents,
          lineTotalCents,
          stockAfter: nextQty,
        });

        const costStr =
          entry.unitCostCents !== null && entry.unitCostCents > 0
            ? ` · ${(entry.unitCostCents / 100).toFixed(2).replace('.', ',')} €/${unit}`
            : '';

        newLogs.push({
          id: `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: nowIso,
          menuItemId: updated.id,
          itemName: updated.name,
          change: delta,
          balanceAfter: nextQty,
          reason: 'restock',
          note: `Dobavnica ${docNumber} (${docDate}) · ${supplier}${costStr}`.slice(0, 500),
          operatorName: opName,
        });

        if (nextQty > 0 && wasZeroAuto) {
          newLogs.push({
            id: `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: nowIso,
            menuItemId: updated.id,
            itemName: updated.name,
            change: 0,
            balanceAfter: nextQty,
            reason: 'back_in_stock',
            note: `Ponovno na zalogi po dobavnici ${docNumber}`,
            operatorName: opName,
          });
        }

        return updated;
      });

      if (noteLines.length === 0) return null;

      const deliveryNote: DeliveryNote = {
        id: `dn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docNumber,
        supplier,
        docDate,
        receivedAt: nowIso,
        scope: draft.scope,
        operatorName: opName,
        note: noteText,
        totalCostCents,
        lineCount: noteLines.length,
        lines: noteLines,
      };

      setMenuItemsState(nextItems);
      writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify(nextItems));

      setDeliveryNotesState((prev) => {
        const nextNotes = [deliveryNote, ...prev];
        writeKey(STORAGE_KEYS.DELIVERY_NOTES, JSON.stringify(nextNotes));
        return nextNotes;
      });

      if (newLogs.length > 0) {
        const reversedLogs = [...newLogs].reverse();
        setStockLogState((prevLog) => {
          const nextLog = [...reversedLogs, ...prevLog];
          writeKey(STORAGE_KEYS.STOCK_LOG, JSON.stringify(nextLog));
          return nextLog;
        });
        if (cloudUidRef.current) {
          void upsertWorkspaceBatch(cloudUidRef.current, 'stockLog', reversedLogs).catch(syncCloudError);
        }
      }

      if (cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'deliveryNotes', deliveryNote).catch(syncCloudError);
        if (changedItems.length > 0) {
          void upsertWorkspaceBatch(cloudUidRef.current, 'menuItems', changedItems).catch(syncCloudError);
        }
      }

      refreshStorageBytes();
      return deliveryNote;
    },
    [activeOperator, menuItems, refreshStorageBytes, syncCloudError]
  );

  const bumpLinesFn = useCallback(
    (orderId: string, lineIds: string[]) => {
      const nowIso = new Date().toISOString();
      const idSet = new Set(lineIds);
      let becameReady: Order | null = null;
      let changedOrder: Order | null = null;

      const next = orders.map((o) => {
        if (o.id !== orderId) return o;
        const nextLines = o.lines.map((l) =>
          idSet.has(l.id) ? { ...l, bumpedAt: nowIso } : l
        );
        const sentNonVoided = nextLines.filter((l) => l.sent && !l.voided);
        const allBumped = sentNonVoided.length > 0 && sentNonVoided.every((l) => l.bumpedAt !== null);
        const anyBumped = sentNonVoided.some((l) => l.bumpedAt !== null);
        let nextStatus = o.serviceStatus;
        const nextTimeline = [...o.timeline];

        if (allBumped && (o.serviceStatus === 'sent' || o.serviceStatus === 'preparing')) {
          nextStatus = 'ready';
          nextTimeline.push({
            timestamp: nowIso,
            description: 'Kuhinja je označila vse jedi kot pripravljene',
            operatorName: activeOperator?.name || 'Kuhinja',
          });
        } else if (anyBumped && o.serviceStatus === 'sent') {
          nextStatus = 'preparing';
          nextTimeline.push({
            timestamp: nowIso,
            description: 'Kuhinja je začela pripravo',
            operatorName: activeOperator?.name || 'Kuhinja',
          });
        }

        const updated = { ...o, lines: nextLines, serviceStatus: nextStatus, timeline: nextTimeline };
        changedOrder = updated;
        if (nextStatus === 'ready' && o.serviceStatus !== 'ready') {
          becameReady = updated;
        }
        return updated;
      });

      setOrdersState(next);
      writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(next));
      if (changedOrder && cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'orders', changedOrder).catch(syncCloudError);
      }

      refreshStorageBytes();
      return becameReady as Order | null;
    },
    [activeOperator, orders, refreshStorageBytes, syncCloudError]
  );

  const unbumpLinesFn = useCallback(
    (orderId: string, lineIds: string[]) => {
      const idSet = new Set(lineIds);
      let changedOrder: Order | null = null;
      const next = orders.map((o) => {
        if (o.id !== orderId) return o;
        const nextLines = o.lines.map((l) =>
          idSet.has(l.id) ? { ...l, bumpedAt: null } : l
        );
        const nextStatus = o.serviceStatus === 'ready' ? 'preparing' : o.serviceStatus;
        const updated = { ...o, lines: nextLines, serviceStatus: nextStatus };
        changedOrder = updated;
        return updated;
      });
      setOrdersState(next);
      writeKey(STORAGE_KEYS.ORDERS, JSON.stringify(next));
      if (changedOrder && cloudUidRef.current) {
        void upsertWorkspaceDoc(cloudUidRef.current, 'orders', changedOrder).catch(syncCloudError);
      }
      refreshStorageBytes();
    },
    [orders, refreshStorageBytes, syncCloudError]
  );

  const exportCSVFn = useCallback(
    (type: 'orders' | 'history' | 'payments' | 'shifts' | 'menu' | 'customers' | 'attendance') => {
      if (type === 'orders') exportOrdersCSV(orders);
      else if (type === 'history')
        exportOrdersCSV(
          orderHistory,
          `pos_blagajna_zgodovina_14d_${new Date().toISOString().split('T')[0]}.csv`
        );
      else if (type === 'payments') exportPaymentsCSV(orders);
      else if (type === 'shifts') exportShiftsCSV(shifts);
      else if (type === 'menu') exportMenuCSV(menuItems, categories);
      else if (type === 'customers') exportCustomersCSV(customers);
      else if (type === 'attendance') exportAttendanceCSV(attendance);
    },
    [orders, orderHistory, shifts, menuItems, categories, customers, attendance]
  );

  const importCatalogDefaultsFn = useCallback(() => {
    const existingCatIds = new Set(categories.map((c) => c.id));
    const missingCats = initialCategories.filter((c) => !existingCatIds.has(c.id));
    const nextCats =
      missingCats.length > 0
        ? [...categories, ...missingCats].sort((a, b) => a.sortOrder - b.sortOrder)
        : categories;

    const existingGroupIds = new Set(modifierGroups.map((g) => g.id));
    const missingGroups = initialModifierGroups.filter((g) => !existingGroupIds.has(g.id));
    const nextGroups = missingGroups.length > 0 ? [...modifierGroups, ...missingGroups] : modifierGroups;

    const existingItemIds = new Set(menuItems.map((m) => m.id));
    const existingItemNames = new Set(menuItems.map((m) => m.name.trim().toLowerCase()));
    const missingItems = initialMenuItems.filter(
      (m) => !existingItemIds.has(m.id) && !existingItemNames.has(m.name.trim().toLowerCase())
    );
    const nextItems = missingItems.length > 0 ? [...menuItems, ...missingItems] : menuItems;

    if (missingCats.length > 0) {
      setCategoriesState(nextCats);
      writeKey(STORAGE_KEYS.CATEGORIES, JSON.stringify(nextCats));
      if (cloudUidRef.current) {
        void saveConfigDoc(cloudUidRef.current, 'categories', nextCats).catch(syncCloudError);
      }
    }

    if (missingGroups.length > 0) {
      setModifierGroupsState(nextGroups);
      writeKey(STORAGE_KEYS.MODIFIER_GROUPS, JSON.stringify(nextGroups));
      if (cloudUidRef.current) {
        void saveConfigDoc(cloudUidRef.current, 'modifierGroups', nextGroups).catch(syncCloudError);
      }
    }

    if (missingItems.length > 0) {
      setMenuItemsState(nextItems);
      writeKey(STORAGE_KEYS.MENU_ITEMS, JSON.stringify(nextItems));
      if (cloudUidRef.current) {
        void upsertWorkspaceBatch(cloudUidRef.current, 'menuItems', missingItems).catch(syncCloudError);
      }
    }

    if (missingCats.length > 0 || missingGroups.length > 0 || missingItems.length > 0) {
      refreshStorageBytes();
    }
    writeKey(STORAGE_KEYS.CATALOG_VERSION, CURRENT_CATALOG_VERSION);

    return {
      addedCategories: missingCats.length,
      addedGroups: missingGroups.length,
      addedItems: missingItems.length,
    };
  }, [categories, modifierGroups, menuItems, refreshStorageBytes, syncCloudError]);

  const resetAllDataFn = useCallback(() => {
    const seed = buildSeed(new Date());
    writeSeedToStorage(seed);
    setSettingsState(seed.settings);
    setOperatorsState(seed.operators);
    setActiveOperatorIdState(seed.operators[0].id);
    setCategoriesState(seed.categories);
    setModifierGroupsState(seed.modifierGroups);
    setMenuItemsState(seed.menuItems);
    setTablesState(seed.tables);
    setCustomersState(seed.customers);
    setShiftsState(seed.shifts);
    setOrdersState(seed.orders);
    setOrderHistoryState(seed.orderHistory);
    setReservationsState(seed.reservations);
    setWaitlistState(seed.waitlist);
    setDiscountRulesState(seed.discountRules);
    setStockLogState(seed.stockLog);
    setDeliveryNotesState(seed.deliveryNotes);
    setCurrentRegisterOrderIdState(seed.currentRegisterOrderId);
    if (cloudUidRef.current) {
      setCloudStatus('syncing');
      void resetWorkspaceInCloud(cloudUidRef.current, seed)
        .then(() => setCloudStatus('synced'))
        .catch(syncCloudError);
    }
    refreshStorageBytes();
    return seed;
  }, [refreshStorageBytes, syncCloudError]);

  return {
    settings,
    operators,
    activeOperator,
    menuItems,
    categories,
    modifierGroups,
    tables,
    customers,
    shifts,
    orders,
    orderHistory,
    reservations,
    waitlist,
    discountRules,
    stockLog,
    deliveryNotes,
    attendance,
    currentShift,
    currentRegisterOrderId,
    storageBytesUsed,
    authUser,
    authReady,
    cloudStatus,
    signInCloud: signInCloudFn,
    signOutCloud: signOutCloudFn,
    saveSettings: saveSettingsFn,
    saveOperators: saveOperatorsFn,
    setActiveOperatorId: setActiveOperatorIdFn,
    setCurrentRegisterOrderId: setCurrentRegisterOrderIdFn,
    saveMenuItem: saveMenuItemFn,
    saveCategory: saveCategoryFn,
    saveCategoriesBatch: saveCategoriesBatchFn,
    saveModifierGroup: saveModifierGroupFn,
    importCatalogDefaults: importCatalogDefaultsFn,
    saveTable: saveTableFn,
    saveTablesBatch: saveTablesBatchFn,
    saveOrder: saveOrderFn,
    issueStornoCreditNote: issueStornoCreditNoteFn,
    reopenInvoiceAsDraft: reopenInvoiceAsDraftFn,
    syncFiscalQueue: syncFiscalQueueFn,
    createDraftOrder: createDraftOrderFn,
    openShift: openShiftFn,
    closeShift: closeShiftFn,
    addCashMovement: addCashMovementFn,
    clockIn,
    clockOut,
    startBreak,
    endBreak,
    startBusinessTrip,
    endBusinessTrip,
    updateAttendanceRecord,
    saveCustomer: saveCustomerFn,
    saveReservation: saveReservationFn,
    saveWaitlistEntry: saveWaitlistEntryFn,
    saveDiscountRule: saveDiscountRuleFn,
    deleteDiscountRule: deleteDiscountRuleFn,
    applyStockChanges: applyStockChangesFn,
    receiveDeliveryNote: receiveDeliveryNoteFn,
    bumpLines: bumpLinesFn,
    unbumpLines: unbumpLinesFn,
    exportCSV: exportCSVFn,
    resetAllData: resetAllDataFn,
  };
}
