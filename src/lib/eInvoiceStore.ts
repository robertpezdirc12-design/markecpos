// eRačun nastavitve izdajatelja, B2B profil kupca, UPN QR in evidenca paketov
// po vzoru Microgramm Advantik v3.1 (navodila za izdajo eRačuna) ter EN 16931 / e-SLOG 2.0.

import { Order, RestaurantSettings } from '../types';
import { dateKey } from './time';

export type EInvoiceProvider = 'mservis' | 'nlb_proklik' | 'dh' | 'ujp' | 'generic';

export const EINVOICE_PROVIDER_META: Record<
  EInvoiceProvider,
  { label: string; shortLabel: string; description: string; filesHint: string }
> = {
  mservis: {
    label: 'Agencija M servis (priporočeno)',
    shortLabel: 'M servis',
    description: 'Pripravi 3 datoteke za uvoz v spletno aplikacijo M servis (.xml, .env ovojnica in A4 PDF).',
    filesHint: 'XML + ENV + PDF',
  },
  nlb_proklik: {
    label: 'NLB Proklik',
    shortLabel: 'NLB Proklik',
    description: 'Pripravi 2 datoteki za uvoz v NLB Proklik (.xml in A4 PDF vizualizacija).',
    filesHint: 'XML + PDF',
  },
  dh: {
    label: 'Delavska hranilnica',
    shortLabel: 'DH',
    description: 'Pripravi paket za uvoz v DH (podpis s potrdilom izvedete v spletni banki).',
    filesHint: 'XML + ENV + PDF',
  },
  ujp: {
    label: 'UJP portal (proračunski uporabniki)',
    shortLabel: 'UJP',
    description: 'Brezplačna oddaja do 60 e-računov letno prek portala UJP (ujp.gov.si).',
    filesHint: 'XML + PDF',
  },
  generic: {
    label: 'Splošni ponudnik e-poti (UBL 2.1 / e-SLOG 2.0)',
    shortLabel: 'Splošni',
    description: 'Univerzalni izvoz eRačuna v obliki UBL 2.1 ali e-SLOG 2.0 XML + A4 PDF.',
    filesHint: 'XML + PDF',
  },
};

export interface EInvoiceIssuerSettings {
  registrationNumber: string; // 10-mestna matična številka
  vatId: string; // npr. SI10090282
  isVatPayer: boolean;
  iban: string; // npr. SI56 1111 2222 3333 444
  bankName: string;
  bic: string; // npr. LJBASI2X
  street: string;
  postalCode: string;
  city: string;
  country: string; // 'SI' | 'HR' ...
  defaultPaymentDueDays: number;
  defaultRefModel: 'SI00' | 'SI12';
  provider: EInvoiceProvider;
  email: string;
  phone: string;
  contactName: string;
}

export interface CustomerEInvoiceMeta {
  registrationNumber: string; // 10-mestna matična številka
  vatId: string;
  isVatPayer: boolean;
  street: string;
  postalCode: string;
  city: string;
  country: string;
  iban: string;
  bankName: string;
  bic: string;
  defaultDiscountPercent: number;
  paymentDueDays: number | null; // null = uporabi privzeto nastavitev izdajatelja
  receivesEInvoice: boolean;
  isBudgetUser: boolean; // proračunski uporabnik (obvezen eRačun ob plačilu na TRR)
  allowRepresentation: boolean;
  allowDeliveryNotes: boolean;
  invoiceNote: string;
  printInvoiceNote: boolean;
}

export interface EInvoiceLogEntry {
  id: string;
  orderId: string;
  orderNumber: string;
  buyerName: string;
  issuedAt: string;
  exportedAt: string;
  provider: EInvoiceProvider;
  format: 'ubl21' | 'eslog20';
  totalCents: number;
  dueDate: string;
  paymentRef: string;
  status: 'prepared' | 'sent' | 'paid';
}

const ISSUER_KEY = 'markecpos_office_einvoice_issuer_v1';
const CUSTOMER_META_KEY = 'markecpos_office_customer_einvoice_v1';
const LOG_KEY = 'markecpos_office_einvoice_log_v1';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const DEFAULT_ISSUER_SETTINGS: EInvoiceIssuerSettings = {
  registrationNumber: '',
  vatId: '',
  isVatPayer: true,
  iban: '',
  bankName: '',
  bic: '',
  street: '',
  postalCode: '',
  city: '',
  country: 'SI',
  defaultPaymentDueDays: 8,
  defaultRefModel: 'SI00',
  provider: 'mservis',
  email: '',
  phone: '',
  contactName: '',
};

