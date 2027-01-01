// Lokalna shramba razširjenih nastavitev artiklov in kategorij po vzoru
// Microgramm Advantik 4.0 (navodila za urejanje artiklov, 17. dec. 2020).
// Vsi ključi imajo predpono `markecpos_office_`, zato so samodejno vključeni
// v polno JSON varnostno kopijo / obnovo (src/lib/backup.ts) in ne zahtevajo
// spreminjanja obstoječih varnostnih pravil Firestore.

import { foldSearchText } from './search';
import { dateKey } from './time';

export interface ArticleMeta {
  shortButtonLabel?: string; // Krajši napis na tipki v blagajni (na računu je polno ime)
  buttonColor?: string; // Hex barva tipke (npr. '#3D580B', '#825400', '#AD3030')
  maxDiscountPercent?: number | null; // Maks. dovoljeni popust v % (npr. 0 za cigarete)
  allowDecimalQty?: boolean; // Dovoli decimalno količino (ribe na kg, 0,5 porcije)
  freeHiddenOnReceipt?: boolean; // Brezplačen artikel, ni prikazan na računu (npr. dodaten krožnik)
  priceAtSale?: boolean; // Cena se določa ob prodaji (npr. odprt darilni bon)
  inputVatRate?: 0 | 5 | 9.5 | 22; // Nabavni / vhodni DDV za prevzemnice
  hideInRegisterSales?: boolean; // Skrij v poročilu prodaje po artiklih na blagajni
}

export interface CategoryMeta {
  parentId?: string | null; // Nadrejena skupina (npr. Pizze -> Male / Velike)
  color?: string; // Barva gumba skupine v blagajni
  tempRemoved?: boolean; // Skupina začasno umaknjena iz prodaje
}

export interface PriceHistoryEntry {
  id: string;
  itemId: string;
  itemName: string;
  oldPriceCents: number;
  newPriceCents: number;
  changedAt: string; // ISO
  note?: string;
}

export type QuickShortcutKind = 'item' | 'category' | 'course';

export interface QuickShortcut {
  id: string;
  kind: QuickShortcutKind;
  targetId: string; // itemId | categoryId | '1' | '2' | '3'
  label: string;
  color: string;
  sortOrder: number;
}

export interface GiftVoucherRedemption {
  id: string;
  date: string; // YYYY-MM-DD
  amountCents: number;
  orderNumber?: string;
  note?: string;
}

export interface GiftVoucherRecord {
  id: string;
  code: string;
  issuedAt: string; // YYYY-MM-DD
  initialCents: number;
  redeemedCents: number;
  status: 'active' | 'partially_used' | 'redeemed' | 'cancelled';
  buyerName: string;
  taxRate: 9.5 | 22;
  note: string;
  redemptions: GiftVoucherRedemption[];
}

export const BUTTON_COLOR_SWATCHES: { value: string; label: string }[] = [
  { value: '', label: 'Privzeta' },
  { value: '#3D580B', label: 'Oljčna' },
  { value: '#256044', label: 'Zelena' },
  { value: '#825400', label: 'Jantarna' },
  { value: '#A4502F', label: 'Terakota' },
  { value: '#AD3030', label: 'Rdeča' },
  { value: '#2A4E6E', label: 'Modra' },
  { value: '#5B4B6E', label: 'Slivova' },
  { value: '#282824', label: 'Temna' },
];

export const ARTICLE_OFFICE_KEYS = {
  ITEM_META: 'markecpos_office_article_meta_v1',
  CATEGORY_META: 'markecpos_office_category_meta_v1',
  PRICE_HISTORY: 'markecpos_office_price_history_v1',
  SHORTCUTS: 'markecpos_office_quick_shortcuts_v1',
  VOUCHERS: 'markecpos_office_gift_vouchers_v1',
} as const;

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
    // Tiho prezri poln localStorage
  }
}

export function loadArticleMetaMap(): Record<string, ArticleMeta> {
  return readJson<Record<string, ArticleMeta>>(ARTICLE_OFFICE_KEYS.ITEM_META, {});
}

export function saveArticleMetaMap(map: Record<string, ArticleMeta>): void {
  writeJson(ARTICLE_OFFICE_KEYS.ITEM_META, map);
}

export function setArticleMeta(itemId: string, meta: ArticleMeta): Record<string, ArticleMeta> {
  const current = loadArticleMetaMap();
  const next = { ...current, [itemId]: meta };
  saveArticleMetaMap(next);
  return next;
}

export function loadCategoryMetaMap(): Record<string, CategoryMeta> {
  return readJson<Record<string, CategoryMeta>>(ARTICLE_OFFICE_KEYS.CATEGORY_META, {});
}

export function saveCategoryMetaMap(map: Record<string, CategoryMeta>): void {
  writeJson(ARTICLE_OFFICE_KEYS.CATEGORY_META, map);
}

export function setCategoryMeta(catId: string, meta: CategoryMeta): Record<string, CategoryMeta> {
  const current = loadCategoryMetaMap();
  const next = { ...current, [catId]: meta };
  saveCategoryMetaMap(next);
  return next;
}

