import { useMemo, useState } from 'react';
import {
  AbsenceKind,
  AttendanceRecord,
  Operator,
  RestaurantSettings,
  WorkTimeEntry,
  WorkTimeEntryType,
} from '../../types';
import {
  ABSENCE_KIND_LABELS,
  WORK_TIME_ENTRY_LABELS,
  computeHoursBalance,
  computeLeaveBalance,
  getEffectiveEmployment,
  getAnnualOvertimePaidMinutes,
  formatMinutesFriendly,
  formatHoursFriendly,
  parseHoursMinutesToMinutes,
} from '../../lib/attendance';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';

interface WorkTimeLedgerViewProps {
  operators: Operator[];
  attendance: AttendanceRecord[];
  entries: WorkTimeEntry[];
  activeOperator: Operator;
  settings?: RestaurantSettings;
  onAddWorkTimeEntry: (
    entry: Omit<WorkTimeEntry, 'id' | 'createdAt'> & { createdBy?: string }
  ) => { ok: boolean; message?: string; record?: WorkTimeEntry } | void;
  onDeleteWorkTimeEntry: (entryId: string) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

const ENTRY_TYPE_ORDER: WorkTimeEntryType[] = [
  'vacation_use',
  'absence',
  'hours_set',
  'hours_correction',
  'vacation_grant',
  'vacation_offset',
  'overtime_payout',
];

export function WorkTimeLedgerView({
  operators,
  attendance,
  entries,
  activeOperator,
  settings,
  onAddWorkTimeEntry,
  onDeleteWorkTimeEntry,
  onShowToast,
}: WorkTimeLedgerViewProps) {
  void settings;
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  const [year, setYear] = useState(today.getFullYear());
  const [operatorFilter, setOperatorFilter] = useState<string>('all');

  const [showForm, setShowForm] = useState(false);
  const [entryOperatorId, setEntryOperatorId] = useState<string>(activeOperator.id);
  const [entryType, setEntryType] = useState<WorkTimeEntryType>('vacation_grant');
  const [entryAbsenceKind, setEntryAbsenceKind] = useState<AbsenceKind>('extra_leave');
  const [entryDate, setEntryDate] = useState(todayStr);
  const [entryHours, setEntryHours] = useState('0');
  const [entryMinutes, setEntryMinutes] = useState('0');
  const [entryNegative, setEntryNegative] = useState(false);
  const [entryNote, setEntryNote] = useState('');

  const years = useMemo(() => {
    const nowYear = today.getFullYear();
    const set = new Set<number>([nowYear, nowYear - 1, nowYear + 1]);
    for (const e of entries) {
      const y = Number((e.date || '').slice(0, 4));
      if (Number.isFinite(y) && y >= 2000 && y <= 2100) set.add(y);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [entries, today]);

  const shownOperators = useMemo(
    () => (operatorFilter === 'all' ? operators : operators.filter((o) => o.id === operatorFilter)),
    [operators, operatorFilter]
  );

  const balances = useMemo(() => {
    return shownOperators.map((op) => ({
      op,
      balance: computeHoursBalance({
        operator: op,
        attendance,
        entries,
        year,
        nowIso: new Date().toISOString(),
      }),
      leave: computeLeaveBalance({ operator: op, entries, year }),
      overtimePaid: getAnnualOvertimePaidMinutes(entries, op.id, year),
    }));
  }, [shownOperators, attendance, entries, year]);

  const sortedEntries = useMemo(() => {
    return entries
      .filter((e) => {
        if (operatorFilter !== 'all' && e.operatorId !== operatorFilter) return false;
        return Number((e.date || '').slice(0, 4)) === year;
      })
      .slice()
      .sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
  }, [entries, operatorFilter, year]);

  const resetForm = () => {
    setEntryOperatorId(activeOperator.id);
    setEntryType('vacation_grant');
    setEntryAbsenceKind('extra_leave');
    setEntryDate(todayStr);
    setEntryHours('0');
    setEntryMinutes('0');
    setEntryNegative(false);
    setEntryNote('');
  };

  const handleAddEntry = () => {
    const op = operators.find((o) => o.id === entryOperatorId);
    if (!op) {
      onShowToast('Izberite zaposlenega.', 'error');
      return;
    }
    if (!entryDate) {
      onShowToast('Vnesite datum vnosa.', 'error');
      return;
    }
    const rawMinutes = parseHoursMinutesToMinutes(entryHours, entryMinutes);
    if (rawMinutes === 0 && entryType !== 'hours_correction') {
      onShowToast('Vnesite trajanje (ure ali minute).', 'error');
      return;
    }
    const signedMinutes =
      entryType === 'hours_correction' && entryNegative ? -Math.abs(rawMinutes) : Math.abs(rawMinutes);
    const hoursText = formatHoursFriendly(signedMinutes / 60);
    const result = onAddWorkTimeEntry({
      operatorId: op.id,
      operatorName: op.name,
      date: entryDate,
      type: entryType,
      minutes: signedMinutes,
      absenceKind: entryType === 'absence' ? entryAbsenceKind : undefined,
      note: entryNote.trim() || undefined,
      createdBy: activeOperator.name,
    });
    if (result && result.ok === false) {
      onShowToast(result.message || 'Vnosa ni mogoče shraniti.', 'error');
      return;
    }
    const typeLabel = WORK_TIME_ENTRY_LABELS[entryType];
    onShowToast(`Vnos shranjen: ${typeLabel} (${hoursText}) za ${op.name}.`, 'success');
    setShowForm(false);
    resetForm();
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

        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-bold hover:bg-[#314609] flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Nov vnos (dopust, odsotnost, stanje ur)
        </button>
      </div>

      {/* Balance cards per employee */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {balances.map(({ op, balance, leave, overtimePaid }) => {
          const eff = getEffectiveEmployment(op);
          const overtimePaidHours = Number((overtimePaid / 60).toFixed(2));
          const overLimit = overtimePaidHours > eff.maxAnnualOvertimeHours;
          return (
            <div key={op.id} className="p-4 rounded-xl border border-[#DEDFD8] bg-white flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-[14px] text-[#282824]">{op.name}</span>
                  <span className="text-[11px] text-[#63635D] block">
                    {eff.employmentType === 'full_time'
                      ? 'Polna zaposlitev'
                      : eff.employmentType === 'hours_per_day'
                      ? `${eff.normHours} h dnevno`
                      : eff.employmentType === 'student'
                      ? 'Študent'
                      : 'Zunanji sodelavec'}
                    {eff.usesMonthlyBalance ? ' · mesečno stanje' : ' · letno stanje'}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    balance.balanceMinutes < 0
                      ? 'bg-[#FDECEC] text-[#AD3030]'
                      : 'bg-[#EAF5EE] text-[#256044]'
                  }`}
                >
                  {balance.balanceMinutes < 0 ? 'Minus' : 'Višek'} {formatMinutesFriendly(Math.abs(balance.balanceMinutes))}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[12px] pt-2 border-t border-[#DEDFD8]">
                <div>
                  <span className="text-[#63635D] block">Opravljene ure</span>
                  <span className="font-bold tabular-nums">{formatHoursFriendly(balance.workedHours)}</span>
                </div>
                <div>
                  <span className="text-[#63635D] block">Pričakovane ure</span>
                  <span className="font-bold tabular-nums">{formatHoursFriendly(balance.expectedHours)}</span>
                </div>
                <div>
                  <span className="text-[#63635D] block">Dopust {year}</span>
                  <span className="font-bold tabular-nums text-[#3D580B]">
                    {formatMinutesFriendly(leave.remainingMinutes)} ({leave.remainingDays.toLocaleString('sl-SI', { maximumFractionDigits: 2 })} dni)
                  </span>
                </div>
                <div>
                  <span className="text-[#63635D] block">Dodeljen / izkoriščen dopust</span>
                  <span className="font-medium tabular-nums">
                    {formatMinutesFriendly(leave.grantedMinutes)} / {formatMinutesFriendly(leave.usedMinutes)}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[#63635D] block">Izplačilo nadur {year} (dovoljeno {eff.maxAnnualOvertimeHours} h)</span>
                  <span className={`font-bold tabular-nums ${overLimit ? 'text-[#AD3030]' : 'text-[#282824]'}`}>
                    {formatHoursFriendly(overtimePaidHours)}
                  </span>
                  {overLimit && (
                    <span className="text-[11px] text-[#AD3030] flex items-center gap-1 mt-0.5">
                      <AlertTriangle className="w-3 h-3" />
                      Presežena letna omejitev izplačanih nadur.
                    </span>
                  )}
                </div>
              </div>
              <span className="text-[11px] text-[#63635D]">
                Obdobje: {balance.periodStart} – {balance.periodEnd}
              </span>
            </div>
          );
        })}
        {balances.length === 0 && (
          <div className="p-6 text-center text-[13px] text-[#63635D] bg-white rounded-xl border border-[#DEDFD8]">
            Ni izbranih zaposlenih.
          </div>
        )}
      </div>

      {/* New entry form */}
      {showForm && (
        <div className="p-4 rounded-xl border-2 border-[#3D580B]/40 bg-white flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[15px] text-[#282824]">Nov vnos urejanja delovnega časa</h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-[12px] text-[#63635D] hover:text-[#282824]"
            >
              Prekliči
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[13px]">
            <div>
              <label className="font-semibold block mb-1">Zaposleni</label>
              <select
                value={entryOperatorId}
                onChange={(e) => setEntryOperatorId(e.target.value)}
                className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] bg-white"
              >
                {operators.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Vrsta vnosa</label>
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as WorkTimeEntryType)}
                className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] bg-white"
              >
                {ENTRY_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {WORK_TIME_ENTRY_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            {entryType === 'absence' && (
              <div>
                <label className="font-semibold block mb-1">Vrsta odsotnosti</label>
                <select
                  value={entryAbsenceKind}
                  onChange={(e) => setEntryAbsenceKind(e.target.value as AbsenceKind)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] bg-white"
                >
                  {(Object.keys(ABSENCE_KIND_LABELS) as AbsenceKind[]).map((k) => (
                    <option key={k} value={k}>
                      {ABSENCE_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="font-semibold block mb-1">Datum</label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="h-[38px] px-3 w-full rounded border border-[#DEDFD8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold block mb-1">Ure</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={entryHours}
                  onChange={(e) => setEntryHours(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] tabular-nums"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Minute</label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={entryMinutes}
                  onChange={(e) => setEntryMinutes(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] tabular-nums"
                />
              </div>
            </div>
            {entryType === 'hours_correction' && (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={entryNegative}
                    onChange={(e) => setEntryNegative(e.target.checked)}
                    className="accent-[#AD3030]"
                  />
                  Negativna korekcija (zmanjša stanje ur)
                </label>
              </div>
            )}
            <div className={entryType === 'absence' ? 'sm:col-span-2' : ''}>
              <label className="font-semibold block mb-1">Opomba</label>
              <input
                type="text"
                value={entryNote}
                onChange={(e) => setEntryNote(e.target.value)}
                placeholder="npr. Letni dopust, 4 dnevi, bolniška..."
                className="h-[38px] px-3 w-full rounded border border-[#DEDFD8]"
              />
            </div>
          </div>
          <div className="text-[12px] text-[#63635D]">
            {entryType === 'vacation_grant' && 'Določitev dopusta: vpišite skupne ure dopusta (npr. 22 dni × 8 h = 176 h). Za 4 urni delavnik 4 dni = 16 h.'}
            {entryType === 'vacation_use' && 'Koriščenje dopusta: vpišite ure za posamezni dan posebej (npr. 8 h na dan).'}
            {entryType === 'vacation_offset' && 'Pokrivanje minusa ur z dopustom: zmanjša dopust in poveča stanje ur.'}
            {entryType === 'hours_set' && 'Določitev stanja ur: začetno stanje ali prenos iz prejšnjega leta (npr. 15 h 24 min).'}
            {entryType === 'hours_correction' && 'Korekcija stanja ur: popravek obstoječega stanja ur (lahko negativen).'}
            {entryType === 'overtime_payout' && `Izplačilo nadur: zmanjša stanje ur za izplačane nadure. Letna omejitev za izbranega zaposlenega se ne sme preseči (največ 230 h).`}
            {entryType === 'absence' && 'Odsotnost: vpišite za vsak dan posebej (npr. 3 dnevi bolniške = 3 vnosi po 8 h).'}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleAddEntry}
              className="h-[38px] px-5 rounded bg-[#3D580B] text-white text-[13px] font-bold hover:bg-[#314609]"
            >
              Shrani vnos
            </button>
          </div>
        </div>
      )}

      {/* Entries list */}
      <div className="bg-white rounded-xl border border-[#DEDFD8] overflow-hidden">
        <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[15px] text-[#282824]">Vnosi urejanja delovnega časa – {year}</h3>
            <p className="text-[12px] text-[#63635D]">
              Dopust, odsotnosti, določitev in korekcija stanja ur, izplačilo nadur
            </p>
          </div>
          <span className="text-[12px] text-[#63635D]">Zapisov: {sortedEntries.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                <th className="p-3">Datum</th>
                <th className="p-3">Zaposleni</th>
                <th className="p-3">Vrsta vnosa</th>
                <th className="p-3 text-right">Trajanje</th>
                <th className="p-3">Opomba</th>
                <th className="p-3">Vnesel</th>
                <th className="p-3 text-right">Dejanje</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {sortedEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#63635D]">
                    Za izbrano leto ni vnosov. Brez teh vnosov stanje ur in dopusta ni točno.
                  </td>
                </tr>
              ) : (
                sortedEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F7F6F3]">
                    <td className="p-3 tabular-nums whitespace-nowrap">{entry.date}</td>
                    <td className="p-3 whitespace-nowrap">{entry.operatorName}</td>
                    <td className="p-3">
                      {entry.type === 'absence'
                        ? `${WORK_TIME_ENTRY_LABELS.absence} – ${ABSENCE_KIND_LABELS[entry.absenceKind || 'other']}`
                        : WORK_TIME_ENTRY_LABELS[entry.type]}
                    </td>
                    <td className="p-3 text-right tabular-nums font-bold whitespace-nowrap">
                      {formatMinutesFriendly(entry.minutes)} ({formatHoursFriendly(entry.minutes / 60)})
                    </td>
                    <td className="p-3 text-[#63635D]">{entry.note || '—'}</td>
                    <td className="p-3 text-[12px] text-[#63635D]">{entry.createdBy || '—'}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteWorkTimeEntry(entry.id);
                          onShowToast('Vnos je odstranjen.', 'success');
                        }}
                        className="h-[30px] px-2.5 rounded border border-[#AD3030]/30 text-[#AD3030] text-[12px] font-medium hover:bg-[#FDECEC] inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Izbriši
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
