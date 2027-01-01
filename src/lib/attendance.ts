import type {
  AbsenceKind,
  AttendanceRecord,
  EmploymentType,
  Operator,
  RestaurantSettings,
  WorkTimeEntry,
  WorkTimeEntryType,
} from '../types';
import { parseDecimalSl } from './totals';

const HOUR_MS = 3600 * 1000;
const MIN_MS = 60 * 1000;

export const DEFAULT_MAX_DAILY_HOURS = 13;
export const DEFAULT_MIN_REST_HOURS = 11;
export const MAX_ANNUAL_OVERTIME_HOURS = 230;

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Polna zaposlitev (8 h)',
  hours_per_day: 'Za določeno število ur dnevno',
  student: 'Študent',
  external: 'Zunanji sodelavec',
};

export const WORK_TIME_CONTROL_LABELS: Record<'none' | 'warn' | 'block', string> = {
  none: 'Brez opozorila',
  warn: 'Opozori zaposlenega',
  block: 'Prepove prihod in izdajo računa',
};

export const WORK_TIME_ENTRY_LABELS: Record<WorkTimeEntryType, string> = {
  vacation_use: 'Koriščenje dopusta',
  absence: 'Odsotnost',
  hours_set: 'Določitev stanja ur',
  hours_correction: 'Korekcija stanja ur',
  vacation_grant: 'Določitev dopusta',
  vacation_offset: 'Pokrivanje minusa ur z dopustom',
  overtime_payout: 'Izplačilo nadur',
};

export const ABSENCE_KIND_LABELS: Record<AbsenceKind, string> = {
  extra_leave: 'Izredni dopust',
  unpaid_leave: 'Neplačan dopust',
  sick_leave: 'Bolniška odsotnost',
  child_care: 'Nega otroka',
  blood_donation: 'Krvodajalstvo',
  other: 'Drugo',
};

export interface EffectiveEmployment {
  employmentType: EmploymentType;
  normHours: number;
  irregularWorkTime: boolean;
  controlMode: 'none' | 'warn' | 'block';
  maxAnnualOvertimeHours: number;
  usesMonthlyBalance: boolean;
}

export function getEffectiveEmployment(op?: Operator | null): EffectiveEmployment {
  const employmentType: EmploymentType = op?.employmentType || 'full_time';
  const rawDaily = Number(op?.dailyHours);
  const validDaily = Number.isFinite(rawDaily) && rawDaily > 0 && rawDaily <= 24 ? rawDaily : null;

  let normHours = 8;
  if (employmentType === 'hours_per_day') normHours = validDaily ?? 4;
  else if (employmentType === 'student' || employmentType === 'external') normHours = validDaily ?? 8;

  const rawMax = Number(op?.maxAnnualOvertimeHours);
  const maxAnnualOvertimeHours =
    Number.isFinite(rawMax) && rawMax > 0
      ? Math.min(MAX_ANNUAL_OVERTIME_HOURS, Math.round(rawMax))
      : 170;

  const controlMode = op?.workTimeControl || 'none';

  return {
    employmentType,
    normHours,
    irregularWorkTime: Boolean(op?.irregularWorkTime),
    controlMode:
      controlMode === 'warn' || controlMode === 'block' ? controlMode : 'none',
    maxAnnualOvertimeHours,
    usesMonthlyBalance: employmentType === 'student' || employmentType === 'external',
  };
}

/**
 * Plačan odmor po pravilu Advantik / ZEPDSV-A:
 * - neenakomeren delovni čas: sorazmerno s časom na delu (8 h = 30 min, 10 h = 38 min, 12 h = 45 min)
 * - enakomeren delovni čas (redna zaposlitev): 30 min na dan
 * - študent / zunanji sodelavec brez neenakomernega časa: 30 min, če dela vsaj 4 h
 */
export function paidBreakEntitlementMinutes(
  grossHours: number,
  irregularWorkTime: boolean,
  employmentType: EmploymentType = 'full_time'
): number {
  if (!Number.isFinite(grossHours) || grossHours <= 0) return 0;
  if (irregularWorkTime) {
    return Math.min(60, Math.max(0, Math.round(grossHours * 3.75)));
  }
  if (grossHours < 4) return 0;
  if (employmentType === 'student' || employmentType === 'external') return 30;
  return 30;
}

