import type { Customer, MenuItem, Order, RestaurantSettings } from '../types';
import { nextReceiptNumber } from './receiptNumber';

export interface CleanupCounts {
  removedMenuItems: number;
  removedCustomers: number;
  removedOrders: number;
  dedupedOrders: number;
  renumberedOrders: number;
}

export interface CleanedWorkspace {
  menuItems: MenuItem[];
  customers: Customer[];
  orders: Order[];
  orderHistory: Order[];
  nextReceiptNumber: number;
  counts: CleanupCounts;
}

export function findDuplicateMenuItemCode(
  items: MenuItem[],
  code: string,
  excludeItemId?: string
): MenuItem | null {
  const normalized = code.trim();
  if (!normalized) return null;
  return (
    items.find(
      (item) =>
        item.id !== excludeItemId &&
        item.code.trim() === normalized
    ) ?? null
  );
}

const isTestMenuItem = (item: MenuItem): boolean => {
  const name = item.name.trim();
  const lower = name.toLowerCase();
  const isNegativna = /negativn/i.test(name) || /999\.999\.999/.test(name);
  const isDvig = /dvig\s*999/i.test(name) || item.priceCents === 999_999_00;
  return (
    (isNegativna || isDvig) &&
    (/^test/i.test(lower) || isDvig || item.priceCents >= 999_999_00)
  );
};

const isTestOrder = (order: Order): boolean =>
  /negativn|999\.999\.999|dvig\s*999/i.test(
    `${order.orderNumber} ${order.customerName ?? ''} ${order.internalNote ?? ''}`
  );

const customerKey = (c: Customer): string | null => {
  const phone = (c.phone ?? '').trim().toLowerCase();
  if (phone) return `phone:${phone}`;
  const email = (c.email ?? '').trim().toLowerCase();
  if (email) return `email:${email}`;
  const name = (c.name ?? '').trim().toLowerCase();
  return name ? `name:${name}` : null;
};

