import { describe, expect, it } from 'vitest';
import { customRangeError } from '../src/lib/reportRange';

describe('custom report range', () => {
  it('blocks a future end date', () => {
    expect(customRangeError('2026-12-01', '2026-12-31', '2026-12-24')).toContain('konca');
  });

  it('blocks a future start date', () => {
    expect(customRangeError('2027-01-01', '2027-01-02', '2026-12-24')).toContain('začetka');
  });

  it('blocks an inverted range', () => {
    expect(customRangeError('2026-12-20', '2026-12-10', '2026-12-24')).toContain('Začetni');
  });

  it('accepts today as the end date', () => {
    expect(customRangeError('2026-12-18', '2026-12-24', '2026-12-24')).toBe('');
  });

  it('rejects the year 0024 even when the range otherwise looks valid', () => {
    expect(customRangeError('0024-12-24', '2026-12-24', '2026-12-24')).toContain('pre-star');
  });
});