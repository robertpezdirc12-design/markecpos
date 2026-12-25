import { describe, expect, it } from 'vitest';
import { addDaysKey, dateKey } from '../src/lib/time';
import { validateReservationDraft } from '../src/lib/reservationValidation';

const tables = [
  { id: 't1', capacity: 4 },
  { id: 't2', capacity: 8 },
  { id: 't3', capacity: 12 },
];

const base = {
  guestName: 'Janez Novak',
  phone: '041123456',
  partySize: 4,
  date: addDaysKey(dateKey(new Date()), 1),
  time: '19:00',
  durationMin: 90,
  tableId: 't1',
  tables,
  existingReservations: [],
  editingId: null,
  today: dateKey(new Date()),
};

describe('reservation validation', () => {
  it('blocks a past reservation', () => {
    const result = validateReservationDraft({
      ...base,
      date: addDaysKey(dateKey(new Date()), -1),
    });
    expect(result.ok).toBe(false);
    expect(result.errors.date).toContain('preteklosti');
  });

  it('rejects an invalid phone', () => {
    const result = validateReservationDraft({ ...base, phone: 'abc' });
    expect(result.ok).toBe(false);
    expect(result.errors.phone).toContain('telefonsko');
  });

  it('requires a table for a large group', () => {
    const result = validateReservationDraft({ ...base, partySize: 12, tableId: '' });
    expect(result.ok).toBe(false);
    expect(result.errors.table).toContain('potrebna miza');
  });

  it('accepts a valid reservation with a suitable table', () => {
    const result = validateReservationDraft(base);
    expect(result.ok).toBe(true);
  });
});