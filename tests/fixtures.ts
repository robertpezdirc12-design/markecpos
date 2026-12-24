import type { MenuItem, Operator, Order, OrderLine, RestaurantSettings } from '../src/types';

let sequence = 0;

function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

export function makeMenuItem(overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: 'item-1',
    code: 'P001',
    name: 'Pizza Margarita',
    category: 'food',
    description: '',
    priceCents: 1980,
    taxCategory: 'standard',
    station: 'cold',
    available: true,
    archived: false,
    ingredientsAllergens: '',
    modifierGroupIds: [],
    image: null,
    imageAlt: '',
    trackStock: false,
    stockOnHand: 100,
    parLevel: 0,
    lowStockAt: 0,
    autoEightySixed: false,
    ...overrides,
  };
}

export function makeLine(overrides: Partial<OrderLine> = {}): OrderLine {
  const base = {
    id: nextId('line'),
    menuItemId: 'item-1',
    nameSnapshot: 'Pizza Margarita',
    basePriceCentsSnapshot: 1980,
    quantity: 1,
    selectedModifiers: [],
    unitPriceCentsSnapshot: 1980,
    lineTotalCents: 1980,
    station: 'grill',
    addedAt: '2026-12-24T10:00:00.000Z',
    sent: false,
    sentAt: null,
    bumpedAt: null,
    voided: false,
    voidReason: null,
    voidedAt: null,
    lineNote: '',
    lineDiscountType: 'none' as const,
    lineDiscountKind: null,
    lineDiscountValue: 0,
    lineDiscountLabel: null,
    lineDiscountRuleId: null,
    lineDiscountCents: 0,
    compReason: null,
    approvedBy: null,
  };
  return { ...base, ...overrides } as OrderLine;
}

export function makeOrder(overrides: Partial<Order> = {}): Order {
  const base = {
    id: 'order-1',
    orderNumber: 'RAC-0001',
    type: 'dine_in' as const,
    tableNumber: 1,
    guestCount: 2,
    customerId: null,
    customerName: null,
    operatorId: 'op-1',
    operatorName: 'Ana',
    shiftId: null,
    serviceStatus: 'open' as const,
    paymentStatus: 'unpaid' as const,
    openedAt: '2026-12-24T10:00:00.000Z',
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
    timeline: [],
    reservationId: null,
  };
  return { ...base, ...overrides } as Order;
}

export function makeSettings(overrides: Partial<RestaurantSettings> = {}): RestaurantSettings {
  return {
    name: 'Testna restavraca',
    restaurantName: 'Testna restavraca',
    address: 'Slovenska cesta 1',
    phone: '+3861000000',
    receiptFooter: '',
    timezone: 'Europe/Ljubljana',
    currency: 'EUR',
    taxRatePercent: 22,
    taxRateReducedPercent: 9.5,
    serviceChargeEnabled: false,
    serviceChargePercent: 0,
    receiptPrefix: 'RAC-',
    nextReceiptNumber: 1,
    kdsWarnMinutes: 5,
    kdsLateMinutes: 10,
    registerTileStyle: 'photo',
    compReasons: [],
    ...overrides,
  } as RestaurantSettings;
}

export function makeOperator(overrides: Partial<Operator> = {}): Operator {
  return {
    id: 'op-1',
    name: 'Ana',
    pin: '1234',
    role: 'waiter',
    ...overrides,
  } as Operator;
}