export const DEFAULT_CUSTOMER_EINVOICE_META: CustomerEInvoiceMeta = {
  registrationNumber: '',
  vatId: '',
  isVatPayer: true,
  street: '',
  postalCode: '',
  city: '',
  country: 'SI',
  iban: '',
  bankName: '',
  bic: '',
  defaultDiscountPercent: 0,
  paymentDueDays: null,
  receivesEInvoice: false,
  isBudgetUser: false,
  allowRepresentation: false,
  allowDeliveryNotes: true,
  invoiceNote: '',
  printInvoiceNote: false,
};

export function loadIssuerEInvoiceSettings(
  fallbackSettings?: RestaurantSettings
): EInvoiceIssuerSettings {
  const parsed = readJson<unknown>(ISSUER_KEY, {});
  const saved = isPlainObject(parsed) ? (parsed as Partial<EInvoiceIssuerSettings>) : {};
  return {
    ...DEFAULT_ISSUER_SETTINGS,
    vatId: fallbackSettings?.receiptTaxId || '',
    street: fallbackSettings?.premiseStreet
      ? `${fallbackSettings.premiseStreet} ${fallbackSettings.premiseHouseNumber || ''}`.trim()
      : fallbackSettings?.address || '',
    postalCode: fallbackSettings?.premisePostalCode || '',
    city: fallbackSettings?.premiseCity || '',
    country: fallbackSettings?.fiscalCountry || 'SI',
    phone: fallbackSettings?.phone || '',
    ...saved,
  };
}

export function saveIssuerEInvoiceSettings(data: EInvoiceIssuerSettings): void {
  writeJson(ISSUER_KEY, data);
}

export function loadCustomerEInvoiceMap(): Record<string, CustomerEInvoiceMeta> {
  const parsed = readJson<unknown>(CUSTOMER_META_KEY, {});
  return isPlainObject(parsed) ? (parsed as Record<string, CustomerEInvoiceMeta>) : {};
}

export function getCustomerEInvoiceMeta(customerId?: string | null): CustomerEInvoiceMeta | null {
  if (!customerId) return null;
  const map = loadCustomerEInvoiceMap();
  return map[customerId] ? { ...DEFAULT_CUSTOMER_EINVOICE_META, ...map[customerId] } : null;
}

export function saveCustomerEInvoiceMeta(
  customerId: string,
  meta: CustomerEInvoiceMeta
): Record<string, CustomerEInvoiceMeta> {
  const map = loadCustomerEInvoiceMap();
  map[customerId] = meta;
  writeJson(CUSTOMER_META_KEY, map);
  return map;
}

export function loadEInvoiceLog(): EInvoiceLogEntry[] {
  const parsed = readJson<unknown>(LOG_KEY, []);
  return Array.isArray(parsed) ? (parsed as EInvoiceLogEntry[]) : [];
}

