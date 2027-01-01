export type ActiveNav =
  | 'register'
  | 'orders'
  | 'kitchen'
  | 'tables'
  | 'reservations'
  | 'menu'
  | 'inventory'
  | 'discounts'
  | 'customers'
  | 'reports'
  | 'shifts'
  | 'settings';

export type NavTab = ActiveNav;

export type Route = { kind: 'landing' } | { kind: 'notFound' } | { kind: 'app'; nav: ActiveNav; zReportToday?: boolean };

export type ServiceStatus =
  | 'draft'
  | 'sent'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'closed'
  | 'canceled';

export type PaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'partially_refunded'
  | 'refunded';

export type TableStatus = 'available' | 'seated' | 'needs_cleaning';

export type TableArea = 'Jedilnica' | 'Terasa';

export type Station = 'grill' | 'oven' | 'fry' | 'cold' | 'bar' | 'pastry';

export const DEFAULT_STATION_BY_CATEGORY: Record<string, Station> = {
  breakfast: 'cold',
  starters: 'cold',
  mains: 'grill',
  pizza: 'oven',
  sides: 'grill',
  coffee: 'bar',
  drinks: 'bar',
  beer: 'bar',
  wine: 'bar',
  alcohol: 'bar',
  cocktails: 'bar',
  desserts: 'pastry',
  stock_raw: 'cold',
};

export type FiscalCountry = 'SI' | 'HR';

export type FiscalStatus = 'not_required' | 'pending_sync' | 'fiscalized' | 'failed';

export type FiscalDocumentType = 'invoice' | 'credit_note';

export type SettlementKind =
  | 'sale'
  | 'internal_consumption'
  | 'representation'
  | 'delivery_note';

export type CourseNumber = 1 | 2 | 3;

export type EmploymentType = 'full_time' | 'hours_per_day' | 'student' | 'external';

export type WorkTimeControlMode = 'none' | 'warn' | 'block';

export interface OperatorPermissions {
  storno: boolean; // storno računa / dobropis in popravek računa
  changePayment: boolean; // sprememba načina plačila na izdanem računu
  reprint: boolean; // ponovni izpis (kopija) izdanega računa
  reports: boolean; // dostop do poročil in pregledov
  discounts: boolean; // popusti na postavke
    comps: boolean; // gratis postavke / osebja
    priceOverride: boolean; // vnos cene pri artiklih s ceno ob prodaji
    transferOrders: boolean; // prenos naročila na drugega operaterja
  mergeOrders: boolean; // združevanje odprtih naročil
    internalConsumption: boolean; // lastna poraba
    representation: boolean; // reprezentanca
    deliveryNotes: boolean; // dobavnice
    menuManage: boolean; // urejanje/arhiviranje jedi
    discountManage: boolean; // urejanje/brisanje pravil popustov
    customerManage: boolean; // obravnava strank in osebnih podatkov
    shiftManage: boolean; // zapiranje izmen in premiki gotovine
  }

export interface Operator {
  id: string;
  name: string;
  initials: string;
  active: boolean;
  role: 'manager' | 'server' | 'cashier';
  pin: string;
  taxId?: string;
  // ZEPDSV-A evidence delovnega časa
  employmentType?: EmploymentType;
  dailyHours?: number; // normativ za 'hours_per_day' (npr. 4, 6)
  irregularWorkTime?: boolean; // neenakomeren delovni čas (sorazmeren plačan odmor)
  workTimeControl?: WorkTimeControlMode; // opozorilo/prepoved ob prekoračitvi
  maxAnnualOvertimeHours?: number; // maksimalno letno izplačilo nadur (največ 230)
  workTimeTrackStartDate?: string; // datum začetka vodenja delovnega časa (YYYY-MM-DD)
  noPaidTransport?: boolean; // nima plačanega prevoza na delo
  permissions?: Partial<OperatorPermissions>; // pravice po operaterju (privzeto po vlogi)
}

