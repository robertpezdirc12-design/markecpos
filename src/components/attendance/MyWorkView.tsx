import { useMemo, useState } from 'react';
import type { AttendanceRecord, Operator, RestaurantSettings, WorkTimeEntry } from '../../types';
import {
  ATTENDANCE_STATE_LABELS,
  WORK_TIME_ENTRY_LABELS,
  ABSENCE_KIND_LABELS,
  computeRecordTotalsForOperator,
  computeHoursBalance,
  computeLeaveBalance,
  getEffectiveEmployment,
  formatHoursFriendly,
  formatMinutesFriendly,
} from '../../lib/attendance';
import { formatTime } from '../../storage';
import { formatFixedSl } from '../../lib/totals';

interface MyWorkViewProps {
  operator: Operator;
  attendance: AttendanceRecord[];
  entries: WorkTimeEntry[];
  settings?: RestaurantSettings;
  initialMonthOffset?: 0 | 1;
}

/**
 * "Moje delo" – pogled za zaposlenega (tekoči in prejšnji mesec),
 * stanje ur od 1. 1. tekočega leta in preostali dopust.
 */
export function MyWorkView({ operator, attendance, entries, settings, initialMonthOffset = 0 }: MyWorkViewProps) {
  void settings;
  const [monthOffset, setMonthOffset] = useState<0 | 1>(initialMonthOffset);

  const now = new Date();
  const viewDate = useMemo(() => {
    if (monthOffset === 0) return new Date(now.getFullYear(), now.getMonth(), 1);
    return new Date(now.getFullYear(), now.getMonth() - 1, 1);
  }, [monthOffset]);

  const year = now.getFullYear();
  const eff = getEffectiveEmployment(operator);

  const monthBounds = useMemo(() => {
    const start = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1).getTime();
    const end = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1).getTime();
    return { start, end };
  }, [viewDate]);

  const monthRecords = useMemo(() => {
    return attendance
      .filter((a) => {
        if (a.operatorId !== operator.id) return false;
        const t = new Date(a.clockIn).getTime();
        return Number.isFinite(t) && t >= monthBounds.start && t < monthBounds.end;
      })
      .slice()
      .sort((a, b) => new Date(b.clockIn).getTime() - new Date(a.clockIn).getTime());
  }, [attendance, operator.id, monthBounds]);

  const monthEntries = useMemo(() => {
    return entries
      .filter((e) => {
        if (e.operatorId !== operator.id) return false;
        const t = new Date(`${e.date}T12:00:00`).getTime();
        return Number.isFinite(t) && t >= monthBounds.start && t < monthBounds.end;
      })
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [entries, operator.id, monthBounds]);

  const monthHours = useMemo(() => {
    let total = 0;
    let night = 0;
    let sunday = 0;
    let holiday = 0;
    let overtime = 0;
    let breakMin = 0;
    for (const rec of monthRecords) {
      const totals = computeRecordTotalsForOperator(rec, operator);
      total += totals.totalHours;
      night += totals.nightHours;
      sunday += totals.sundayHours;
      holiday += totals.holidayHours;
      overtime += totals.overtimeHours;
      breakMin += rec.breakMinutes || 0;
    }
    return {
      total: Number(total.toFixed(2)),
      night: Number(night.toFixed(2)),
      sunday: Number(sunday.toFixed(2)),
      holiday: Number(holiday.toFixed(2)),
      overtime: Number(overtime.toFixed(2)),
      breakMin,
    };
  }, [monthRecords, operator]);

  const balance = useMemo(
    () =>
      computeHoursBalance({
        operator,
        attendance,
        entries,
        year,
        nowIso: now.toISOString(),
      }),
    [operator, attendance, entries, year]
  );

  const leave = useMemo(
    () => computeLeaveBalance({ operator, entries, year }),
    [operator, entries, year]
  );

  const monthLabel = viewDate.toLocaleDateString('sl-SI', { month: 'long', year: 'numeric' });

  return (
    <div className="flex flex-col gap-4">
      <div className="p-4 rounded-xl border border-[#DEDFD8] bg-white flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-bold text-[#282824]">Moje delo</h3>
            <p className="text-[12px] text-[#63635D]">
              {operator.name} · {eff.employmentType === 'full_time'
                ? 'polna zaposlitev'
                : eff.employmentType === 'hours_per_day'
                ? `${eff.normHours} h dnevno`
                : eff.employmentType === 'student'
                ? 'študent'
                : 'zunanji sodelavec'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F3] border border-[#DEDFD8] rounded-lg">
            <button
              type="button"
              onClick={() => setMonthOffset(0)}
              className={`h-[34px] px-3 rounded-md text-[12px] font-semibold ${
                monthOffset === 0
                  ? 'bg-white text-[#282824] shadow-sm'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Tekoči mesec
            </button>
            <button
              type="button"
              onClick={() => setMonthOffset(1)}
              className={`h-[34px] px-3 rounded-md text-[12px] font-semibold ${
                monthOffset === 1
                  ? 'bg-white text-[#282824] shadow-sm'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Prejšnji mesec
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
              Opravljene ure ({monthLabel})
            </span>
            <span className="text-[20px] font-bold text-[#282824] tabular-nums">
              {formatHoursFriendly(monthHours.total)}
            </span>
            <span className="text-[11px] text-[#63635D] block">{monthRecords.length} vnosov</span>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
              Nadure
            </span>
            <span className="text-[20px] font-bold text-[#825400] tabular-nums">
              {formatHoursFriendly(monthHours.overtime)}
            </span>
            <span className="text-[11px] text-[#63635D] block">Nočne: {formatHoursFriendly(monthHours.night)}</span>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
              Stanje ur ({balance.periodLabel})
            </span>
            <span
              className={`text-[20px] font-bold tabular-nums ${
                balance.balanceMinutes < 0 ? 'text-[#AD3030]' : 'text-[#256044]'
              }`}
            >
              {balance.balanceMinutes < 0 ? '−' : '+'}
              {formatMinutesFriendly(Math.abs(balance.balanceMinutes))}
            </span>
            <span className="text-[11px] text-[#63635D] block">
              {balance.balanceMinutes < 0 ? 'Minus ur' : 'Višek ur'}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
              Preostali dopust ({year})
            </span>
            <span className="text-[20px] font-bold text-[#3D580B] tabular-nums">
              {leave.remainingDays.toLocaleString('sl-SI', { maximumFractionDigits: 2 })} dni
            </span>
            <span className="text-[11px] text-[#63635D] block">
              {formatMinutesFriendly(leave.remainingMinutes)} ({formatHoursFriendly(leave.remainingMinutes / 60)})
            </span>
          </div>
        </div>
        {eff.usesMonthlyBalance && (
          <p className="text-[11px] text-[#63635D]">
            Za študente in zunanje sodelavce se stanje ur izračunava za tekoči mesec.
          </p>
        )}
      </div>

      <div className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
        <div className="p-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3]">
          <h4 className="font-bold text-[14px] text-[#282824]">
            Moje izmene – {monthLabel}
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                <th className="p-3">Datum</th>
                <th className="p-3">Prihod</th>
                <th className="p-3">Odhod</th>
                <th className="p-3 text-right">Odmor</th>
                <th className="p-3 text-right">Skupaj</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {monthRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[#63635D]">
                    V tem mesecu ni zabeleženih izmen.
                  </td>
                </tr>
              ) : (
                monthRecords.map((rec) => {
                  const totals = computeRecordTotalsForOperator(rec, operator);
                  const d = new Date(rec.clockIn);
                  return (
                    <tr key={rec.id}>
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        {d.toLocaleDateString('sl-SI', { day: 'numeric', month: 'numeric', year: 'numeric', weekday: 'short' })}
                      </td>
                      <td className="p-3 tabular-nums font-semibold">{formatTime(rec.clockIn)}</td>
                      <td className="p-3 tabular-nums">{rec.clockOut ? formatTime(rec.clockOut) : '—'}</td>
                      <td className="p-3 text-right tabular-nums">{rec.breakMinutes} min</td>
                      <td className="p-3 text-right tabular-nums font-bold">{formatFixedSl(totals.totalHours)} h</td>
                      <td className="p-3 text-[12px] text-[#63635D]">{ATTENDANCE_STATE_LABELS[rec.state]}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {monthEntries.length > 0 && (
        <div className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
          <div className="p-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3]">
            <h4 className="font-bold text-[14px] text-[#282824]">
              Odsotnosti in popravki – {monthLabel}
            </h4>
          </div>
          <div className="divide-y divide-[#DEDFD8]">
            {monthEntries.map((entry) => (
              <div key={entry.id} className="p-3 flex items-center justify-between gap-3 text-[13px]">
                <div>
                  <span className="font-semibold text-[#282824]">
                    {entry.type === 'absence'
                      ? `${WORK_TIME_ENTRY_LABELS.absence} – ${ABSENCE_KIND_LABELS[entry.absenceKind || 'other']}`
                      : WORK_TIME_ENTRY_LABELS[entry.type]}
                  </span>
                  <span className="text-[#63635D] ml-2">{entry.date}</span>
                  {entry.note && <span className="text-[12px] text-[#63635D] block">{entry.note}</span>}
                </div>
                <span className="font-bold tabular-nums text-[#282824]">
                  {formatMinutesFriendly(entry.minutes)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
