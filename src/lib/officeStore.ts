// Lokalna pisarniška shramba za razširitve po vzoru Advantik Pisarna.
// Vsi zapisi se shranjujejo pod predpono `markecpos_` in so samodejno vključeni
// v polno varnostno kopijo (src/lib/backup.ts).

import { DeliveryNote, MenuItem } from '../types';
import { foldSearchText } from './search';

export interface VkrEntry {
  id: string;
  vkrSerial: string;
  setNumber: string;
  receiptNumber: string;
  issuedAt: string; // YYYY-MM-DD
  amountCents: number;
  buyerTaxId?: string;
  reason: string;
  fiscalizedAt?: string | null; // YYYY-MM-DD (ZDavPR 10. čl.: 2 del. dneva ob okvari; 11. čl.: do 10. v naslednjem mesecu)
  note?: string;
}

export interface SupplierRecord {
  id: string;
  name: string;
  taxId: string;
  address: string;
  iban: string;
  phone: string;
  email: string;
  paymentDays: number;
  defaultAccount: string; // npr. 4000, 4010, 4020
  notes: string;
  updatedAt: string;
}

export interface ChartAccount {
  code: string;
  name: string;
  kind: 'expense' | 'revenue' | 'asset' | 'liability';
}

export interface QuoteLine {
  id: string;
  menuItemId?: string;
  name: string;
  qty: number;
  unitPriceCents: number;
  taxRate: number; // npr. 9.5 ali 22
}

export interface QuoteDocument {
  id: string;
  docNumber: string;
  kind: 'quote' | 'advance'; // Predračun | Avansni račun
  customerName: string;
  customerTaxId: string;
  customerAddress: string;
  issuedAt: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  status: 'open' | 'sent' | 'converted' | 'cancelled';
  lines: QuoteLine[];
  note: string;
  linkedOrderId?: string | null;
}

export type WriteOffReason = 'kalo' | 'lom' | 'rok' | 'vzorec' | 'drugo';

export interface WriteOffLine {
  menuItemId: string;
  itemName: string;
  qty: number;
  unit: string;
  unitCostCents: number;
  totalCostCents: number;
}

export interface WriteOffDocument {
  id: string;
  docNumber: string;
  date: string; // YYYY-MM-DD
  reason: WriteOffReason;
  operatorName: string;
  note: string;
  lines: WriteOffLine[];
  totalCostCents: number;
  createdAt: string;
}

export interface InventorySheetLine {
  menuItemId: string;
  itemName: string;
  code: string;
  unit: string;
  theoreticalQty: number;
  countedQty: number | null;
  unitCostCents: number;
  tareGrams?: number;
  grossGrams?: number;
  specificGravity?: number;
}

export interface InventorySheet {
  id: string;
  sheetNumber: string;
  date: string; // YYYY-MM-DD
  scope: 'drinks' | 'food' | 'all';
  status: 'draft' | 'posted';
  operatorName: string;
  note: string;
  lines: InventorySheetLine[];
  createdAt: string;
  postedAt?: string | null;
}

export const OFFICE_KEYS = {
  VKR: 'markecpos_office_vkr_v1',
  SUPPLIERS: 'markecpos_office_suppliers_v1',
  ACCOUNTS: 'markecpos_office_accounts_v1',
  ITEM_ACCOUNTS: 'markecpos_office_item_accounts_v1',
  QUOTES: 'markecpos_office_quotes_v1',
  WRITEOFFS: 'markecpos_office_writeoffs_v1',
  INV_SHEETS: 'markecpos_office_inv_sheets_v1',
} as const;

export const DEFAULT_CHART_OF_ACCOUNTS: ChartAccount[] = [
  { code: '4000', name: 'Poraba surovin in materiala — hrana', kind: 'expense' },
  { code: '4010', name: 'Poraba pijač in blaga za nadaljnjo prodajo', kind: 'expense' },
  { code: '4020', name: 'Embalaža, potrošni in čistilni material', kind: 'expense' },
  { code: '4070', name: 'Drugi stroški materiala in drobni inventar', kind: 'expense' },
  { code: '4120', name: 'Stroški storitev in vzdrževanja', kind: 'expense' },
  { code: '1600', name: 'Vstopni DDV (22 % / 9,5 %)', kind: 'asset' },
  { code: '2200', name: 'Obveznosti do dobaviteljev', kind: 'liability' },
  { code: '1200', name: 'Kratkoročne terjatve do kupcev', kind: 'asset' },
  { code: '2600', name: 'Obveznosti za DDV (izdani računi)', kind: 'liability' },
  { code: '7600', name: 'Prihodki od prodaje blaga in pijače', kind: 'revenue' },
  { code: '7620', name: 'Prihodki od gostinskih storitev (hrana)', kind: 'revenue' },
];

