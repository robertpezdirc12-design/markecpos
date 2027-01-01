import { describe, expect, it } from 'vitest';
import { formatWaitLabel } from '../src/lib/waitlist';

describe('waitlist stale labels', () => {
  const now = new Date('2026-12-25T12:00:00.000Z');

  it('shows normal wait time under an hour', () => {
    const addedAt = new Date(now.getTime() - 10 * 60000).toISOString();
    expect(formatWaitLabel(addedAt, now)).toBe('Čaka 10 min');
  });

  it('labels 61–120 minutes as stale without hiding the real wait', () => {
    const addedAt = new Date(now.getTime() - 75 * 60000).toISOString();
    const label = formatWaitLabel(addedAt, now);
    expect(label).toContain('Čaka 75 min');
    expect(label).toContain('podatek star');
  });

  it('never prints an absurd 991-minute wait as a plain number', () => {
    const addedAt = new Date(now.getTime() - 991 * 60000).toISOString();
    const label = formatWaitLabel(addedAt, now);
    expect(label).not.toContain('991');
    expect(label).toContain('višje kot 120 min');
    expect(label).toContain('podatek star');
  });

  it('handles invalid timestamps without rendering NaN', () => {
    expect(formatWaitLabel('invalid-date', now)).toBe('Čas čakanja ni znan');
  });
});