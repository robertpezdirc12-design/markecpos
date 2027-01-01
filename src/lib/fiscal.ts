import {
  FiscalCountry,
  Operator,
  Order,
  RestaurantSettings,
} from '../types';
import { buildDemoFiscalCodes } from './totals';

export interface FiscalCountryPreset {
  country: FiscalCountry;
  label: string;
  shortLabel: string;
  authority: string;
  taxLabel: string;
  taxRatePercent: number;
  taxRateReducedPercent: number;
  taxIdLabel: string;
  taxIdPlaceholder: string;
  operatorTaxLabel: string;
  operatorTaxPlaceholder: string;
  code1Label: string;
  code2Label: string;
  premisePlaceholder: string;
  devicePlaceholder: string;
  receiptPrefix: string;
  offlineDeadlineLabel: string;
  verifyAppName: string;
}

export const FISCAL_COUNTRY_PRESETS: Record<FiscalCountry, FiscalCountryPreset> = {
  SI: {
    country: 'SI',
    label: 'Slovenija (FURS · ZDavPR)',
    shortLabel: 'SI · FURS',
    authority: 'FURS',
    taxLabel: 'DDV',
    taxRatePercent: 22,
    taxRateReducedPercent: 9.5,
    taxIdLabel: 'ID za DDV / Davčna št.',
    taxIdPlaceholder: 'SI48291037',
    operatorTaxLabel: 'Davčna št. operaterja',
    operatorTaxPlaceholder: '12345678',
    code1Label: 'ZOI',
    code2Label: 'EOR',
    premisePlaceholder: 'PROSTOR-1',
    devicePlaceholder: 'BLAG-1',
    receiptPrefix: 'RAC-',
    offlineDeadlineLabel: '2 delovna dneva',
    verifyAppName: 'Preveri račun (FURS)',
  },
  HR: {
    country: 'HR',
    label: 'Hrvaška (Porezna uprava · Fiskalizacija 1.0/2.0)',
    shortLabel: 'HR · CIS',
    authority: 'Porezna uprava (CIS)',
    taxLabel: 'PDV',
    taxRatePercent: 25,
    taxRateReducedPercent: 13,
    taxIdLabel: 'OIB podjetja',
    taxIdPlaceholder: '12345678901',
    operatorTaxLabel: 'OIB operaterja',
    operatorTaxPlaceholder: '12345678901',
    code1Label: 'ZKI',
    code2Label: 'JIR',
    premisePlaceholder: 'POSL1',
    devicePlaceholder: '1',
    receiptPrefix: 'RAC-',
    offlineDeadlineLabel: '48 ur',
    verifyAppName: 'Porezna uprava (porezna.gov.hr)',
  },
};

export function getFiscalCountry(settings: Pick<RestaurantSettings, 'fiscalCountry'>): FiscalCountry {
  return settings.fiscalCountry === 'HR' ? 'HR' : 'SI';
}

export function getFiscalPreset(settings: Pick<RestaurantSettings, 'fiscalCountry'>): FiscalCountryPreset {
  return FISCAL_COUNTRY_PRESETS[getFiscalCountry(settings)];
}

/**
 * Preveri kontrolno števko slovenske davčne številke (FURS modul 11, uteži 8..2).
 * Vrne false za neveljavno dolžino, ostanek 0 (nemogoča kontrolna števka 11) ali neujemanje.
 */
export function hasValidSiTaxIdCheckDigit(raw: string): boolean {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  const digits = cleaned.startsWith('SI') ? cleaned.slice(2) : cleaned;
  if (!/^\d{8}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i += 1) {
    sum += Number(digits[i]) * (8 - i);
  }
  const rem = sum % 11;
  if (rem === 0) return false;
  const expected = rem === 1 ? 0 : 11 - rem;
  return Number(digits[7]) === expected;
}

/**
 * Validacija davčne številke (SI: 8 števk z neobvezno predpono SI)
 * ali hrvaškega OIB (11 števk + ISO 7064 mod 11,10 kontrolna števka).
 */