export function maxAllowedBreakMinutes(grossHours: number, op?: Operator | null): number {
  const eff = getEffectiveEmployment(op);
  return paidBreakEntitlementMinutes(grossHours, eff.irregularWorkTime, eff.employmentType);
}

// ---------------------------------------------------------------------------
// Slovenski prazniki (za obračun prazničnih ur)
// ---------------------------------------------------------------------------
function easterSundayDate(year: number): { month: number; day: number } {
  // Anonimni gregorijanski algoritem (Meeus/Jones/Butcher)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

const holidayCache = new Map<number, Set<string>>();

export function getSlovenianHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const pad = (n: number) => String(n).padStart(2, '0');
  const key = (m: number, d: number) => `${year}-${pad(m)}-${pad(d)}`;
  const set = new Set<string>([
    key(1, 1),
    key(1, 2),
    key(2, 8),
    key(4, 27),
    key(5, 1),
    key(5, 2),
    key(6, 25),
    key(8, 15),
    key(10, 31),
    key(11, 1),
    key(12, 25),
    key(12, 26),
  ]);
  const easter = easterSundayDate(year);
  const easterDate = new Date(year, easter.month - 1, easter.day);
  set.add(key(easter.month, easter.day));
  const easterMonday = new Date(easterDate.getTime() + 24 * HOUR_MS);
  set.add(key(easterMonday.getMonth() + 1, easterMonday.getDate()));
  holidayCache.set(year, set);
  return set;
}

function localDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export interface PeriodBreakdown {
  nightHours: number;
  sundayHours: number;
  holidayHours: number;
}

/**
 * Razčleni interval [startMs, endMs] po lokalnem času na nočne (22:00-06:00),
 * nedeljske in praznične ure. Pravilno deluje preko polnoči in več dni.
 */
export function computePeriodBreakdown(startMs: number, endMs: number): PeriodBreakdown {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { nightHours: 0, sundayHours: 0, holidayHours: 0 };
  }
  let nightMs = 0;
  let sundayMs = 0;
  let holidayMs = 0;
  let cursor = startMs;
  let guard = 0;
  while (cursor < endMs && guard < 400) {
    guard += 1;
    const d = new Date(cursor);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const segEnd = Math.min(endMs, dayEnd);
    const segStart = cursor;
    const segMs = segEnd - segStart;
    if (segMs > 0) {
      const windows: Array<[number, number]> = [
        [dayStart, dayStart + 6 * HOUR_MS],
        [dayStart + 22 * HOUR_MS, dayStart + 24 * HOUR_MS],
      ];
      for (const [ws, we] of windows) {
        const overlap = Math.min(segEnd, we) - Math.max(segStart, ws);
        if (overlap > 0) nightMs += overlap;
      }
      if (d.getDay() === 0) sundayMs += segMs;
      if (getSlovenianHolidays(d.getFullYear()).has(localDateKey(segStart))) {
        holidayMs += segMs;
      }
    }
    if (segEnd <= cursor) break;
    cursor = segEnd;
  }
  return {
    nightHours: Number((nightMs / HOUR_MS).toFixed(2)),
    sundayHours: Number((sundayMs / HOUR_MS).toFixed(2)),
    holidayHours: Number((holidayMs / HOUR_MS).toFixed(2)),
  };
}

/**
 * Calculates how many hours between two ISO date-times fall into the Slovenian night window (22:00 - 06:00).
 */
export function calculateNightHours(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (end <= start) return 0;
  return computePeriodBreakdown(start, end).nightHours;
}

/**
 * Checks whether the date is a Sunday
 */
export function isSunday(iso: string): boolean {
  return new Date(iso).getDay() === 0;
}

export function isHoliday(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return getSlovenianHolidays(d.getFullYear()).has(localDateKey(d.getTime()));
}

export interface AttendanceTotalsOptions {
  dailyNormHours?: number;
  irregularWorkTime?: boolean;
  employmentType?: EmploymentType;
}

export interface AttendanceTotals {
  grossHours: number;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  nightHours: number;
  sundayHours: number;
  holidayHours: number;
  paidBreakMinutes: number;
}

