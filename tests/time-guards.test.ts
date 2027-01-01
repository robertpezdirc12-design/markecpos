import { describe, expect, it } from 'vitest';
import {
  daysSince2025,
  formatClock,
  formatDateKeySl,
  formatDateShort,
  formatElapsed,
  formatHourLabel,
  formatMonthDay,
  minutesBetween,
} from '../src/lib/time';

describe('time helpers invalid-input guards', () => {
  it('returns clean fallbacks instead of Invalid Date or NaN', () => {
    expect(minutesBetween('bad', '2026-01-01T10:00:00.000Z')).toBe(0);
    expect(formatClock('bad-date')).toBe('—');
    expect(formatDateShort('bad-date')).toBe('—');
    expect(formatMonthDay('bad-date')).toBe('—');
    expect(formatElapsed(Number.NaN)).toBe('00:00');
    expect(formatHourLabel(Number.NaN)).toBe('00:00');
    expect(daysSince2025('bad')).toBe(0);
    expect(formatDateKeySl('')).toBe('—');
    expect(formatDateKeySl('invalid')).toBe('invalid');
    expect(formatDateKeySl('2026-05-09')).toBe(new Date(2026, 4, 9).toLocaleDateString('sl-SI'));
  });
});