export function validateTaxId(
  country: FiscalCountry,
  raw: string
): { valid: boolean; normalized: string; message: string } {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) {
    return {
      valid: false,
      normalized: '',
      message: country === 'HR' ? 'OIB je obvezen za fiskalizacijo.' : 'Davčna številka je obvezna za fiskalizacijo.',
    };
  }

  if (country === 'SI') {
    const digits = cleaned.startsWith('SI') ? cleaned.slice(2) : cleaned;
    if (!/^\d{8}$/.test(digits)) {
      return {
        valid: false,
        normalized: cleaned,
        message: 'Slovenska davčna številka mora imeti 8 števk (npr. SI48291037 ali 48291037).',
      };
    }
    return { valid: true, normalized: cleaned, message: 'Veljavna oblika SI davčne številke.' };
  }

  // HR OIB validation (11 digits, ISO 7064 mod 11, 10)
  const digits = cleaned.startsWith('HR') ? cleaned.slice(2) : cleaned;
  if (!/^\d{11}$/.test(digits)) {
    return {
      valid: false,
      normalized: cleaned,
      message: 'Hrvaški OIB mora vsebovati natanko 11 števk.',
    };
  }
  let a = 10;
  for (let i = 0; i < 10; i++) {
    a = (a + Number(digits[i])) % 10;
    if (a === 0) a = 10;
    a = (a * 2) % 11;
  }
  let kontrolni = 11 - a;
  if (kontrolni === 10) kontrolni = 0;
  if (kontrolni !== Number(digits[10])) {
    return {
      valid: false,
      normalized: digits,
      message: 'Kontrolna števka OIB (ISO 7064) se ne ujema.',
    };
  }
  return { valid: true, normalized: digits, message: 'Veljaven hrvaški OIB (kontrolna števka OK).' };
}

/**
 * Formatira številko računa po lokalni zakonodaji:
 * - SI: PROSTOR-NAPRAVA-ŠTEVILKA
 * - HR: ŠTEVILKA/PROSTOR/NAPRAVA
 */
export function formatCountryFiscalNumber(
  orderNumber: string,
  settings: Pick<RestaurantSettings, 'businessPremiseId' | 'deviceId' | 'fiscalCountry'>
): string {
  const country = getFiscalCountry(settings);
  const premise = (settings.businessPremiseId || (country === 'HR' ? 'POSL1' : 'PROSTOR-1')).trim();
  const device = (settings.deviceId || (country === 'HR' ? '1' : 'BLAG-1')).trim();
  const numPart = orderNumber.replace(/^(RAC|ST|OSNUTEK)-/, '').replace(/^[A-Z]+-/, '');

  if (country === 'HR') {
    return `${numPart}/${premise}/${device}`;
  }
  return `${premise}-${device}-${numPart}`;
}

/** Pretvori 32-mestni hex ZOI v decimalno število dolžine 39 znakov (za SI QR kodo). */
function hexToDecimal39(hex: string): string {
  const clean = hex.replace(/[^a-fA-F0-9]/g, '').slice(0, 32) || '0';
  try {
    return BigInt(`0x${clean}`).toString(10).padStart(39, '0').slice(-39);
  } catch {
    return '0'.repeat(39);
  }
}

