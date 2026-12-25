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
  /negativn|999\.999\.999|dvg\s*999/i.test(
    `${order.orderNumber} ${order.customerName ?? ''} ${order.internalNote ?? ''}`
  );

const customerName = (c: Customer): string =>
  (c.name ?? '').trim().toLowerCase();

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

  const firstCustomerKey = new Map<string, string>();
  const keptCustomers: Customer[] = [];
  let removedCustomers = 0;
  for (const customer of customers) {
    const key = customerName(customer);
    if (key && firstCustomerKey.has(key)) {
      removedCustomers += 1;
      continue;
    }
    if (key) firstCustomerKey.set(key, customer.id);
    keptCustomers.push(customer);
  }

  // Eno naročilo = en ID. History je zgodovina, zato ID-je shranujemo ločeno.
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

  // Poštevanka je mora biti enolična tudi s starimi podatki. Dvojike
  // pisemo z novo, prosto številko; preostale podatke niso izgubljeni.
  const seenNumbers = new Set<string>();
  const renumbered: Order[] = [];
  let renumberedOrders = 0;
  let next = 0;
  for (const order of [...uniqueOrders, ...uniqueHistory]) {
    if (!seenNumbers.has(order.orderNumber)) {
      seenNumbers.add(order.orderNumber);
      renumbered.push(order);
      continue;
    }
    next += 1;
    let newNumber = order.orderNumber;
    while (seenNumbers.has(newNumber)) newNumber = `RAC-${next}`;
    seenNumbers.add(newNumber);
    renumberedOrders += 1;
    renumbered.push({ ...order, orderNumber: newNumber });
  }

  const nextReceiptNumberValue =
    renumberedOrders > 0
      ? Math.max(
          nextReceiptNumber(renumbered, {
            receiptPrefix: 'RAC',
            nextReceiptNumber: 0,
          } as RestaurantSettings) + 1,
          ...renumbered.map((o) => Number(o.orderNumber.replace(/^RAC-(\d+)$/, '$1')) || 0)
        )
      : nextReceiptNumber(renumbered, settingsFor(settings?.nextReceiptNumber ?? 1));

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

function settingsFor(nextReceiptNumber: number): RestaurantSettings {
  return { receiptPrefix: 'RAC', nextReceiptNumber } as RestaurantSettings;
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

  const seenNumbers = new Set<string>();
  let next = settings.nextReceiptNumber;
  let changed = false;

  for (const entry of entries) {
    if (!seenNumbers.has(entry.order.orderNumber)) {
      seenNumbers.add(entry.order.orderNumber);
      continue;
    }
    let candidate = next;
    while (seenNumbers.has(`${candidate}`)) candidate += 1;
    const newNumber = `RAC-${candidate}`;
    seenNumbers.add(newNumber);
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