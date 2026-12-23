import { AttendanceRecord } from '../types';

/**
 * Calculates how many hours between two ISO date-times fall into the Slovenian night window (22:00 - 06:00).
 */
export function calculateNightHours(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (end <= start) return 0;

  let nightMs = 0;
  // Step by 5-minute increments for exact granularity across midnight boundaries
  const stepMs = 5 * 60 * 1000;
  for (let t = start; t < end; t += stepMs) {
    const cur = new Date(t);
    const hour = cur.getHours();
    // Night is between 22:00 (10 PM) and 06:00 (6 AM)
    if (hour >= 22 || hour < 6) {
      nightMs += Math.min(stepMs, end - t);
    }
  }

  return Number((nightMs / (1000 * 3600)).toFixed(2));
}

/**
 * Checks whether the date is a Sunday
 */
export function isSunday(iso: string): boolean {
  return new Date(iso).getDay() === 0;
}

/**
 * Computes official ZEPDSV-A totals for an attendance record.
 */
export function computeAttendanceTotals(
  clockInIso: string,
  clockOutIso: string | null,
  breakMinutes: number = 0
): {
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  nightHours: number;
  sundayHours: number;
} {
  const endIso = clockOutIso || new Date().toISOString();
  const start = new Date(clockInIso).getTime();
  const end = new Date(endIso).getTime();

  if (end <= start) {
    return { totalHours: 0, regularHours: 0, overtimeHours: 0, nightHours: 0, sundayHours: 0 };
  }

  const grossHours = (end - start) / (1000 * 3600);
  const netHours = Math.max(0, grossHours - breakMinutes / 60);

  const regularHours = Number(Math.min(8, netHours).toFixed(2));
  const overtimeHours = Number(Math.max(0, netHours - 8).toFixed(2));
  const nightHours = calculateNightHours(clockInIso, endIso);
  const sundayHours = isSunday(clockInIso) ? Number(netHours.toFixed(2)) : 0;

  return {
    totalHours: Number(netHours.toFixed(2)),
    regularHours,
    overtimeHours,
    nightHours,
    sundayHours,
  };
}

/**
 * Formats hours into friendly Slovenian notation (e.g. 7 h 45 min)
 */
export function formatHoursFriendly(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0 h';
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 0) return `${h} h`;
  if (h === 0) return `${m} min`;
  return `${h} h ${m} min`;
}

/**
 * State labels in Slovenian
 */
export const ATTENDANCE_STATE_LABELS: Record<AttendanceRecord['state'], string> = {
  present: 'Prisoten na delu',
  on_break: 'Na malici / odmoru',
  on_business_trip: 'Službeni izhod',
  completed: 'Zaključeno (odhod)',
};

export const ATTENDANCE_STATE_COLORS: Record<AttendanceRecord['state'], { bg: string; text: string; dot: string }> = {
  present: { bg: '#EAF5EE', text: '#256044', dot: '#256044' },
  on_break: { bg: '#FFF2D1', text: '#825400', dot: '#825400' },
  on_business_trip: { bg: '#EDF3E4', text: '#3D580B', dot: '#3D580B' },
  completed: { bg: '#F7F6F3', text: '#63635D', dot: '#9E9E98' },
};