export function appendEInvoiceLog(entry: Omit<EInvoiceLogEntry, 'id' | 'exportedAt'>): EInvoiceLogEntry {
  const list = loadEInvoiceLog();
  const full: EInvoiceLogEntry = {
    ...entry,
    id: `einv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    exportedAt: new Date().toISOString(),
  };
  writeJson(LOG_KEY, [full, ...list].slice(0, 500));
  return full;
}

export function updateEInvoiceLogStatus(
  id: string,
  status: EInvoiceLogEntry['status']
): EInvoiceLogEntry[] {
  const list = loadEInvoiceLog().map((e) => (e.id === id ? { ...e, status } : e));
  writeJson(LOG_KEY, list);
  return list;
}

export interface UjpUsageStats {
  monthlyCount: number;
  monthlyLimit: number;
  yearlyCount: number;
  yearlyLimit: number;
  monthlyExceeded: boolean;
  yearlyExceeded: boolean;
}

export function getUjpUsageStats(now: Date = new Date()): UjpUsageStats {
  const list = loadEInvoiceLog();
  const yearPrefix = String(now.getFullYear());
  const monthPrefix = `${yearPrefix}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let monthlyCount = 0;
  let yearlyCount = 0;
  for (const entry of list) {
    if (entry.provider !== 'ujp') continue;
    const d = (entry.exportedAt || entry.issuedAt || '').slice(0, 10);
    if (d.startsWith(yearPrefix)) yearlyCount += 1;
    if (d.startsWith(monthPrefix)) monthlyCount += 1;
  }
  return {
    monthlyCount,
    monthlyLimit: 5,
    yearlyCount,
    yearlyLimit: 60,
    monthlyExceeded: monthlyCount >= 5,
    yearlyExceeded: yearlyCount >= 60,
  };
}

export function findCustomerEmail(customerId?: string | null): string {
  if (!customerId) return '';
  const list = readJson<Array<{ id?: string; email?: string }>>(
    'counter_pos_customers_si_v1',
    []
  );
  const found = Array.isArray(list) ? list.find((c) => c.id === customerId) : undefined;
  return (found?.email || '').trim();
}

export function isValidRegistrationNumber(raw: string): boolean {
  const digits = raw.replace(/\s+/g, '');
  if (!digits) return true;
  return /^\d{10}$/.test(digits);
}

export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function formatIbanDisplay(raw: string): string {
  const clean = normalizeIban(raw);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function isValidIban(raw: string): boolean {
  const clean = normalizeIban(raw);
  if (!clean) return true;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(clean)) return false;
  const rearranged = clean.slice(4) + clean.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (let i = 0; i < numeric.length; i += 1) {
    remainder = (remainder * 10 + Number(numeric[i])) % 97;
  }
  return remainder === 1;
}

export function computeDueDateIso(issueDateIso: string, dueDays: number): string {
  const safeDays = Number.isFinite(dueDays) ? Math.max(0, Math.round(dueDays)) : 0;
  const base = issueDateIso ? new Date(issueDateIso) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + safeDays);
    return dateKey(fallback);
  }
  base.setDate(base.getDate() + safeDays);
  return dateKey(base);
}

function calcMod11CheckDigit(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += Number(digits[i]) * weight;
    weight += 1;
  }
  const rem = 11 - (sum % 11);
  if (rem === 10 || rem === 11) return 0;
  return rem;
}