export interface RestaurantSettings {
  name: string;
  restaurantName?: string;
  address: string;
  phone: string;
  receiptHeader?: string;
  receiptFooter: string;
  receiptTaxId?: string;
  businessPremiseId?: string;
  deviceId?: string;
  fiscalCountry?: FiscalCountry;
  fiscalEnv?: 'sandbox' | 'test' | 'production';
  fiscalOfflineMode?: boolean;
  fiscalAutoSync?: boolean;
  internalActNumber?: string;
  hrPaymentCodeDefault?: 'G' | 'K' | 'T' | 'O';
  premiseStreet?: string;
  premiseHouseNumber?: string;
  premisePostalCode?: string;
  premiseCity?: string;
  premiseCadastralNumber?: string;
  premiseBuildingNumber?: string;
  premiseBuildingSectionNumber?: string;
  premiseWorkingHours?: string;
  premiseRegisteredAt?: string | null;
  timezone: string;
  currency: string;
  taxRatePercent: number;
  taxRateReducedPercent: number;
  serviceChargeEnabled: boolean;
  serviceChargePercent: number;
  receiptPrefix: string;
  nextReceiptNumber: number;
  kdsWarnMinutes: number;
  kdsLateMinutes: number;
  registerTileStyle: 'photo' | 'compact';
  registerHandedness?: 'right' | 'left';
  printerPaperWidth?: '80mm' | '58mm';
  autoLockMinutes?: number; // 0 ali undefined = izklopljeno
  vkrSerialNumber?: string;
  compReasons: string[];
  // ZEPDSV-A evidence delovnega časa
  workTimeBreakMode?: 'manual' | 'ask_on_exit'; // a) ročno beleženje odmora, b) vprašanje ob odhodu
  workTimeReviewDay?: number; // 0 = vsak dan, 1 = ponedeljek ... 7 = nedelja
  preventClockOutWithOpenOrders?: boolean; // prepove odhod ob odprtih naročilih
  requireClockInForSales?: boolean; // za prodajo v blagajni mora imeti registriran prihod na delo
  maxDailyHours?: number; // največ ur dnevno za polno zaposlitev (privzeto 13)
  minRestHours?: number; // najmanj počitka med delovnima dnevoma (privzeto 11)
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  visible: boolean;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDeltaCents: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  selectionType: 'single' | 'multiple';
  minRequired: number;
  maxAllowed: number;
  options: ModifierOption[];
}

export interface RecipeIngredient {
  ingredientItemId: string;
  ingredientName: string;
  quantityPerUnit: number;
  unit: string;
}

export interface MenuItem {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string;
  priceCents: number;
  taxCategory: 'standard' | 'reduced' | 'exempt';
  station: Station;
  available: boolean;
  archived: boolean;
  ingredientsAllergens: string;
  modifierGroupIds: string[];
  image: string | null;
  imageAlt: string;
  trackStock: boolean;
  stockOnHand: number;
  parLevel: number;
  lowStockAt: number;
  autoEightySixed: boolean;
  stockUnit?: string;
  recipeIngredients?: RecipeIngredient[];
}

export interface RestaurantTable {
  id: string;
  number: number;
  area: TableArea;
  capacity: number;
  shape: 'round' | 'square' | 'booth';
  status: TableStatus;
  currentOrderId: string | null;
  currentGuestCount?: number | null;
  seatedAt?: string | null;
}

export interface OrderLineModifier {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  priceDeltaCents: number;
}

export interface OrderLine {
  id: string;
  menuItemId: string;
  nameSnapshot: string;
  basePriceCentsSnapshot: number;
  quantity: number;
  selectedModifiers: OrderLineModifier[];
  unitPriceCentsSnapshot: number;
  lineTotalCents: number;
  station: Station;
  addedAt: string;
  sent: boolean;
  sentAt: string | null;
  bumpedAt: string | null;
  voided: boolean;
  voidReason: string | null;
  voidedAt: string | null;
  lineNote: string;
  lineDiscountType: 'none' | 'happy_hour' | 'item' | 'comp';
  lineDiscountKind: 'percent' | 'amount' | null;
  lineDiscountValue: number;
  lineDiscountLabel: string | null;
  lineDiscountRuleId: string | null;
  lineDiscountCents: number;
  compReason: string | null;
  approvedBy: string | null;
  course?: CourseNumber;
}

export interface OrderDiscount {
  id: string;
  ruleId: string | null;
  name: string;
  kind: 'percent' | 'amount';
  value: number;
  source: 'manual' | 'coupon';
  couponCode: string | null;
  reason: string;
  approvedBy: string | null;
  appliedAt: string;
  amountCents: number;
  note: string | null;
}

export interface PaymentRecord {
  id: string;
  timestamp: string;
  shiftId: string | null;
  method: 'cash' | 'card_demo';
  amountCents: number;
  tipCents?: number;
  tenderedCents?: number;
  changeDueCents?: number;
  operatorId: string;
  operatorName: string;
}