/**
 * Computes official ZEPDSV-A totals for an attendance record.
 * Break minutes are deducted from gross hours and proportionally from night/sunday/holiday hours.
 */
export function computeAttendanceTotals(
  clockInIso: string,
  clockOutIso: string | null,
  breakMinutes: number = 0,
  options?: AttendanceTotalsOptions
): AttendanceTotals {
  const endIso = clockOutIso || new Date().toISOString();
  const start = new Date(clockInIso).getTime();
  const end = new Date(endIso).getTime();
  const norm = options?.dailyNormHours && options.dailyNormHours > 0 ? options.dailyNormHours : 8;

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    const entitlement = paidBreakEntitlementMinutes(
      0,
      Boolean(options?.irregularWorkTime),
      options?.employmentType || 'full_time'
    );
    return {
      grossHours: 0,
      totalHours: 0,
      regularHours: 0,
      overtimeHours: 0,
      nightHours: 0,
      sundayHours: 0,
      holidayHours: 0,
      paidBreakMinutes: entitlement,
    };
  }

  const grossHours = (end - start) / HOUR_MS;
  const safeBreakMin = Math.max(0, Number(breakMinutes) || 0);
  const netHours = Math.max(0, grossHours - safeBreakMin / 60);
  const ratio = grossHours > 0 ? Math.min(1, netHours / grossHours) : 0;

  const regularHours = Number(Math.min(norm, netHours).toFixed(2));
  const overtimeHours = Number(Math.max(0, netHours - norm).toFixed(2));
  const breakdown = computePeriodBreakdown(start, end);
  const paidBreakMinutes = paidBreakEntitlementMinutes(
    grossHours,
    Boolean(options?.irregularWorkTime),
    options?.employmentType || 'full_time'
  );

  return {
    grossHours: Number(grossHours.toFixed(2)),
    totalHours: Number(netHours.toFixed(2)),
    regularHours,
    overtimeHours,
    nightHours: Number((breakdown.nightHours * ratio).toFixed(2)),
    sundayHours: Number((breakdown.sundayHours * ratio).toFixed(2)),
    holidayHours: Number((breakdown.holidayHours * ratio).toFixed(2)),
    paidBreakMinutes,
  };
}

export function computeRecordTotalsForOperator(
  record: AttendanceRecord,
  op: Operator | undefined | null,
  endIsoOverride?: string | null
): AttendanceTotals {
  const eff = getEffectiveEmployment(op);
  return computeAttendanceTotals(
    record.clockIn,
    endIsoOverride !== undefined ? endIsoOverride : record.clockOut,
    record.breakMinutes,
    {
      dailyNormHours: eff.normHours,
      irregularWorkTime: eff.irregularWorkTime,
      employmentType: eff.employmentType,
    }
  );
}

// ---------------------------------------------------------------------------
// Kontrola delovnega časa (13 h dnevno, 11 h počitka)
// ---------------------------------------------------------------------------
export interface WorkTimeViolation {
  code: 'daily_limit' | 'rest';
  message: string;
}

export interface WorkTimeEvaluation {
  violations: WorkTimeViolation[];
  blocked: boolean;
  warning: boolean;
  controlMode: 'none' | 'warn' | 'block';
  todayHours: number;
  dailyLimitHours: number;
  lastRestHours: number | null;
  minRestHours: number;
}

export function getDailyLimitHours(op: Operator | undefined | null, settings?: RestaurantSettings): number {
  const eff = getEffectiveEmployment(op);
  const maxDaily = Number(settings?.maxDailyHours) > 0 ? Number(settings?.maxDailyHours) : DEFAULT_MAX_DAILY_HOURS;
  if (eff.employmentType === 'full_time') return maxDaily;
  if (eff.employmentType === 'hours_per_day') return eff.normHours;
  const rawDaily = Number(op?.dailyHours);
  return Number.isFinite(rawDaily) && rawDaily > 0 && rawDaily <= 24 ? rawDaily : maxDaily;
}