export const WRITE_OFF_REASON_LABELS: Record<WriteOffReason, string> = {
  kalo: 'Kalo / izhlapevanje',
  lom: 'Lom / razbitje',
  rok: 'Pretečen rok / pokvarjeno',
  vzorec: 'Vzorec / degustacija',
  drugo: 'Drugo',
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // tiho ignoriraj poln localStorage
  }
}

export function loadVkrEntries(): VkrEntry[] {
  const parsed = readJson<unknown>(OFFICE_KEYS.VKR, []);
  return Array.isArray(parsed) ? (parsed as VkrEntry[]) : [];
}
export function saveVkrEntries(entries: VkrEntry[]): void {
  writeJson(OFFICE_KEYS.VKR, entries);
}

export function loadSuppliers(): SupplierRecord[] {
  const parsed = readJson<unknown>(OFFICE_KEYS.SUPPLIERS, []);
  return Array.isArray(parsed) ? (parsed as SupplierRecord[]) : [];
}
export function saveSuppliers(list: SupplierRecord[]): void {
  writeJson(OFFICE_KEYS.SUPPLIERS, list);
}

export function mergeSuppliersFromDeliveries(
  existing: SupplierRecord[],
  deliveries: DeliveryNote[]
): SupplierRecord[] {
  const byName = new Map(existing.map((s) => [foldSearchText(s.name), s]));
  let changed = false;
  for (const d of deliveries) {
    const key = foldSearchText(d.supplier);
    if (!key || byName.has(key)) continue;
    byName.set(key, {
      id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: d.supplier.trim(),
      taxId: '',
      address: '',
      iban: '',
      phone: '',
      email: '',
      paymentDays: 14,
      defaultAccount: d.scope === 'drinks' ? '4010' : '4000',
      notes: 'Samodejno dodano iz dobavnice',
      updatedAt: new Date().toISOString(),
    });
    changed = true;
  }
  const next = Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name, 'sl'));
  if (changed) saveSuppliers(next);
  return next;
}

export function loadChartOfAccounts(): ChartAccount[] {
  const saved = readJson<unknown>(OFFICE_KEYS.ACCOUNTS, []);
  return Array.isArray(saved) && saved.length > 0
    ? (saved as ChartAccount[])
    : DEFAULT_CHART_OF_ACCOUNTS;
}
export function saveChartOfAccounts(list: ChartAccount[]): void {
  writeJson(OFFICE_KEYS.ACCOUNTS, list);
}

export function loadItemAccountMap(): Record<string, string> {
  const parsed = readJson<unknown>(OFFICE_KEYS.ITEM_ACCOUNTS, {});
  return isPlainObject(parsed) ? (parsed as Record<string, string>) : {};
}
export function saveItemAccountMap(map: Record<string, string>): void {
  writeJson(OFFICE_KEYS.ITEM_ACCOUNTS, map);
}

export function suggestAccountForItem(item: MenuItem | undefined): string {
  if (!item) return '4000';
  const cat = foldSearchText(item.category || '');
  if (
    cat.includes('drink') ||
    cat.includes('pija') ||
    cat.includes('beer') ||
    cat.includes('pivo') ||
    cat.includes('wine') ||
    cat.includes('vino') ||
    cat.includes('coffee') ||
    cat.includes('kava') ||
    cat.includes('alcohol') ||
    cat.includes('alkohol') ||
    cat.includes('cocktail') ||
    cat.includes('koktajl')
  ) {
    return '4010';
  }
  return '4000';
}

export function loadQuotes(): QuoteDocument[] {
  const parsed = readJson<unknown>(OFFICE_KEYS.QUOTES, []);
  return Array.isArray(parsed) ? (parsed as QuoteDocument[]) : [];
}
export function saveQuotes(list: QuoteDocument[]): void {
  writeJson(OFFICE_KEYS.QUOTES, list);
}

export function loadWriteOffs(): WriteOffDocument[] {
  const parsed = readJson<unknown>(OFFICE_KEYS.WRITEOFFS, []);
  return Array.isArray(parsed) ? (parsed as WriteOffDocument[]) : [];
}
export function saveWriteOffs(list: WriteOffDocument[]): void {
  writeJson(OFFICE_KEYS.WRITEOFFS, list);
}

export function loadInventorySheets(): InventorySheet[] {
  const parsed = readJson<unknown>(OFFICE_KEYS.INV_SHEETS, []);
  return Array.isArray(parsed) ? (parsed as InventorySheet[]) : [];
}
export function saveInventorySheets(list: InventorySheet[]): void {
  writeJson(OFFICE_KEYS.INV_SHEETS, list);
}
