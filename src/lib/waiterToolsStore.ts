// Orodja za natakarje po vzoru Microgramm Advantik — Orderman Max (poglavja 4.3, 4.8, 4.10, 4.16–4.18)

const PARTY_NOTES_KEY = 'markecpos_office_order_party_notes_v1';
const TRANSFERS_KEY = 'markecpos_office_order_transfers_v1';
const QUICK_NOTES_KEY = 'markecpos_office_quick_item_notes_v1';

export interface PendingOrderTransfer {
  orderId: string;
  fromOperatorId: string;
  fromOperatorName: string;
  toOperatorId: string;
  toOperatorName: string;
  requestedAt: string;
}

export const DEFAULT_QUICK_ITEM_NOTES: string[] = [
  'Brez ledu',
  'Z ledom in limono',
  'Srednje pečeno',
  'Dobro zapečeno',
  'Brez čebule',
  'Omaka posebej',
  'Brez glutena',
  'Najprej pijača',
  'Skupaj na mizo',
  'Za s seboj',
];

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

// === OPOMBA NAROČILA / DRUŽBE (Orderman 4.10) ===
export function loadOrderPartyNotes(): Record<string, string> {
  const parsed = readJson<unknown>(PARTY_NOTES_KEY, {});
  return isPlainObject(parsed) ? (parsed as Record<string, string>) : {};
}

export function getOrderPartyNote(orderId?: string | null): string {
  if (!orderId) return '';
  return loadOrderPartyNotes()[orderId] || '';
}

export function setOrderPartyNote(orderId: string, note: string): Record<string, string> {
  const map = loadOrderPartyNotes();
  const clean = note.trim();
  if (clean) {
    map[orderId] = clean;
  } else {
    delete map[orderId];
  }
  writeJson(PARTY_NOTES_KEY, map);
  return map;
}

// === PRENOS NAROČILA DRUGEMU NATAKARJU (Orderman 4.16–4.18) ===
export function loadOrderTransfers(): Record<string, PendingOrderTransfer> {
  const parsed = readJson<unknown>(TRANSFERS_KEY, {});
  return isPlainObject(parsed) ? (parsed as Record<string, PendingOrderTransfer>) : {};
}

export function requestOrderTransfer(
  transfer: Omit<PendingOrderTransfer, 'requestedAt'>
): Record<string, PendingOrderTransfer> {
  const map = loadOrderTransfers();
  map[transfer.orderId] = {
    ...transfer,
    requestedAt: new Date().toISOString(),
  };
  writeJson(TRANSFERS_KEY, map);
  return map;
}

export function clearOrderTransfer(orderId: string): Record<string, PendingOrderTransfer> {
  const map = loadOrderTransfers();
  delete map[orderId];
  writeJson(TRANSFERS_KEY, map);
  return map;
}

// === PREDVPISANE HITRE OPOMBE K POSTAVKI (Orderman 4.8) ===
export function loadQuickItemNotes(): string[] {
  const saved = readJson<string[] | null>(QUICK_NOTES_KEY, null);
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return DEFAULT_QUICK_ITEM_NOTES;
}

export function saveQuickItemNotes(notes: string[]): string[] {
  const cleaned = notes.map((n) => n.trim()).filter(Boolean);
  writeJson(QUICK_NOTES_KEY, cleaned);
  return cleaned;
}