export function evaluateWorkTimeControl(
  operator: Operator,
  attendance: AttendanceRecord[],
  atIso: string,
  settings?: RestaurantSettings
): WorkTimeEvaluation {
  const eff = getEffectiveEmployment(operator);
  const atMs = new Date(atIso).getTime();
  const dailyLimitHours = getDailyLimitHours(operator, settings);
  const minRestHours = Number(settings?.minRestHours) > 0 ? Number(settings?.minRestHours) : DEFAULT_MIN_REST_HOURS;
  const violations: WorkTimeViolation[] = [];

  const opRecords = attendance
    .filter((a) => a.operatorId === operator.id)
    .slice()
    .sort((a, b) => new Date(a.clockIn).getTime() - new Date(b.clockIn).getTime());

  // 1) Dnevna omejitev: vsi vnosi, ki se začnejo na isti lokalni dan kot 'at'
  const targetDay = localDateKey(atMs);
  let todayHours = 0;
  for (const rec of opRecords) {
    const startMs = new Date(rec.clockIn).getTime();
    if (Number.isNaN(startMs)) continue;
    if (localDateKey(startMs) !== targetDay) continue;
    if (startMs > atMs) continue;
    const endMs = rec.clockOut ? Math.min(new Date(rec.clockOut).getTime(), atMs) : atMs;
    if (!Number.isFinite(endMs) || endMs <= startMs) continue;
    const totals = computeAttendanceTotals(new Date(startMs).toISOString(), new Date(endMs).toISOString(), rec.breakMinutes, {
      dailyNormHours: eff.normHours,
      irregularWorkTime: eff.irregularWorkTime,
      employmentType: eff.employmentType,
    });
    todayHours += totals.totalHours;
  }
  todayHours = Number(todayHours.toFixed(2));
  if (todayHours > dailyLimitHours + 0.01) {
    violations.push({
      code: 'daily_limit',
      message: `Prekoračitev dnevnega delovnega časa: ${formatHoursFriendly(todayHours)} od največ ${formatHoursFriendly(dailyLimitHours)}.`,
    });
  }

  // 2) Počitek med delovnima dnevoma: zadnji zaključeni vnos pred 'at'
  let lastClockOutMs: number | null = null;
  for (const rec of opRecords) {
    if (!rec.clockOut) continue;
    const outMs = new Date(rec.clockOut).getTime();
    if (!Number.isFinite(outMs) || outMs > atMs) continue;
    if (lastClockOutMs === null || outMs > lastClockOutMs) lastClockOutMs = outMs;
  }
  let lastRestHours: number | null = null;
  if (lastClockOutMs !== null) {
    lastRestHours = Number(((atMs - lastClockOutMs) / HOUR_MS).toFixed(2));
    if (lastRestHours < minRestHours - 0.001) {
      violations.push({
        code: 'rest',
        message: `Premalo počitka med delovnima dnevoma: ${formatHoursFriendly(
          Math.max(0, lastRestHours)
        )} od zahtevanih ${formatHoursFriendly(minRestHours)}.`,
      });
    }
  }

  return {
    violations,
    blocked: eff.controlMode === 'block' && violations.length > 0,
    warning: eff.controlMode === 'warn' && violations.length > 0,
    controlMode: eff.controlMode,
    todayHours,
    dailyLimitHours,
    lastRestHours,
    minRestHours,
  };
}

// ---------------------------------------------------------------------------
// Stanje ur in dopust
// ---------------------------------------------------------------------------
export function minutesToHours(minutes: number): number {
  return Number(((Number(minutes) || 0) / 60).toFixed(2));
}