export interface RefundRecord {
  id: string;
  timestamp: string;
  shiftId: string | null;
  amountCents: number;
  method: 'cash' | 'card_demo';
  reason: string;
  operatorId: string;
  operatorName: string;
}

export interface OrderEvent {
  timestamp: string;
  description: string;
  operatorName: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  type: 'dine_in' | 'takeaway';
  tableNumber: number | null;
  guestCount: number;
  customerId: string | null;
  customerName: string | null;
  operatorId: string;
  operatorName: string;
  shiftId: string | null;
  serviceStatus: ServiceStatus;
  paymentStatus: PaymentStatus;
  openedAt: string;
  sentAt: string | null;
  closedAt: string | null;
  lines: OrderLine[];
  prepNote: string;
  internalNote: string;
  orderDiscounts: OrderDiscount[];
  subtotalCents: number;
  lineDiscountCents: number;
  compCents: number;
  happyHourCents: number;
  orderDiscountCents: number;
  discountCents: number;
  serviceChargeCents: number;
  taxCents: number;
  taxReducedBaseCents?: number;
  taxReducedCents?: number;
  taxStandardBaseCents?: number;
  taxStandardCents?: number;
  zoi?: string;
  eor?: string;
  fiscalCountry?: FiscalCountry;
  fiscalStatus?: FiscalStatus;
  fiscalMode?: 'demo' | 'live' | 'offline_queued';
  fiscalError?: string | null;
  fiscalSubmittedAt?: string | null;
  fiscalRetryCount?: number;
  fiscalQrPayload?: string;
  fiscalReceiptNumber?: string;
  operatorTaxId?: string;
  documentType?: FiscalDocumentType;
  originalOrderId?: string | null;
  originalOrderNumber?: string | null;
  originalZoi?: string | null;
  originalEor?: string | null;
  paymentCode?: 'G' | 'K' | 'T' | 'O';
  immutableLocked?: boolean;
  isB2bInvoice?: boolean;
  buyerCompanyName?: string | null;
  buyerTaxId?: string | null;
  buyerAddress?: string | null;
  totalDueCents: number;
  amountPaidCents: number;
  refundedAmountCents: number;
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  timeline: OrderEvent[];
  reservationId: string | null;
  settlementKind?: SettlementKind;
  courseCalled?: CourseNumber;
  correctedFromOrderId?: string | null;
  correctedFromOrderNumber?: string | null;
  recipientNote?: string | null;
  purchaseOrderNumber?: string | null; // naročilnica (kasnejše plačilo)
}

export interface CashMovement {
  id: string;
  timestamp: string;
  type: 'paid_in' | 'paid_out';
  amountCents: number;
  reason: string;
  operatorId: string;
  operatorName: string;
}

export interface Shift {
  id: string;
  operatorId: string;
  operatorName: string;
  openedByOperatorName?: string;
  openedAt: string;
  closedAt: string | null;
  openingFloatCents: number;
  status: 'open' | 'closed';
  cashSalesCents: number;
  cardSalesCents?: number;
  totalSalesCents?: number;
  totalTaxCents?: number;
  totalDiscountCents?: number;
  totalRefundsCents?: number;
  cashRefundsCents: number;
  paidInCents: number;
  paidOutCents: number;
  expectedCashCents: number;
  countedCashCents: number | null;
  closingCountedCashCents?: number | null;
  varianceCents: number | null;
  varianceNote: string | null;
  closingNotes?: string | null;
  movements: CashMovement[];
  cashMovements?: CashMovement[];
  handoffToOperatorId?: string | null;
  handoffToOperatorName?: string | null;
  handoffAmountCents?: number | null;
  handoffFromShiftId?: string | null;
  handoffFromOperatorName?: string | null;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  serviceNotes: string;
  orderCount: number;
  totalOrdersCount?: number;
  lastVisit: string | null;
  lastVisitAt?: string | null;
  netPaidCents: number;
  totalSpendCents?: number;
  createdAt?: string;
}

export type ReservationStatus = 'booked' | 'arrived' | 'seated' | 'no_show' | 'cancelled';

export interface Reservation {
  id: string;
  guestName: string;
  phone: string;
  partySize: number;
  date: string;
  time: string;
  durationMin: 60 | 90 | 120;
  tableId: string | null;
  status: ReservationStatus;
  notes: string;
  customerId: string | null;
  createdAt: string;
  arrivedAt: string | null;
  seatedAt: string | null;
  orderId: string | null;
}

