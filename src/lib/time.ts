export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getTime());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function addDaysKey(key: string, days: number): string {
  return dateKey(addDays(parseDateKey(key), days));
}

export function minutesBetween(aIso: string, bIso: string): number {
  const a = new Date(aIso).getTime();
  const b = new Date(bIso).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 60000);
}

export function formatClock(d: Date | string): string {
  const dt = typeof d === 'string' ? new Date(d) : d;
  if (!Number.isFinite(dt.getTime())) return '—';
  return dt.toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateShort(d: Date | string): string {
  const dt = typeof d === 'string' ? parseDateKey(d) : d;
  if (!Number.isFinite(dt.getTime())) return '—';
  return dt.toLocaleDateString('sl-SI', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatMonthDay(d: Date | string): string {
  const dt = typeof d === 'string' ? parseDateKey(d) : d;
  if (!Number.isFinite(dt.getTime())) return '—';
  return dt.toLocaleDateString('sl-SI', { day: 'numeric', month: 'short' });
}

export function formatDateKeySl(key: string): string {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return key || '—';
  const dt = parseDateKey(key);
  if (!Number.isFinite(dt.getTime())) return key;
  return dt.toLocaleDateString('sl-SI');
}

export function formatElapsed(ms: number): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatHHMM(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(2026, 0, 1, h || 0, m || 0, 0, 0);
  return d.toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' });
}

export function formatHourLabel(hour24: number): string {
  if (!Number.isFinite(hour24)) return '00:00';
  const h = ((Math.trunc(hour24) % 24) + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}

export function daysSince2025(key: string): number {
  const base = Date.UTC(2025, 0, 1);
  const [y, m, d] = key.split('-').map(Number);
  if (!Number.isFinite(y)) return 0;
  const target = Date.UTC(y, (m || 1) - 1, d || 1);
  return Math.round((target - base) / 86400000);
}