export function formatMinutesFriendly(minutes: number): string {
  const rounded = Math.round(Number(minutes) || 0);
  const sign = rounded < 0 ? '−' : '';
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m} min`;
  if (m === 0) return `${sign}${h} h`;
  return `${sign}${h} h ${m} min`;
}

export function parseHoursMinutesToMinutes(hours: string, minutes: string): number {
  const h = parseDecimalSl(hours);
  const m = parseDecimalSl(minutes);
  const hh = Number.isFinite(h) ? h : 0;
  const mm = Number.isFinite(m) ? m : 0;
  return Math.round(hh * 60 + mm);
}

export interface HoursBalance {
  balanceHours: number;
  balanceMinutes: number;
  workedHours: number;
  expectedHours: number;
  fromWorkMinutes: number;
  fromEntriesMinutes: number;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
}

export function parseLocalDateStartMs(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  const ms = d.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function getBalancePeriod(
  operator: Operator | undefined | null,
  year: number,
  nowIso: string
): { startMs: number; endMs: number; label: string } {
  const eff = getEffectiveEmployment(operator);
  const now = new Date(nowIso);
  const trackStartMs = parseLocalDateStartMs(operator?.workTimeTrackStartDate);
  if (eff.usesMonthlyBalance) {
    let start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    if (trackStartMs !== null && trackStartMs > start) start = trackStartMs;
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
    return { startMs: start, endMs: end, label: `mesec ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` };
  }
  let start = new Date(year, 0, 1).getTime();
  if (trackStartMs !== null && trackStartMs > start) start = trackStartMs;
  const end = new Date(year + 1, 0, 1).getTime();
  return { startMs: start, endMs: end, label: `leto ${year}` };
}

export function computeHoursBalance(params: {
  operator: Operator;
  attendance: AttendanceRecord[];
  entries: WorkTimeEntry[];
  year: number;
  nowIso?: string;
}): HoursBalance {
  const { operator, attendance, entries, year } = params;
  const nowIso = params.nowIso || new Date().toISOString();
  const eff = getEffectiveEmployment(operator);
  const period = getBalancePeriod(operator, year, nowIso);

  let workedMinutes = 0;
  let expectedMinutes = 0;
  for (const rec of attendance) {
    if (rec.operatorId !== operator.id) continue;
    if (!rec.clockOut) continue; // aktivni vnosi se ne štejejo v stanje
    const startMs = new Date(rec.clockIn).getTime();
    const endMs = new Date(rec.clockOut).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    if (startMs < period.startMs || startMs >= period.endMs) continue;
    const totals = computeAttendanceTotals(rec.clockIn, rec.clockOut, rec.breakMinutes, {
      dailyNormHours: eff.normHours,
      irregularWorkTime: eff.irregularWorkTime,
      employmentType: eff.employmentType,
    });
    workedMinutes += totals.totalHours * 60;
    expectedMinutes += eff.normHours * 60;
  }

  let fromEntriesMinutes = 0;
  for (const entry of entries) {
    if (entry.operatorId !== operator.id) continue;
    const t = new Date(`${entry.date}T12:00:00`).getTime();
    if (!Number.isFinite(t) || t < period.startMs || t >= period.endMs) continue;
    const minutes = Number(entry.minutes) || 0;
    switch (entry.type) {
      case 'hours_set':
        fromEntriesMinutes += Math.abs(minutes);
        break;
      case 'hours_correction':
        fromEntriesMinutes += minutes;
        break;
      case 'vacation_offset':
        fromEntriesMinutes += Math.abs(minutes);
        break;
      case 'overtime_payout':
        fromEntriesMinutes -= Math.abs(minutes);
        break;
      default:
        break;
    }
  }

  const fromWorkMinutes = Math.round(workedMinutes - expectedMinutes);
  const balanceMinutes = Math.round(fromWorkMinutes + fromEntriesMinutes);

  return {
    balanceHours: Number((balanceMinutes / 60).toFixed(2)),
    balanceMinutes,
    workedHours: Number((workedMinutes / 60).toFixed(2)),
    expectedHours: Number((expectedMinutes / 60).toFixed(2)),
    fromWorkMinutes,
    fromEntriesMinutes,
    periodStart: localDateKey(period.startMs),
    periodEnd: localDateKey(period.endMs - 1),
    periodLabel: period.label,
  };
}

export interface LeaveBalance {
  grantedMinutes: number;
  usedMinutes: number;
  remainingMinutes: number;
  remainingDays: number;
  normHours: number;
  year: number;
}

export function computeLeaveBalance(params: {
  operator: Operator;
  entries: WorkTimeEntry[];
  year: number;
}): LeaveBalance {
  const { operator, entries, year } = params;
  const eff = getEffectiveEmployment(operator);
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  let granted = 0;
  let used = 0;
  for (const entry of entries) {
    if (entry.operatorId !== operator.id) continue;
    const t = new Date(`${entry.date}T12:00:00`).getTime();
    if (!Number.isFinite(t) || t < start || t >= end) continue;
    const minutes = Math.abs(Number(entry.minutes) || 0);
    if (entry.type === 'vacation_grant') granted += minutes;
    else if (entry.type === 'vacation_use' || entry.type === 'vacation_offset') used += minutes;
  }
  const remaining = granted - used;
  return {
    grantedMinutes: granted,
    usedMinutes: used,
    remainingMinutes: remaining,
    remainingDays:
      eff.normHours > 0 ? Number((remaining / 60 / eff.normHours).toFixed(2)) : 0,
    normHours: eff.normHours,
    year,
  };
}

export function getAbsenceHoursForPeriod(params: {
  entries: WorkTimeEntry[];
  operatorId?: string;
  startMs: number;
  endMs: number;
}): { absenceMinutes: number; vacationUseMinutes: number; byKind: Record<string, number> } {
  const { entries, operatorId, startMs, endMs } = params;
  let absenceMinutes = 0;
  let vacationUseMinutes = 0;
  const byKind: Record<string, number> = {};
  for (const entry of entries) {
    if (operatorId && entry.operatorId !== operatorId) continue;
    const t = new Date(`${entry.date}T12:00:00`).getTime();
    if (!Number.isFinite(t) || t < startMs || t >= endMs) continue;
    const minutes = Math.abs(Number(entry.minutes) || 0);
    if (entry.type === 'absence') {
      absenceMinutes += minutes;
      const kind = entry.absenceKind || 'other';
      byKind[kind] = (byKind[kind] || 0) + minutes;
    } else if (entry.type === 'vacation_use') {
      vacationUseMinutes += minutes;
      byKind['regular_leave'] = (byKind['regular_leave'] || 0) + minutes;
    }
  }
  return { absenceMinutes, vacationUseMinutes, byKind };
}

export function getAnnualOvertimePaidMinutes(
  entries: WorkTimeEntry[],
  operatorId: string,
  year: number
): number {
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  let total = 0;
  for (const entry of entries) {
    if (entry.operatorId !== operatorId || entry.type !== 'overtime_payout') continue;
    const t = new Date(`${entry.date}T12:00:00`).getTime();
    if (!Number.isFinite(t) || t < start || t >= end) continue;
    total += Math.abs(Number(entry.minutes) || 0);
  }
  return total;
}

/**
 * Formats hours into friendly Slovenian notation (e.g. 7 h 45 min)
 */
export function formatHoursFriendly(hours: number): string {
  if (!Number.isFinite(hours) || hours === 0) return '0 h';
  const sign = hours < 0 ? '−' : '';
  const abs = Math.abs(hours);
  const h = Math.floor(abs);
  const m = Math.round((abs - h) * 60);
  if (m === 60) return `${sign}${h + 1} h`;
  if (m === 0) return `${sign}${h} h`;
  if (h === 0) return `${sign}${m} min`;
  return `${sign}${h} h ${m} min`;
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

/**
 * Whether the employee may view "Moje delo" today, based on settings.
 * 0 = every day, 1 = Monday ... 7 = Sunday.
 */
export function canViewMyWorkToday(settings: RestaurantSettings | undefined, now: Date = new Date()): boolean {
  const day = Number(settings?.workTimeReviewDay);
  if (!Number.isFinite(day) || day <= 0) return true;
  const jsDay = now.getDay(); // 0 = Sunday
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return isoDay === day;
}

/** Prekoračen odmor = dejanski odmor nad pripadajočim plačanim odmorom. */
export function computeExceededBreakMinutes(
  breakMinutes: number,
  paidBreakMinutes: number
): number {
  return Math.max(0, Math.round(Number(breakMinutes) || 0) - Math.round(Number(paidBreakMinutes) || 0));
}

/** Pričakovane delovne ure v mesecu (delavniki brez praznikov, od datuma začetka vodenja). */
export function getExpectedWorkingMinutesForMonth(
  operator: Operator | undefined | null,
  year: number,
  month: number
): number {
  if (!operator) return 0;
  const eff = getEffectiveEmployment(operator);
  const holidays = getSlovenianHolidays(year);
  const trackStartMs = parseLocalDateStartMs(operator.workTimeTrackStartDate);
  const daysInMonth = new Date(year, month, 0).getDate();
  let minutes = 0;
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = new Date(year, month - 1, d, 0, 0, 0, 0);
    const day = date.getDay();
    if (day === 0 || day === 6) continue;
    if (holidays.has(localDateKey(date.getTime()))) continue;
    if (trackStartMs !== null && date.getTime() < trackStartMs) continue;
    minutes += eff.normHours * 60;
  }
  return minutes;
}

export interface MonthlyAccountingRow {
  operatorId: string;
  operatorName: string;
  employmentType: EmploymentType;
  normHours: number;
  expectedHours: number;
  workedHours: number;
  vacationDays: number;
  sickDays: number;
  childCareDays: number;
  transportDays: number;
  mealDays: number;
  overtimePaidHours: number;
  nightHours: number;
  sundayHolidayHours: number;
  exceededBreakMinutes: number;
  breakMinutes: number;
}

/** Povzetek za računovodstvo po zgledu Advantik 2.3 (en mesec). */
export function buildMonthlyAccountingRows(params: {
  operators: Operator[];
  attendance: AttendanceRecord[];
  entries: WorkTimeEntry[];
  year: number;
  month: number;
}): MonthlyAccountingRow[] {
  const { operators, attendance, entries, year, month } = params;
  const startMs = new Date(year, month - 1, 1).getTime();
  const endMs = new Date(year, month, 1).getTime();
  const rows: MonthlyAccountingRow[] = [];
  for (const op of operators) {
    const eff = getEffectiveEmployment(op);
    const normMinutes = eff.normHours * 60 || 480;
    let workedMinutes = 0;
    let nightMinutes = 0;
    let holidayMinutes = 0;
    let breakMinutes = 0;
    let exceededBreakMinutes = 0;
    const workedDays = new Set<string>();
    const mealDays = new Set<string>();
    for (const rec of attendance) {
      if (rec.operatorId !== op.id) continue;
      const t = new Date(rec.clockIn).getTime();
      if (!Number.isFinite(t) || t < startMs || t >= endMs) continue;
      const totals = computeRecordTotalsForOperator(rec, op);
      const dayKey = localDateKey(t);
      if (totals.totalHours > 0) {
        workedMinutes += totals.totalHours * 60;
        nightMinutes += totals.nightHours * 60;
        holidayMinutes += (totals.sundayHours + totals.holidayHours) * 60;
        workedDays.add(dayKey);
        if (totals.totalHours >= 4) mealDays.add(dayKey);
      }
      breakMinutes += rec.breakMinutes || 0;
      exceededBreakMinutes += computeExceededBreakMinutes(
        rec.breakMinutes || 0,
        totals.paidBreakMinutes
      );
    }
    const abs = getAbsenceHoursForPeriod({
      entries,
      operatorId: op.id,
      startMs,
      endMs,
    });
    let overtimePaidMinutes = 0;
    for (const entry of entries) {
      if (entry.operatorId !== op.id || entry.type !== 'overtime_payout') continue;
      const t = new Date(`${entry.date}T12:00:00`).getTime();
      if (!Number.isFinite(t) || t < startMs || t >= endMs) continue;
      overtimePaidMinutes += Math.abs(Number(entry.minutes) || 0);
    }
    const expectedMinutes = getExpectedWorkingMinutesForMonth(op, year, month);
    const days = (min: number) =>
      normMinutes > 0 ? Number((min / normMinutes).toFixed(2)) : 0;
    rows.push({
      operatorId: op.id,
      operatorName: op.name,
      employmentType: eff.employmentType,
      normHours: eff.normHours,
      expectedHours: Number((expectedMinutes / 60).toFixed(2)),
      workedHours: Number((workedMinutes / 60).toFixed(2)),
      vacationDays: days(abs.byKind['regular_leave'] || 0),
      sickDays: days(abs.byKind['sick_leave'] || 0),
      childCareDays: days(abs.byKind['child_care'] || 0),
      transportDays: op.noPaidTransport ? 0 : workedDays.size,
      mealDays: mealDays.size,
      overtimePaidHours: Number((overtimePaidMinutes / 60).toFixed(2)),
      nightHours: Number((nightMinutes / 60).toFixed(2)),
      sundayHolidayHours: Number((holidayMinutes / 60).toFixed(2)),
      exceededBreakMinutes,
      breakMinutes,
    });
  }
  return rows;
}
