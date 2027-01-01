import { describe, expect, it } from 'vitest';
import { addDaysKey, dateKey } from '../src/lib/time';
import { validateReservationDraft } from '../src/lib/reservationValidation';

const tables = [
  { id: 't1', number: 'M1', capacity: 4 },
  { id: 't2', number: 'M2', capacity: 8 },
  { id: 't3', number: 'M3', capacity: 12 },
  { id: 't4', number: 'M4', capacity: 2 },
  { id: 't5', number: 'M5', capacity: 1 },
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
    expect(result.errors.table).not.toContain('ponesilni');
  });

  it('shows the table number when the party exceeds table capacity', () => {
    const result = validateReservationDraft({ ...base, partySize: 8, tableId: 't1' });
    expect(result.ok).toBe(false);
    expect(result.errors.table).toContain('Miza M1');
    expect(result.errors.table).toContain('4 mest');
  });

  it('uses the correct person form for small and medium parties', () => {
    const two = validateReservationDraft({ ...base, partySize: 2, tableId: 't5' });
    expect(two.ok).toBe(false);
    expect(two.errors.table).toContain('2 osebi');

    const three = validateReservationDraft({ ...base, partySize: 3, tableId: 't4' });
    expect(three.ok).toBe(false);
    expect(three.errors.table).toContain('3 osebe');
  });

  it('uses correct Slovenian grammar for short names and large parties without a table', () => {
    const shortName = validateReservationDraft({ ...base, guestName: 'A' });
    expect(shortName.ok).toBe(false);
    expect(shortName.errors.name).toContain('2 znaka');

    const largeParty = validateReservationDraft({ ...base, partySize: 8, tableId: '' });
    expect(largeParty.ok).toBe(false);
    expect(largeParty.errors.table).toContain('8 osebah');
  });

  it('wraps overlap end time past midnight and uses correct fallback guest text', () => {
    const result = validateReservationDraft({
      ...base,
      time: '23:45',
      durationMin: 60,
      existingReservations: [
        {
          id: 'res-1',
          date: base.date,
          time: '23:30',
          durationMin: 90,
          tableId: 't1',
          status: 'confirmed',
        },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.table).toContain('drugega gosta');
    expect(result.errors.table).toContain('do 01:00.');
  });

  it('accepts a valid reservation with a suitable table', () => {
    const result = validateReservationDraft(base);
    expect(result.ok).toBe(true);
  });
});