/** Odstrani testne/negativne podatke in podvojene šifre artiklov. */
export function cleanupTestData(
  menuItems: MenuItem[],
  customers: Customer[],
  orders: Order[],
  orderHistory: Order[],
  settings?: RestaurantSettings
): CleanedWorkspace {
  const keptItems: MenuItem[] = [];
  const seenCodes = new Set<string>();
  let removedMenuItems = 0;

  for (const item of menuItems) {
    if (isTestMenuItem(item)) {
      removedMenuItems += 1;
      continue;
    }
    // Podvojena šifra artikla ni dovoljena; pustimo prvi in preostale odstranimo.
    const code = item.code.trim().toLowerCase();
    if (code && seenCodes.has(code)) {
      removedMenuItems += 1;
      continue;
    }
    if (code) seenCodes.add(code);
    keptItems.push(item);
  }

  const seenCustomerKeys = new Set<string>();
  const keptCustomers: Customer[] = [];
  let removedCustomers = 0;
  for (const customer of customers) {
    const key = customerKey(customer);
    if (key && seenCustomerKeys.has(key)) {
      removedCustomers += 1;
      continue;
    }
    if (key) seenCustomerKeys.add(key);
    keptCustomers.push(customer);
  }

  // Eno naročilo = en ID. History je zgodovina, zato ID-je shranjujemo ločeno.
  const uniqueOrders: Order[] = [];
  const uniqueHistory: Order[] = [];
  const seenOrderIds = new Set<string>();
  let removedOrders = 0;
  let dedupedOrders = 0;
  for (const order of orders) {
    if (seenOrderIds.has(order.id)) {
      dedupedOrders += 1;
      continue;
    }
    seenOrderIds.add(order.id);
    if (isTestOrder(order)) {
      removedOrders += 1;
      continue;
    }
    uniqueOrders.push(order);
  }
  const seenHistoryIds = new Set<string>();
  for (const order of orderHistory) {
    if (seenHistoryIds.has(order.id)) {
      dedupedOrders += 1;
      continue;
    }
    seenHistoryIds.add(order.id);
    if (isTestOrder(order)) {
      removedOrders += 1;
      continue;
    }
    uniqueHistory.push(order);
  }

  // Številčenje mora biti enolično tudi s starimi podatki. Dvojike
  // zapišemo z novo, prosto številko za zadnjo znano številko; preostali podatki
  // ostanejo nedotaknjeni.
  const prefix = settings?.receiptPrefix || 'RAC';
  const rawNext = settings?.nextReceiptNumber ?? 1;
  const safeNext = Number.isFinite(rawNext) && rawNext > 0 ? Math.trunc(rawNext) : 1;
  const numericPart = (orderNumber: string): number => {
    const prefixWithDash = `${prefix}-`;
    if (!orderNumber.startsWith(prefixWithDash)) return 0;
    const parsed = Number(orderNumber.slice(prefixWithDash.length));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const maxExisting = Math.max(
    0,
    ...[...uniqueOrders, ...uniqueHistory].map((order) => numericPart(order.orderNumber))
  );
  let next = Math.max(safeNext, maxExisting + 1);
  const seenNumbers = new Set<string>();
  const renumbered: Order[] = [];
  let renumberedOrders = 0;
  for (const order of [...uniqueOrders, ...uniqueHistory]) {
    if (!seenNumbers.has(order.orderNumber)) {
      seenNumbers.add(order.orderNumber);
      renumbered.push(order);
      continue;
    }
    let newNumber = `${prefix}-${next}`;
    while (seenNumbers.has(newNumber)) {
      next += 1;
      newNumber = `${prefix}-${next}`;
    }
    seenNumbers.add(newNumber);
    renumbered.push({ ...order, orderNumber: newNumber });
    renumberedOrders += 1;
    next += 1;
  }

  const nextReceiptNumberValue = nextReceiptNumber(
    renumbered,
    settingsFor(safeNext, prefix)
  );

  const cleanedOrders = renumbered.slice(0, uniqueOrders.length);
  const cleanedHistory = renumbered.slice(uniqueOrders.length);

  return {
    menuItems: keptItems,
    customers: keptCustomers,
    orders: cleanedOrders,
    orderHistory: cleanedHistory,
    nextReceiptNumber: nextReceiptNumberValue,
    counts: {
      removedMenuItems,
      removedCustomers,
      removedOrders,
      dedupedOrders,
      renumberedOrders,
    },
  };
}

function settingsFor(nextReceiptNumber: number, receiptPrefix = 'RAC'): RestaurantSettings {
  return { receiptPrefix, nextReceiptNumber } as RestaurantSettings;
}

/** Zamenja duplike v orders/orderHistory z novo številko, podatke pa pusti. */
export function reconcileReceiptNumbers(
  orders: Order[],
  orderHistory: Order[],
  settings: RestaurantSettings
): { orders: Order[]; orderHistory: Order[]; settings: RestaurantSettings } {
  const entries: Array<{ order: Order; inHistory: boolean }> = [
    ...orders.map((order) => ({ order, inHistory: false })),
    ...orderHistory
      .filter((order) => !orders.some((o) => o.id === order.id))
      .map((order) => ({ order, inHistory: true })),
  ];

  const prefix = settings.receiptPrefix || 'RAC';
  const allExistingNumbers = new Set(entries.map((e) => e.order.orderNumber));
  const seenNumbers = new Set<string>();
  let next =
    Number.isFinite(settings.nextReceiptNumber) && settings.nextReceiptNumber > 0
      ? Math.trunc(settings.nextReceiptNumber)
      : 1;
  let changed = false;

  for (const entry of entries) {
    if (!seenNumbers.has(entry.order.orderNumber)) {
      seenNumbers.add(entry.order.orderNumber);
      continue;
    }
    let candidate = next;
    while (
      seenNumbers.has(`${prefix}-${candidate}`) ||
      allExistingNumbers.has(`${prefix}-${candidate}`)
    ) {
      candidate += 1;
    }
    const newNumber = `${prefix}-${candidate}`;
    seenNumbers.add(newNumber);
    allExistingNumbers.add(newNumber);
    entry.order = { ...entry.order, orderNumber: newNumber };
    next = candidate + 1;
    changed = true;
  }

  const result = {
    orders: entries.filter((e) => !e.inHistory).map((e) => e.order),
    orderHistory: entries.filter((e) => e.inHistory).map((e) => e.order),
  };

  return {
    ...result,
    settings: changed ? { ...settings, nextReceiptNumber: next } : settings,
  };
}