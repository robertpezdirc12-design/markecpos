import { afterEach, describe, expect, it, vi } from 'vitest';
import { restoreFullBackupJSON } from '../src/lib/backup';
import { formatMinutesFriendly, parseHoursMinutesToMinutes } from '../src/lib/attendance';
import { generateOperatorReportCSV } from '../src/lib/reports';
import { makeOrder } from './fixtures';

describe('Batch 10 backup safety, attendance edge cases, and CSV escaping', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('restoreFullBackupJSON rejects arrays and unsupported versions', () => {
    expect(() => restoreFullBackupJSON('[]')).toThrow(/Neveljavna struktura/);
    expect(() =>
      restoreFullBackupJSON(JSON.stringify({ format: 'markecpos-backup', version: 1, data: [] }))
    ).toThrow(/markecpos/);
    expect(() =>
      restoreFullBackupJSON(
        JSON.stringify({
          format: 'markecpos-backup',
          version: 99,
          data: { markecpos_test: '1' },
        })
      )
    ).toThrow(/Nepodprta različica/);
  });

  it('restoreFullBackupJSON rolls back overwritten keys when storage quota fails', () => {
    window.localStorage.setItem('markecpos_a', 'old-a');
    const origSetItem = Storage.prototype.setItem;
    let calls = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      calls += 1;
      if (calls === 2 && key === 'markecpos_b') {
        throw new Error('QuotaExceededError');
      }
      return origSetItem.call(this, key, value);
    });

    const payload = JSON.stringify({
      format: 'markecpos-backup',
      version: 1,
      data: {
        markecpos_a: 'new-a',
        markecpos_b: 'new-b',
      },
    });

    expect(() => restoreFullBackupJSON(payload)).toThrow(/polna/);
    expect(window.localStorage.getItem('markecpos_a')).toBe('old-a');
    expect(window.localStorage.getItem('markecpos_b')).toBeNull();
  });

  it('formatMinutesFriendly avoids -0 min and formats negative durations cleanly', () => {
    expect(formatMinutesFriendly(-0.2)).toBe('0 min');
    expect(formatMinutesFriendly(-90)).toBe('−1 h 30 min');
    expect(formatMinutesFriendly(120)).toBe('2 h');
  });

  it('parseHoursMinutesToMinutes parses Slovenian comma decimals safely', () => {
    expect(parseHoursMinutesToMinutes('1,5', '15')).toBe(105);
    expect(parseHoursMinutesToMinutes('abc', '')).toBe(0);
  });

  it('generateOperatorReportCSV quotes commas/quotes and neutralizes leading formula characters', () => {
    const order = makeOrder({
      id: 'o1',
      serviceStatus: 'closed',
      closedAt: '2026-05-10T12:00:00.000Z',
      openedAt: '2026-05-10T11:30:00.000Z',
      operatorName: '=SUM(1,2), "Ana"',
      subtotalCents: 1000,
      totalDueCents: 1000,
      amountPaidCents: 1000,
    });
    const csv = generateOperatorReportCSV([order], '2026-05-10', '2026-05-10');
    const lines = csv.split('\n');
    expect(lines[1]).toContain('"\'=SUM(1,2), ""Ana"""');
  });
});