export type WaitlistStatus = 'waiting' | 'notified' | 'seated' | 'left';

export interface WaitlistEntry {
  id: string;
  guestName: string;
  phone: string;
  partySize: number;
  addedAt: string;
  quotedMinutes: number;
  status: WaitlistStatus;
  notifiedAt: string | null;
  seatedAt: string | null;
  tableId: string | null;
  notes: string;
}

export type DiscountTrigger = 'manual' | 'scheduled' | 'coupon';

export interface DiscountRule {
  id: string;
  name: string;
  description: string;
  trigger: DiscountTrigger;
  scope: 'order' | 'category' | 'item';
  kind: 'percent' | 'amount';
  value: number;
  categoryIds: string[];
  itemIds: string[];
  days: number[];
  startTime: string | null;
  endTime: string | null;
  couponCode: string | null;
  minSubtotalCents: number;
  expiresOn: string | null;
  requiresManager: boolean;
  active: boolean;
  createdAt: string;
}

export type StockReason =
  | 'sale'
  | 'restock'
  | 'count'
  | 'waste'
  | 'opening'
  | 'auto_86'
  | 'back_in_stock';

export interface StockLogEntry {
  id: string;
  timestamp: string;
  menuItemId: string;
  itemName: string;
  change: number;
  balanceAfter: number;
  reason: StockReason;
  note: string;
  operatorName: string;
}

export interface StockChange {
  menuItemId: string;
  change?: number;
  setTo?: number;
  reason: StockReason;
  note: string;
  enableTracking?: boolean;
}

export interface DeliveryNoteLineItem {
  menuItemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  qty: number;
  unitCostCents: number | null;
  lineTotalCents: number | null;
  stockAfter: number;
}

export interface DeliveryNote {
  id: string;
  docNumber: string;
  supplier: string;
  docDate: string;
  receivedAt: string;
  scope: 'drinks' | 'food' | 'all';
  operatorName: string;
  note: string;
  totalCostCents: number;
  lineCount: number;
  lines: DeliveryNoteLineItem[];
}

export interface DeliveryNoteDraftInput {
  docNumber: string;
  supplier: string;
  docDate: string;
  scope: 'drinks' | 'food' | 'all';
  note?: string;
  lines: Array<{
    menuItemId: string;
    qty: number;
    unitCostCents: number | null;
  }>;
}

export type AttendanceState = 'present' | 'on_break' | 'on_business_trip' | 'completed';

export interface AttendanceRecord {
  id: string;
  operatorId: string;
  operatorName: string;
  clockIn: string; // ISO datetime
  clockOut: string | null; // ISO datetime
  breakStart?: string | null;
  breakEnd?: string | null;
  breakMinutes: number;
  businessTripStart?: string | null;
  businessTripEnd?: string | null;
  businessTripMinutes?: number;
  state: AttendanceState;
  regularHours: number; // up to 8h
  overtimeHours: number; // >8h
  nightHours: number; // 22:00 - 06:00
  sundayHours: number; // Sunday hours
  holidayHours: number; // Holiday hours
  note?: string;
  correctedBy?: string | null; // Manager name if edited
  correctionReason?: string | null;
  updatedAt?: string;
  breakSource?: 'manual' | 'ask_on_exit';
}

export type WorkTimeEntryType =
  | 'vacation_use' // koriščenje dopusta (zmanjša dopust)
  | 'absence' // druge odsotnosti (izredni dopust, bolniška, nega otroka ...)
  | 'hours_set' // določitev stanja ur
  | 'hours_correction' // korekcija stanja ur (lahko negativna)
  | 'vacation_grant' // določitev dopusta
  | 'vacation_offset' // pokrivanje minusa ur z dopustom
  | 'overtime_payout'; // izplačilo nadur (zmanjša stanje ur)

export type AbsenceKind =
  | 'extra_leave'
  | 'unpaid_leave'
  | 'sick_leave'
  | 'child_care'
  | 'blood_donation'
  | 'other';

export interface WorkTimeEntry {
  id: string;
  operatorId: string;
  operatorName: string;
  date: string; // YYYY-MM-DD (lokalni datum)
  type: WorkTimeEntryType;
  minutes: number; // za 'hours_correction' je lahko negativen
  absenceKind?: AbsenceKind;
  note?: string;
  createdAt: string;
  createdBy?: string;
}



