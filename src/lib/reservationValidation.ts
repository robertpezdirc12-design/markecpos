import { dateKey, parseHHMM } from './time';
import { pluralPeople } from './plural';

export interface ReservationTableInput {
  id: string;
  number: string | number;
  capacity: number;
}

export interface ReservationDraftInput {
  guestName: string;
  phone: string;
  partySize: number;
  date: string;
  time: string;
  durationMin: number;
  tableId: string;
  tables: ReservationTableInput[];
  existingReservations: Array<{
    id: string;
    date: string;
    time: string;
    durationMin: number;
    tableId: string | null;
    status?: string;
    guestName?: string;
  }>;
  editingId?: string | null;
  today?: string;
}

export type ReservationValidationErrors = {
  name?: string;
  phone?: string;
  date?: string;
  time?: string;
  party?: string;
  table?: string;
};

const MIN_PARTY = 1;
const MAX_PARTY = 12;
const MAX_ADVANCE_DAYS = 30;
const LARGE_PARTY_THRESHOLD = 8;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

export function normalizePhone(value: string): string {
  return value.replace(/\D/g, '');
}

export function requiresTableForParty(partySize: number): boolean {
  return partySize >= LARGE_PARTY_THRESHOLD;
}

function formatEnd(time: string, durationMin: number): string {
  const total = parseHHMM(time) + durationMin;
  const hh = ((Math.floor(total / 60) % 24) + 24) % 24;
  const mm = ((Math.trunc(total) % 60) + 60) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function validateReservationDraft(input: ReservationDraftInput): {
  ok: boolean;
  errors: ReservationValidationErrors;
  message?: string;
} {
  const errors: ReservationValidationErrors = {};
  const today = input.today ?? dateKey(new Date());

  if (!input.guestName.trim()) errors.name = 'Vnesite ime gosta.';
  else if (input.guestName.trim().length < 2) errors.name = 'Ime mora imeti vsaj 2 znaka.';

  if (!input.phone.trim()) errors.phone = 'Vnesite telefonsko številko.';
  else if (!isValidPhone(input.phone)) errors.phone = 'Vnesite veljavno telefonsko številko (8–15 številk).';

  if (!DATE_RE.test(input.date) || !TIME_RE.test(input.time)) {
    errors.date = 'Vnesite veljaven datum in uro.';
  } else {
    const date = new Date(`${input.date}T00:00:00`);
    const farFuture = dateKey(new Date(Date.now() + MAX_ADVANCE_DAYS * 86_400_000));
    if (Number.isNaN(date.getTime())) {
      errors.date = 'Vnesite veljaven datum.';
    } else if (input.date < today) {
      errors.date = 'Rezervacija v preteklosti ni možna.';
    } else if (input.date > farFuture) {
      errors.date = 'Rezervacija je lahko največ 30 dni naprej.';
    } else {
      const start = new Date(`${input.date}T${input.time}:00`);
      if (Number.isNaN(start.getTime())) errors.time = 'Vnesite veljavno uro.';
      else if (start.getTime() < Date.now()) errors.time = 'Rezervacija v preteklosti ni možna.';
    }
  }

  if (!Number.isInteger(input.partySize) || input.partySize < MIN_PARTY || input.partySize > MAX_PARTY) {
    errors.party = `Število oseb mora biti med ${MIN_PARTY} in ${MAX_PARTY}.`;
  }

  const table = input.tables.find((t) => t.id === input.tableId);
  if (input.tableId && !table) {
    errors.table = 'Izberite veljavno mizo.';
  } else if (table && table.capacity < input.partySize) {
      errors.table = `Miza ${table.number} ima samo ${table.capacity} mest za ${input.partySize} ${pluralPeople(input.partySize)}.`;
    } else if (!input.tableId && requiresTableForParty(input.partySize)) {
      errors.table = `Pri ${input.partySize} osebah je potrebna miza. Izberite ustrezno mizo.`;
    }

  if (!errors.table && input.tableId) {
    const start = parseHHMM(input.time);
    const end = start + input.durationMin;
    const overlap = input.existingReservations.find((r) => {
      if (r.id === input.editingId) return false;
      if (r.status === 'cancelled' || r.status === 'no_show') return false;
      if (r.date !== input.date || r.tableId !== input.tableId) return false;
      const rStart = parseHHMM(r.time);
      const rEnd = rStart + r.durationMin;
      return start < rEnd && end > rStart;
    });
    if (overlap) {
      errors.table = `Miza je že rezervirana za ${overlap.guestName || 'drugega gosta'} od ${overlap.time} do ${formatEnd(overlap.time, overlap.durationMin)}.`;
    }
  }

  const ok = Object.keys(errors).length === 0;
  return { ok, errors, message: ok ? undefined : Object.values(errors)[0] };
}