export function buildPaymentReference(
  orderNumber: string,
  model: 'SI00' | 'SI12' = 'SI00'
): string {
  const rawDigits = (orderNumber || '1').replace(/[^\d-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const cleanDigits = rawDigits || '1';
  if (model === 'SI12') {
    const numericOnly = cleanDigits.replace(/\D/g, '').slice(0, 12) || '1';
    const check = calcMod11CheckDigit(numericOnly);
    return `SI12 ${numericOnly}${check}`;
  }
  const parts = cleanDigits.split('-').filter(Boolean).slice(0, 3);
  return `SI00 ${parts.join('-')}`;
}

export interface EInvoiceValidationResult {
  ready: boolean;
  buyerReceivesEInvoice: boolean;
  errors: string[];
  warnings: string[];
}

export function validateEInvoiceReadiness(
  order: Order,
  settings: RestaurantSettings,
  issuer: EInvoiceIssuerSettings,
  buyerMeta: CustomerEInvoiceMeta | null
): EInvoiceValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const issuerName = (settings.restaurantName || settings.name || '').trim();
  if (!issuerName) errors.push('Manjka naziv izdajatelja.');

  const issuerReg = issuer.registrationNumber.replace(/\s+/g, '');
  if (!issuerReg) {
    errors.push('Izdajatelj nima vnesene 10-mestne matične številke (Nastavitve → eRačun).');
  } else if (!/^\d{10}$/.test(issuerReg)) {
    errors.push('Matična številka izdajatelja mora vsebovati natančno 10 številk.');
  }

  const issuerIban = normalizeIban(issuer.iban);
  if (!issuerIban) {
    errors.push('Izdajatelj nima vnesenega IBAN bančnega računa (Nastavitve → eRačun).');
  } else if (!isValidIban(issuerIban)) {
    errors.push('IBAN izdajatelja ni veljaven (kontrolna vsota MOD 97).');
  }

  const issuerVat = (issuer.vatId || settings.receiptTaxId || '').trim();
  if (issuer.isVatPayer && !issuerVat) {
    warnings.push('Izdajatelj je označen kot DDV zavezanec, vendar manjka ID za DDV.');
  }

  if (!issuer.postalCode.trim() || !issuer.city.trim()) {
    warnings.push('Pri izdajatelju priporočamo vnos poštne številke in kraja.');
  }

  const buyerName = (order.buyerCompanyName || order.customerName || '').trim();
  if (!buyerName) {
    errors.push('Manjka naziv kupca na računu.');
  }

  const buyerReceivesEInvoice = Boolean(buyerMeta?.receivesEInvoice || buyerMeta?.isBudgetUser);
  if (buyerMeta?.isBudgetUser) {
    const paidCashOrCardOnly =
      order.paymentStatus === 'paid' &&
      !order.purchaseOrderNumber &&
      order.payments.length > 0 &&
      order.payments.every((p) => p.method === 'cash' || p.method === 'card_demo');
    if (paidCashOrCardOnly) {
      warnings.push(
        'Kupec je proračunski uporabnik, vendar je bil račun plačan z gotovino ali kartico — eRačun po zakonu ni obvezen.'
      );
    }
  } else if (!buyerReceivesEInvoice) {
    warnings.push('Kupec v imeniku nima vklopljene možnosti »Prejema eRačune prek ponudnika spletne poti«.');
  }

  if (buyerMeta) {
    const bReg = buyerMeta.registrationNumber.replace(/\s+/g, '');
    if (!bReg) {
      warnings.push('Kupec nima vnesene 10-mestne matične številke (obvezno za e-poti).');
    } else if (!/^\d{10}$/.test(bReg)) {
      errors.push('Matična številka kupca mora vsebovati natančno 10 številk.');
    }

    const bIban = normalizeIban(buyerMeta.iban);
    if (bIban && !isValidIban(bIban)) {
      warnings.push('IBAN kupca ni veljaven (kontrolna vsota MOD 97).');
    } else if (!bIban && buyerReceivesEInvoice) {
      warnings.push('Kupec nima vnesenega IBAN računa (zahteva ga večina e-poti, npr. M servis).');
    }

    if (!buyerMeta.postalCode.trim() || !buyerMeta.city.trim()) {
      warnings.push('Pri kupcu manjka poštna številka ali kraj.');
    }
  } else if (!order.buyerTaxId) {
    warnings.push('Račun ni povezan z B2B kupcem (manjka matična št., ID za DDV in naslov).');
  }

  return {
    ready: errors.length === 0,
    buyerReceivesEInvoice,
    errors,
    warnings,
  };
}

/**
 * Sestavi vsebino slovenske plačilne kode UPN QR (19 podatkovnih vrstic + 20. vrstica kontrolna vsota, vsaka z LF).
 * Opomba ZBS: uradni skenerji uporabljajo kodno tabelo ISO-8859-2 (ECI 000004).
 */
export function buildUpnQrPayload(params: {
  payerName: string;
  payerStreet: string;
  payerCityPostal: string;
  amountCents: number;
  purposeCode?: string;
  purpose: string;
  dueDateIso: string; // YYYY-MM-DD
  recipientIban: string;
  recipientReference: string;
  recipientName: string;
  recipientStreet: string;
  recipientCityPostal: string;
}): string {
  const safeAmountCents = Number.isFinite(params.amountCents)
    ? Math.max(0, Math.round(params.amountCents))
    : 0;
  const amountDigits = String(safeAmountCents).padStart(11, '0');
  const dueParts = params.dueDateIso.split('-');
  const dueFormatted =
    dueParts.length === 3 ? `${dueParts[2]}.${dueParts[1]}.${dueParts[0]}` : '';
  const safe = (v: string, maxLen: number) =>
    (v || '').replace(/\r?\n/g, ' ').trim().slice(0, maxLen);

  const lines = [
    'UPNQR',
    '',
    '',
    '',
    '',
    safe(params.payerName, 33),
    safe(params.payerStreet, 33),
    safe(params.payerCityPostal, 33),
    amountDigits,
    '',
    '',
    safe(params.purposeCode || 'GDSV', 4),
    safe(params.purpose, 42),
    dueFormatted,
    normalizeIban(params.recipientIban),
    safe(params.recipientReference.replace(/\s+/g, ''), 26),
    safe(params.recipientName, 33),
    safe(params.recipientStreet, 33),
    safe(params.recipientCityPostal, 33),
  ];

  const body = lines.join('\n') + '\n';
  const checksum = String(body.length).padStart(3, '0');
  return body + checksum + '\n';
}