/** Formatira datum/čas kot YYMMDDHHMMSS (FURS QR format). */
function formatFursQrTimestamp(iso: string): string {
  const parsed = new Date(iso);
  const d = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${yy}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Formatira datum/čas kot YYYYMMDD_HHMM (HR Porezna QR format). */
function formatHrQrTimestamp(iso: string): string {
  const parsed = new Date(iso);
  const d = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** Izračuna kontrolno števko (vsota števk mod 10) za 60-mestni SI FURS QR niz. */
function computeFursCheckDigit(digits59: string): string {
  let sum = 0;
  for (let i = 0; i < digits59.length; i++) {
    const code = digits59.charCodeAt(i) - 48;
    if (code >= 0 && code <= 9) sum += code;
  }
  return String(sum % 10);
}

/**
 * Sestavi strukturirano vsebino kontrolne QR kode za:
 * - SI (FURS ZDavPR): 60-mestni zapis (39 ZOI dec + 8 davčna št. + 12 YYMMDDHHMMSS + 1 kontrolna)
 * - HR (Porezna uprava): https://porezna.gov.hr/rn?jir=...&datv=...&izn=...
 */
export function buildFiscalQrPayload(params: {
  country: FiscalCountry;
  zoi: string;
  eor: string;
  taxId: string;
  issuedAtIso: string;
  totalDueCents: number;
}): string {
  if (params.country === 'HR') {
    const datv = formatHrQrTimestamp(params.issuedAtIso);
    const izn = (params.totalDueCents / 100).toFixed(2);
    const jirParam = encodeURIComponent(params.eor || params.zoi);
    return `https://porezna.gov.hr/rn?jir=${jirParam}&datv=${datv}&izn=${izn}`;
  }

  const zoiDec = hexToDecimal39(params.zoi);
  const taxDigits = params.taxId.replace(/\D/g, '').padStart(8, '0').slice(-8);
  const ts = formatFursQrTimestamp(params.issuedAtIso);
  const base59 = `${zoiDec}${taxDigits}${ts}`.slice(0, 59).padEnd(59, '0');
  const check = computeFursCheckDigit(base59);
  return `${base59}${check}`;
}

export function resolveOrderPaymentCode(order: Order): 'G' | 'K' | 'T' | 'O' {
  if (!order.payments || order.payments.length === 0) return 'G';
  const hasCash = order.payments.some((p) => p.method === 'cash');
  const hasCard = order.payments.some((p) => p.method === 'card_demo');
  if (hasCash && !hasCard) return 'G';
  if (hasCard && !hasCash) return 'K';
  return 'O';
}

export function isOrderFiscalLocked(order: Order): boolean {
  if (order.immutableLocked) return true;
  if (order.fiscalStatus === 'fiscalized') return true;
  if (order.serviceStatus === 'closed' && Boolean(order.zoi)) return true;
  return false;
}

export type FiscalReceiptPresentation =
  | 'final'
  | 'provisional'
  | 'failed'
  | 'demo'
  | 'not_required';

/**
 * Določi, ali je račun končni davčni račun ali le predodpis/demo.
 * Končni račun velja le, če je fiskaliziran v živo in ima EOR.
 */
export function getFiscalReceiptPresentation(order: Order): FiscalReceiptPresentation {
  if (order.fiscalStatus === 'not_required') return 'not_required';
  if (order.fiscalStatus === 'failed') return 'failed';
  if (order.fiscalStatus === 'pending_sync') return 'provisional';
  if (order.fiscalMode === 'offline_queued') return 'provisional';

  const isLive =
    order.fiscalMode === 'live' || (order.fiscalMode == null && Boolean(order.eor));
  if (order.fiscalStatus === 'fiscalized' && order.eor && isLive) return 'final';
  if (order.fiscalMode === 'demo') return 'demo';

  return 'provisional';
}

/**
 * Ustvari vezan storno račun / dobropis z negativnimi zneski brez spreminjanja
 * ali brisanja izvornega potrjenega računa.
 */
export function buildStornoCreditNoteOrder(
  original: Order,
  settings: RestaurantSettings,
  operator: Operator,
  reason: string,
  approvedBy?: string | null
): Order {
  const nowIso = new Date().toISOString();
  const country = getFiscalCountry(settings);
  const nextNum = settings.nextReceiptNumber;
  const orderNumber = `ST-${nextNum}`;
  const fullFiscalNumber = formatCountryFiscalNumber(orderNumber, settings);
  const codes = buildDemoFiscalCodes(fullFiscalNumber, nowIso);
  const qrPayload = buildFiscalQrPayload({
    country,
    zoi: codes.zoi,
    eor: settings.fiscalOfflineMode ? '' : codes.eor,
    taxId: settings.receiptTaxId || '',
    issuedAtIso: nowIso,
    totalDueCents: -Math.abs(original.totalDueCents),
  });

  const negatedLines = original.lines
    .filter((l) => !l.voided)
    .map((l) => ({
      ...l,
      id: `stline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      quantity: -Math.abs(l.quantity),
      lineTotalCents: -Math.abs(l.lineTotalCents),
      lineDiscountCents: -Math.abs(l.lineDiscountCents),
      addedAt: nowIso,
      sent: true,
      sentAt: nowIso,
      bumpedAt: nowIso,
    }));

  const refundMethod: 'cash' | 'card_demo' =
    original.payments.some((p) => p.method === 'cash') ? 'cash' : 'card_demo';

  const creditNote: Order = {
    id: `ord-st-${Date.now()}`,
    orderNumber,
    type: original.type,
    tableNumber: original.tableNumber,
    guestCount: original.guestCount,
    customerId: original.customerId,
    customerName: original.customerName,
    operatorId: operator.id,
    operatorName: operator.name,
    operatorTaxId: operator.taxId || '',
    shiftId: original.shiftId,
    serviceStatus: 'closed',
    paymentStatus: 'refunded',
    openedAt: nowIso,
    sentAt: nowIso,
    closedAt: nowIso,
    lines: negatedLines,
    prepNote: '',
    internalNote: `Storno računa ${original.orderNumber}: ${reason}`,
    orderDiscounts: [],
    subtotalCents: -Math.abs(original.subtotalCents),
    lineDiscountCents: -Math.abs(original.lineDiscountCents),
    compCents: -Math.abs(original.compCents),
    happyHourCents: -Math.abs(original.happyHourCents),
    orderDiscountCents: -Math.abs(original.orderDiscountCents),
    discountCents: -Math.abs(original.discountCents),
    serviceChargeCents: -Math.abs(original.serviceChargeCents),
    taxCents: -Math.abs(original.taxCents),
    taxReducedBaseCents: -Math.abs(original.taxReducedBaseCents ?? 0),
    taxReducedCents: -Math.abs(original.taxReducedCents ?? 0),
    taxStandardBaseCents: -Math.abs(original.taxStandardBaseCents ?? 0),
    taxStandardCents: -Math.abs(original.taxStandardCents ?? 0),
    totalDueCents: -Math.abs(original.totalDueCents),
    amountPaidCents: 0,
    refundedAmountCents: Math.abs(original.totalDueCents),
    payments: [],
    refunds: [
      {
        id: `ref-st-${Date.now()}`,
        timestamp: nowIso,
        shiftId: original.shiftId,
        amountCents: Math.abs(original.totalDueCents),
        method: refundMethod,
        reason: `Storno računa ${original.orderNumber}: ${reason}`,
        operatorId: operator.id,
        operatorName: operator.name,
      },
    ],
    timeline: [
      {
        timestamp: nowIso,
        description: `Izdan vezani storno račun / dobropis za ${original.orderNumber} (${reason})${approvedBy && approvedBy !== operator.name ? ` · odobril vodja ${approvedBy}` : ''}`,
        operatorName: operator.name,
      },
    ],
    reservationId: null,
    documentType: 'credit_note',
    originalOrderId: original.id,
    originalOrderNumber: original.fiscalReceiptNumber || original.orderNumber,
    originalZoi: original.zoi || null,
    originalEor: original.eor || null,
    fiscalCountry: country,
    fiscalReceiptNumber: fullFiscalNumber,
    fiscalStatus: settings.fiscalOfflineMode ? 'pending_sync' : 'fiscalized',
    fiscalMode: settings.fiscalOfflineMode ? 'offline_queued' : 'demo',
    fiscalSubmittedAt: settings.fiscalOfflineMode ? null : nowIso,
    fiscalRetryCount: 0,
    fiscalQrPayload: qrPayload,
    zoi: codes.zoi,
    eor: settings.fiscalOfflineMode ? '' : codes.eor,
    paymentCode: resolveOrderPaymentCode(original),
    immutableLocked: true,
  };

  return creditNote;
}
