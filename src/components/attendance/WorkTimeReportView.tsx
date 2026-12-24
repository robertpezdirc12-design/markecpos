import { useMemo, useState } from 'react';
import type { AttendanceRecord, Operator, RestaurantSettings, WorkTimeEntry } from '../../types';
import {
  ABSENCE_KIND_LABELS,
  WORK_TIME_ENTRY_LABELS,
  computeRecordTotalsForOperator,
  computeHoursBalance,
  computeLeaveBalance,
  getAbsenceHoursForPeriod,
  getEffectiveEmployment,
  formatHoursFriendly,
  formatMinutesFriendly,
  computeExceededBreakMinutes,
  buildMonthlyAccountingRows,
} from '../../lib/attendance';
import { Download, Printer } from 'lucide-react';

interface WorkTimeReportViewProps {
  operators: Operator[];
  attendance: AttendanceRecord[];
  entries: WorkTimeEntry[];
  settings?: RestaurantSettings;
  onExportCSV: (
    type: 'attendance' | 'attendance_events' | 'accounting'
  ) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

/**
 * Poročilo o delovnem času (Advantik 2.1) + izvozi za računovodstvo (2.3)
 * in pregled prihodov/odhodov (2.2).
 */
export function WorkTimeReportView({
  operators,
  attendance,
  entries,
  settings,
  onExportCSV,
  onShowToast,
}: WorkTimeReportViewProps) {
  void settings;
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-12
  const [operatorFilter, setOperatorFilter] = useState<string>('all');

  const monthStart = new Date(year, month - 1, 1).getTime();
  const monthEnd = new Date(year, month, 1).getTime();

  const years = useMemo(() => {
    const set = new Set<number>([now.getFullYear(), now.getFullYear() - 1]);
    for (const r of attendance) {
      const y = Number(r.clockIn.slice(0, 4));
      if (Number.isFinite(y)) set.add(y);
    }
    for (const e of entries) {
      const y = Number(e.date.slice(0, 4));
      if (Number.isFinite(y)) set.add(y);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [attendance, entries, now]);

  const shownOperators = useMemo(
    () => (operatorFilter === 'all' ? operators : operators.filter((o) => o.id === operatorFilter)),
    [operators, operatorFilter]
  );

  const reportRows = useMemo(() => {
    return shownOperators.map((op) => {
      const eff = getEffectiveEmployment(op);
      let workedHours = 0;
      let regularHours = 0;
      let overtimeHours = 0;
      let nightHours = 0;
      let sundayHours = 0;
      let holidayHours = 0;
      let breakMinutes = 0;
      let exceededBreakMinutes = 0;
      let recordsCount = 0;
      for (const rec of attendance) {
        if (rec.operatorId !== op.id) continue;
        const t = new Date(rec.clockIn).getTime();
        if (!Number.isFinite(t) || t < monthStart || t >= monthEnd) continue;
        const totals = computeRecordTotalsForOperator(rec, op);
        workedHours += totals.totalHours;
        regularHours += totals.regularHours;
        overtimeHours += totals.overtimeHours;
        nightHours += totals.nightHours;
        sundayHours += totals.sundayHours;
        holidayHours += totals.holidayHours;
        breakMinutes += rec.breakMinutes || 0;
        exceededBreakMinutes += computeExceededBreakMinutes(
          rec.breakMinutes || 0,
          totals.paidBreakMinutes
        );
        recordsCount += 1;
      }
      const abs = getAbsenceHoursForPeriod({
        entries,
        operatorId: op.id,
        startMs: monthStart,
        endMs: monthEnd,
      });
      const balance = computeHoursBalance({
        operator: op,
        attendance,
        entries,
        year,
        nowIso: now.toISOString(),
      });
      const leave = computeLeaveBalance({ operator: op, entries, year });
      const totalAbsenceMinutes = abs.absenceMinutes + abs.vacationUseMinutes;
      return {
        op,
        eff,
        recordsCount,
        workedHours: Number(workedHours.toFixed(2)),
        regularHours: Number(regularHours.toFixed(2)),
        overtimeHours: Number(overtimeHours.toFixed(2)),
        nightHours: Number(nightHours.toFixed(2)),
        sundayHours: Number(sundayHours.toFixed(2)),
        holidayHours: Number(holidayHours.toFixed(2)),
        breakMinutes,
        exceededBreakMinutes,
        absenceMinutes: abs.absenceMinutes,
        vacationUseMinutes: abs.vacationUseMinutes,
        totalAbsenceMinutes,
        byKind: abs.byKind,
        balance,
        leave,
      };
    });
  }, [shownOperators, attendance, entries, monthStart, monthEnd, year, now]);

  const accountingRows = useMemo(
    () =>
      buildMonthlyAccountingRows({
        operators: shownOperators,
        attendance,
        entries,
        year,
        month,
      }),
    [shownOperators, attendance, entries, year, month]
  );

  const dailyReports = useMemo(() => {
    const dayKeyLocal = (ms: number) => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    };
    const formatClock = (iso?: string | null) => {
      if (!iso) return '—';
      const d = new Date(iso);
      return Number.isNaN(d.getTime())
        ? '—'
        : d.toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' });
    };
    return shownOperators.map((op) => {
      type DayRow = {
        date: string;
        hasAttendance: boolean;
        clockIn?: string;
        clockOut?: string | null;
        breakMinutes: number;
        exceededBreakMinutes: number;
        regularHours: number;
        overtimeHours: number;
        nightHours: number;
        sundayHolidayHours: number;
        totalHours: number;
        entries: Array<{ label: string; minutes: number; note?: string }>;
      };
      const map = new Map<string, DayRow>();
      for (const rec of attendance) {
        if (rec.operatorId !== op.id) continue;
        const t = new Date(rec.clockIn).getTime();
        if (!Number.isFinite(t) || t < monthStart || t >= monthEnd) continue;
        const key = dayKeyLocal(t);
        const totals = computeRecordTotalsForOperator(rec, op);
        const existing = map.get(key);
        const row: DayRow = existing || {
          date: key,
          hasAttendance: false,
          breakMinutes: 0,
          exceededBreakMinutes: 0,
          regularHours: 0,
          overtimeHours: 0,
          nightHours: 0,
          sundayHolidayHours: 0,
          totalHours: 0,
          entries: [],
        };
        row.hasAttendance = true;
        row.clockIn = row.clockIn || rec.clockIn;
        row.clockOut = row.clockOut || rec.clockOut || null;
        row.breakMinutes += rec.breakMinutes || 0;
        row.exceededBreakMinutes += computeExceededBreakMinutes(
          rec.breakMinutes || 0,
          totals.paidBreakMinutes
        );
        row.regularHours += totals.regularHours;
        row.overtimeHours += totals.overtimeHours;
        row.nightHours += totals.nightHours;
        row.sundayHolidayHours += totals.sundayHours + totals.holidayHours;
        row.totalHours += totals.totalHours;
        map.set(key, row);
      }
      for (const entry of entries) {
        if (entry.operatorId !== op.id) continue;
        const t = new Date(`${entry.date}T12:00:00`).getTime();
        if (!Number.isFinite(t) || t < monthStart || t >= monthEnd) continue;
        const row: DayRow = map.get(entry.date) || {
          date: entry.date,
          hasAttendance: false,
          breakMinutes: 0,
          exceededBreakMinutes: 0,
          regularHours: 0,
          overtimeHours: 0,
          nightHours: 0,
          sundayHolidayHours: 0,
          totalHours: 0,
          entries: [],
        };
        const label =
          entry.type === 'absence'
            ? `${WORK_TIME_ENTRY_LABELS.absence} – ${ABSENCE_KIND_LABELS[entry.absenceKind || 'other']}`
            : WORK_TIME_ENTRY_LABELS[entry.type];
        row.entries.push({ label, minutes: entry.minutes, note: entry.note });
        map.set(entry.date, row);
      }
      const days = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
      return { op, days, formatClock };
    });
  }, [shownOperators, attendance, entries, monthStart, monthEnd]);

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('sl-SI', {
    month: 'long',
    year: 'numeric',
  });

  const handleExportAccounting = () => {
    // Izvoz za izbrano obdobje: začasno uporabimo funkcijo iz shrambe prek izvoza
    // (exportCSV('accounting') izvozi tekoči mesec, zato tu pripravimo CSV lokalno).
    import('../../storage').then((mod) => {
      mod.exportAccountingCSV(attendance, operators, entries, year, month);
      onShowToast(`Izvoz za računovodstvo (${monthLabel}) je pripravljen.`, 'success');
    });
  };

  const handleExportEvents = () => {
    onExportCSV('attendance_events');
    onShowToast('Pregled prihodov in odhodov je izvožen.', 'success');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="p-3.5 rounded-xl border border-[#DEDFD8] bg-[#F7F6F3] flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="text-[11px] font-semibold text-[#63635D] block mb-0.5">Leto</label>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824]"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-[#63635D] block mb-0.5">Mesec</label>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824]"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(year, m - 1, 1).toLocaleDateString('sl-SI', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-[#63635D] block mb-0.5">Zaposleni</label>
            <select
              value={operatorFilter}
              onChange={(e) => setOperatorFilter(e.target.value)}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824]"
            >
              <option value="all">Vsi zaposleni ({operators.length})</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportAccounting}
            className="h-[38px] px-3.5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Izvozi za računovodstvo (Excel .xlsx)
          </button>
          <button
            type="button"
            onClick={handleExportEvents}
            className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-[#63635D]" />
            Prihodi / odhodi Excel
          </button>
          <button
            type="button"
            onClick={() => onExportCSV('attendance')}
            className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-[#63635D]" />
            Dnevnik Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4 text-[#63635D]" />
            Natisni
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
        <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3]">
          <h3 className="font-bold text-[15px] text-[#282824]">
            Poročilo o delovnem času – {monthLabel}
          </h3>
          <p className="text-[12px] text-[#63635D]">
            Opravljene ure, odmori, odsotnosti, stanje ur in preostali dopust po zaposlenih
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                <th className="p-3">Zaposleni</th>
                <th className="p-3">Tip zaposlitve</th>
                <th className="p-3 text-right">Izmene</th>
                <th className="p-3 text-right">Skupaj ur</th>
                <th className="p-3 text-right">Redne</th>
                <th className="p-3 text-right">Nadure</th>
                <th className="p-3 text-right">Nočne</th>
                <th className="p-3 text-right">Nedeljske</th>
                <th className="p-3 text-right">Praznične</th>
                <th className="p-3 text-right">Odmor</th>
                <th className="p-3 text-right">Prekoračen odmor</th>
                <th className="p-3 text-right">Odsotnosti</th>
                <th className="p-3 text-right">Stanje ur ({year})</th>
                <th className="p-3 text-right">Dopust (dni)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {reportRows.map((row) => (
                <tr key={row.op.id} className="hover:bg-[#F7F6F3]">
                  <td className="p-3 font-semibold text-[#282824] whitespace-nowrap">{row.op.name}</td>
                  <td className="p-3 text-[#63635D] whitespace-nowrap">
                    {row.eff.employmentType === 'full_time'
                      ? 'Polna zaposlitev'
                      : row.eff.employmentType === 'hours_per_day'
                      ? `${row.eff.normHours} h/dan`
                      : row.eff.employmentType === 'student'
                      ? 'Študent'
                      : 'Zunanji'}
                  </td>
                  <td className="p-3 text-right tabular-nums">{row.recordsCount}</td>
                  <td className="p-3 text-right tabular-nums font-bold whitespace-nowrap">
                    {formatHoursFriendly(row.workedHours)}
                  </td>
                  <td className="p-3 text-right tabular-nums">{row.regularHours.toFixed(2)} h</td>
                  <td className="p-3 text-right tabular-nums">{row.overtimeHours > 0 ? `+${row.overtimeHours.toFixed(2)} h` : '–'}</td>
                  <td className="p-3 text-right tabular-nums">{row.nightHours > 0 ? row.nightHours.toFixed(2) + ' h' : '–'}</td>
                  <td className="p-3 text-right tabular-nums">{row.sundayHours > 0 ? row.sundayHours.toFixed(2) + ' h' : '–'}</td>
                  <td className="p-3 text-right tabular-nums">{row.holidayHours > 0 ? row.holidayHours.toFixed(2) + ' h' : '–'}</td>
                  <td className="p-3 text-right tabular-nums">{row.breakMinutes} min</td>
                  <td className="p-3 text-right tabular-nums whitespace-nowrap">
                    {row.exceededBreakMinutes > 0
                      ? `${row.exceededBreakMinutes} min`
                      : '–'}
                  </td>
                  <td className="p-3 text-right tabular-nums whitespace-nowrap">
                    {row.totalAbsenceMinutes > 0 ? formatMinutesFriendly(row.totalAbsenceMinutes) : '–'}
                  </td>
                  <td
                    className={`p-3 text-right tabular-nums font-bold whitespace-nowrap ${
                      row.balance.balanceMinutes < 0 ? 'text-[#AD3030]' : 'text-[#256044]'
                    }`}
                  >
                    {row.balance.balanceMinutes >= 0 ? '+' : '−'}
                    {formatMinutesFriendly(Math.abs(row.balance.balanceMinutes))}
                  </td>
                  <td className="p-3 text-right tabular-nums font-semibold text-[#3D580B]">
                    {row.leave.remainingDays.toLocaleString('sl-SI', { maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dnevni prikaz po zaposlenih (Advantik 2.1) */}
      {dailyReports.map(({ op, days, formatClock }) => (
        <div key={op.id} className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
          <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3]">
            <h3 className="font-bold text-[15px] text-[#282824]">
              Dnevni prikaz – {op.name} ({monthLabel})
            </h3>
            <p className="text-[12px] text-[#63635D]">
              Prihodi, odhodi, odmori, opravljene ure in vnosi (dopust, odsotnosti, stanje ur) po dnevih
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px] border-collapse">
              <thead>
                <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                  <th className="p-3">Datum</th>
                  <th className="p-3">Prihod</th>
                  <th className="p-3">Odhod</th>
                  <th className="p-3 text-right">Odmor</th>
                  <th className="p-3 text-right">Prekoračen odmor</th>
                  <th className="p-3 text-right">Redne</th>
                  <th className="p-3 text-right">Nadure</th>
                  <th className="p-3 text-right">Nočne</th>
                  <th className="p-3 text-right">Nedelja / praznik</th>
                  <th className="p-3 text-right">Skupaj</th>
                  <th className="p-3">Vnosi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {days.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-6 text-center text-[#63635D]">
                      V tem mesecu ni zapisov.
                    </td>
                  </tr>
                ) : (
                  days.map((day) => (
                    <tr key={day.date} className="hover:bg-[#F7F6F3] align-top">
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        {new Date(`${day.date}T12:00:00`).toLocaleDateString('sl-SI', {
                          day: 'numeric',
                          month: 'numeric',
                          year: 'numeric',
                          weekday: 'short',
                        })}
                      </td>
                      <td className="p-3 tabular-nums font-semibold whitespace-nowrap">
                        {day.clockIn ? formatClock(day.clockIn) : '—'}
                      </td>
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        {day.clockOut ? formatClock(day.clockOut) : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums whitespace-nowrap">
                        {day.hasAttendance ? `${day.breakMinutes} min` : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums whitespace-nowrap">
                        {day.exceededBreakMinutes > 0 ? `${day.exceededBreakMinutes} min` : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {day.hasAttendance ? day.regularHours.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {day.hasAttendance ? day.overtimeHours.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {day.hasAttendance ? day.nightHours.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {day.hasAttendance ? day.sundayHolidayHours.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold">
                        {day.hasAttendance ? `${day.totalHours.toFixed(2)} h` : '—'}
                      </td>
                      <td className="p-3 text-[11px] text-[#63635D]">
                        {day.entries.length === 0 ? (
                          '—'
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            {day.entries.map((e, idx) => (
                              <span key={idx}>
                                {e.label}: {formatMinutesFriendly(e.minutes)}
                                {e.note ? ` (${e.note})` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* Povzetek za računovodstvo (Advantik 2.3) */}
      <div className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
        <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3]">
          <h3 className="font-bold text-[15px] text-[#282824]">
            Delovni čas za računovodstvo – {monthLabel}
          </h3>
          <p className="text-[12px] text-[#63635D]">
            Povzetek za plačilni list: obveznost, dopust, bolniška, nega otroka, prevoz, prehrana, izplačilo nadur, nočno delo, nedelja in prazniki
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                <th className="p-3">#</th>
                <th className="p-3">Uporabnik</th>
                <th className="p-3 text-right">Delovna obveznost (h)</th>
                <th className="p-3 text-right">Opravljene ure (h)</th>
                <th className="p-3 text-right">Dopust (dni)</th>
                <th className="p-3 text-right">Bolniška (dni)</th>
                <th className="p-3 text-right">Nega otroka (dni)</th>
                <th className="p-3 text-right">Prevoz (dni)</th>
                <th className="p-3 text-right">Prehrana (dni)</th>
                <th className="p-3 text-right">Izplačilo nadur (h)</th>
                <th className="p-3 text-right">Nočno delo (h)</th>
                <th className="p-3 text-right">Nedelja, prazniki (h)</th>
                <th className="p-3 text-right">Prekoračen odmor (min)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {accountingRows.map((row, idx) => (
                <tr key={row.operatorId} className="hover:bg-[#F7F6F3]">
                  <td className="p-3 tabular-nums text-[#63635D]">{idx + 1}</td>
                  <td className="p-3 font-semibold whitespace-nowrap">{row.operatorName}</td>
                  <td className="p-3 text-right tabular-nums">{row.expectedHours.toFixed(2)}</td>
                  <td className="p-3 text-right tabular-nums">{row.workedHours.toFixed(2)}</td>
                  <td className="p-3 text-right tabular-nums">{row.vacationDays.toLocaleString('sl-SI')}</td>
                  <td className="p-3 text-right tabular-nums">{row.sickDays.toLocaleString('sl-SI')}</td>
                  <td className="p-3 text-right tabular-nums">{row.childCareDays.toLocaleString('sl-SI')}</td>
                  <td className="p-3 text-right tabular-nums">{row.transportDays}</td>
                  <td className="p-3 text-right tabular-nums">{row.mealDays}</td>
                  <td className="p-3 text-right tabular-nums">{row.overtimePaidHours.toFixed(2)}</td>
                  <td className="p-3 text-right tabular-nums">{row.nightHours.toFixed(2)}</td>
                  <td className="p-3 text-right tabular-nums">{row.sundayHolidayHours.toFixed(2)}</td>
                  <td className="p-3 text-right tabular-nums">{row.exceededBreakMinutes > 0 ? row.exceededBreakMinutes : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-3 text-[11px] text-[#63635D] border-t border-[#DEDFD8]">
          Prevoz in prehrana sta izražena v dnevih (delovni dnevi). Za zaposlene z »Nima plačanega prevoza« je prevoz 0.
        </div>
      </div>

      {/* Absences breakdown */}
      <div className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
        <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3]">
          <h3 className="font-bold text-[15px] text-[#282824]">Odsotnosti po vrstah – {monthLabel}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                <th className="p-3">Zaposleni</th>
                <th className="p-3 text-right">Redni dopust</th>
                <th className="p-3 text-right">Izredni dopust</th>
                <th className="p-3 text-right">Neplačan dopust</th>
                <th className="p-3 text-right">Bolniška</th>
                <th className="p-3 text-right">Nega otroka</th>
                <th className="p-3 text-right">Krvodajalstvo</th>
                <th className="p-3 text-right">Drugo</th>
                <th className="p-3 text-right">Skupaj</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {reportRows.map((row) => {
                const h = (k: string) => formatMinutesFriendly(row.byKind[k] || 0);
                return (
                  <tr key={row.op.id} className="hover:bg-[#F7F6F3]">
                    <td className="p-3 font-semibold whitespace-nowrap">{row.op.name}</td>
                    <td className="p-3 text-right tabular-nums">{h('regular_leave')}</td>
                    <td className="p-3 text-right tabular-nums">{h('extra_leave')}</td>
                    <td className="p-3 text-right tabular-nums">{h('unpaid_leave')}</td>
                    <td className="p-3 text-right tabular-nums">{h('sick_leave')}</td>
                    <td className="p-3 text-right tabular-nums">{h('child_care')}</td>
                    <td className="p-3 text-right tabular-nums">{h('blood_donation')}</td>
                    <td className="p-3 text-right tabular-nums">{h('other')}</td>
                    <td className="p-3 text-right tabular-nums font-bold">
                      {formatMinutesFriendly(row.totalAbsenceMinutes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="p-3 text-[11px] text-[#63635D] border-t border-[#DEDFD8]">
          Vrste odsotnosti: {Object.entries(ABSENCE_KIND_LABELS).map(([, label]) => label).join(', ')}. Za študente in zunanje sodelavce se stanje ur izračunava za tekoči mesec.
        </div>
      </div>
    </div>
  );
}