export function loadPriceHistory(): PriceHistoryEntry[] {
  return readJson<PriceHistoryEntry[]>(ARTICLE_OFFICE_KEYS.PRICE_HISTORY, []);
}

export function appendPriceHistory(entry: Omit<PriceHistoryEntry, 'id'>): PriceHistoryEntry[] {
  const current = loadPriceHistory();
  const next: PriceHistoryEntry[] = [
    { ...entry, id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    ...current,
  ].slice(0, 500);
  writeJson(ARTICLE_OFFICE_KEYS.PRICE_HISTORY, next);
  return next;
}

export function loadQuickShortcuts(): QuickShortcut[] {
  return readJson<QuickShortcut[]>(ARTICLE_OFFICE_KEYS.SHORTCUTS, []);
}

export function saveQuickShortcuts(list: QuickShortcut[]): void {
  writeJson(
    ARTICLE_OFFICE_KEYS.SHORTCUTS,
    [...list].sort((a, b) => a.sortOrder - b.sortOrder)
  );
}

export function loadGiftVouchers(): GiftVoucherRecord[] {
  return readJson<GiftVoucherRecord[]>(ARTICLE_OFFICE_KEYS.VOUCHERS, []);
}

export function saveGiftVouchers(list: GiftVoucherRecord[]): void {
  writeJson(ARTICLE_OFFICE_KEYS.VOUCHERS, list);
}

export function generateVoucherCode(existingCount: number): string {
  const year = new Date().getFullYear();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BON-${year}-${String(existingCount + 1).padStart(3, '0')}-${rand}`;
}

export function checkArticleNamingWarnings(
  name: string,
  allItems: { id: string; name: string; archived?: boolean }[],
  editingItemId?: string | null
): string[] {
  const warnings: string[] = [];
  const trimmed = name.trim();
  if (!trimmed) return warnings;

  if (/\d+\.\d+/.test(trimmed)) {
    warnings.push(
      'Priporočilo Advantik: v slovenskem nazivu uporabite decimalno vejico namesto pike (npr. »0,33 L« namesto »0.33 L«).'
    );
  }
  if (trimmed.length >= 5 && trimmed === trimmed.toUpperCase() && /[A-ZČŠŽ]/.test(trimmed)) {
    warnings.push(
      'Priporočilo Advantik: pišite z veliko začetnico in malimi črkami (na računu je bolj berljivo in zavzame manj prostora).'
    );
  }
  const foldedTrimmed = foldSearchText(trimmed);
  const dup = allItems.find(
    (m) =>
      !m.archived &&
      m.id !== editingItemId &&
      foldSearchText(m.name) === foldedTrimmed
  );
  if (dup) {
    warnings.push(
      'Pozor: artikel s popolnoma enakim nazivom že obstaja. Zaradi jasnosti na računu uporabite unikaten naziv (npr. dodajte »mala porcija«).'
    );
  }
  return warnings;
}

export function formatQtySl(qty: number): string {
  const rounded = Math.round(qty * 1000) / 1000;
  return String(rounded).replace('.', ',');
}

// === VEČ CENIKOV (Advantik 1.3.7) ===
export interface PriceList {
  id: string;
  name: string;
  active: boolean;
  validFrom: string; // YYYY-MM-DD ali ''
  validTo: string; // YYYY-MM-DD ali ''
  days: number[]; // 0=ned ... 6=sob, [] = vsi dnevi
  startTime: string; // HH:MM ali ''
  endTime: string; // HH:MM ali ''
  prices: Record<string, number>; // menuItemId -> priceCents
  createdAt: string;
}

const PRICE_LISTS_KEY = 'markecpos_office_price_lists_v1';

export function loadPriceLists(): PriceList[] {
  return readJson<PriceList[]>(PRICE_LISTS_KEY, []);
}

export function savePriceLists(list: PriceList[]): void {
  writeJson(PRICE_LISTS_KEY, list);
}

export function isPriceListActiveAt(pl: PriceList, now: Date): boolean {
  if (!pl.active) return false;
  const dateStr = dateKey(now);
  if (pl.validFrom && dateStr < pl.validFrom) return false;
  if (pl.validTo && dateStr > pl.validTo) return false;
  if (pl.days.length > 0 && !pl.days.includes(now.getDay())) return false;
  if (pl.startTime || pl.endTime) {
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (pl.startTime && hhmm < pl.startTime) return false;
    if (pl.endTime && hhmm > pl.endTime) return false;
  }
  return true;
}

export function resolveActivePriceList(lists: PriceList[], now: Date): PriceList | null {
  for (const pl of lists) {
    if (isPriceListActiveAt(pl, now)) return pl;
  }
  return null;
}

export function resolveEffectiveItemPrice(
  itemId: string,
  basePriceCents: number,
  activeList: PriceList | null
): { priceCents: number; fromPriceList: boolean } {
  if (activeList && activeList.prices[itemId] !== undefined) {
    return { priceCents: activeList.prices[itemId], fromPriceList: true };
  }
  return { priceCents: basePriceCents, fromPriceList: false };
}
