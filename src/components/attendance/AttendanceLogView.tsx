import { useState, useMemo } from 'react';
import { AttendanceRecord, Operator, RestaurantSettings, WorkTimeEntry } from '../../types';
import {
  Clock,
  Coffee,
  CheckCircle2,
  AlertTriangle,
  Download,
  Printer,
  Calendar,
  User,
  Plus,
  Edit2,
  ShieldCheck,
  Search,
  Moon,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  computeRecordTotalsForOperator,
  formatHoursFriendly,
  ATTENDANCE_STATE_LABELS,
  ATTENDANCE_STATE_COLORS,
} from '../../lib/attendance';
import { formatTime, formatDateTime } from '../../storage';
import { formatFixedSl } from '../../lib/totals';
import { Modal } from '../Modal';
import { ManagerPinDialog } from '../ManagerPinDialog';
import { WorkTimeLedgerView } from './WorkTimeLedgerView';
import { WorkTimeReportView } from './WorkTimeReportView';

interface AttendanceLogViewProps {
  attendance: AttendanceRecord[];
  operators: Operator[];
  activeOperator: Operator;
  settings?: RestaurantSettings;
  onOpenKiosk: () => void;
  onUpdateAttendanceRecord?: (
    recordId: string,
    updates: Partial<AttendanceRecord>,
    managerName: string,
    reason: string
  ) => void;
  onExportCSV?: (type: 'attendance' | 'attendance_events' | 'accounting') => void;
  workTimeEntries?: WorkTimeEntry[];
  onAddWorkTimeEntry?: (
    entry: Omit<WorkTimeEntry, 'id' | 'createdAt'> & { createdBy?: string }
  ) => { ok: boolean; message?: string; record?: WorkTimeEntry } | void;
  onDeleteWorkTimeEntry?: (entryId: string) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function AttendanceLogView({
  attendance,
  operators,
  activeOperator,
  settings,
  onOpenKiosk,
  onUpdateAttendanceRecord,
  onExportCSV,
  workTimeEntries,
  onAddWorkTimeEntry,
  onDeleteWorkTimeEntry,
  onShowToast,
}: AttendanceLogViewProps) {
  const [subTab, setSubTab] = useState<'log' | 'ledger' | 'report'>('log');
  const [operatorFilter, setOperatorFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  // Edit record state
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editClockIn, setEditClockIn] = useState('');
  const [editClockOut, setEditClockOut] = useState('');
  const [editBreakMin, setEditBreakMin] = useState('');
  const [editReason, setEditReason] = useState('');

  // Manager PIN authorization state
  const [pinRequest, setPinRequest] = useState<{
    summary: string;
    onApprove: (managerName: string) => void;
  } | null>(null);

  const operatorMap = useMemo(() => new Map(operators.map((o) => [o.id, o])), [operators]);
  const totalsFor = (rec: AttendanceRecord) => computeRecordTotalsForOperator(rec, operatorMap.get(rec.operatorId));

  // Filter attendance records
  const filteredRecords = useMemo(() => {
    return attendance.filter((a) => {
      if (operatorFilter !== 'all' && a.operatorId !== operatorFilter) {
        return false;
      }
      if (monthFilter) {
        const ym = a.clockIn.substring(0, 7);
        if (ym !== monthFilter) return false;
      }
      return true;
    });
  }, [attendance, operatorFilter, monthFilter]);

  // Aggregate stats for filtered period
  const stats = useMemo(() => {
    let totalHrs = 0;
    let regularHrs = 0;
    let overtimeHrs = 0;
    let nightHrs = 0;
    let breakTotalMin = 0;

    filteredRecords.forEach((a) => {
      const totals = totalsFor(a);
      totalHrs += totals.totalHours;
      regularHrs += totals.regularHours;
      overtimeHrs += totals.overtimeHours;
      nightHrs += totals.nightHours;
      breakTotalMin += a.breakMinutes;
    });

    return {
      recordsCount: filteredRecords.length,
      totalHours: Number(totalHrs.toFixed(2)),
      regularHours: Number(regularHrs.toFixed(2)),
      overtimeHours: Number(overtimeHrs.toFixed(2)),
      nightHours: Number(nightHrs.toFixed(2)),
      breakTotalMin,
    };
  }, [filteredRecords]);

  // Currently active workers right now
  const currentlyActiveWorkers = useMemo(() => {
    return attendance.filter((a) => a.state !== 'completed');
  }, [attendance]);

  const toLocalDateTimeInput = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleStartEdit = (rec: AttendanceRecord) => {
    setEditingRecord(rec);
    // Convert ISO to local datetime-local format (avoid UTC shift in CET/CEST)
    setEditClockIn(toLocalDateTimeInput(rec.clockIn));
    setEditClockOut(toLocalDateTimeInput(rec.clockOut));
    setEditBreakMin(String(rec.breakMinutes || 0));
    setEditReason('');
  };

  const handleSaveEdit = () => {
    if (!editingRecord || !onUpdateAttendanceRecord) return;
    if (!editClockIn) {
      onShowToast('Prihod na delo je obvezen podatek', 'error');
      return;
    }
    if (!editReason.trim()) {
      onShowToast('Razlog za popravek s strani vodje je zakonsko obvezen', 'error');
      return;
    }

    const clockInDate = new Date(editClockIn);
    if (!Number.isFinite(clockInDate.getTime())) {
      onShowToast('Vnesite veljaven datum in uro prihoda.', 'error');
      return;
    }
    let clockOutIso: string | null = null;
    if (editClockOut) {
      const clockOutDate = new Date(editClockOut);
      if (!Number.isFinite(clockOutDate.getTime())) {
        onShowToast('Vnesite veljaven datum in uro odhoda.', 'error');
        return;
      }
      if (clockOutDate.getTime() < clockInDate.getTime()) {
        onShowToast('Odhod ne sme biti pred prihodom.', 'error');
        return;
      }
      clockOutIso = clockOutDate.toISOString();
    }

    const executeSave = (managerName: string) => {
      const parsedBreak = parseInt(editBreakMin, 10);
      const updates: Partial<AttendanceRecord> = {
        clockIn: clockInDate.toISOString(),
        clockOut: clockOutIso,
        breakMinutes: !Number.isFinite(parsedBreak) || parsedBreak < 0 ? 0 : parsedBreak,
        state: clockOutIso ? 'completed' : editingRecord.state,
        note: editingRecord.note || 'Urejeno s strani vodje',
      };
      onUpdateAttendanceRecord(editingRecord.id, updates, managerName, editReason.trim());
      setEditingRecord(null);
      onShowToast('Vnos delovnega časa je uspešno posodobljen', 'success');
    };

    if (activeOperator.role !== 'manager') {
      setPinRequest({
        summary: `Popravek delovnega časa: ${editingRecord.operatorName}`,
        onApprove: (mgr) => {
          setPinRequest(null);
          executeSave(mgr);
        },
      });
      return;
    }

    executeSave(activeOperator.name);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Sub-navigation: dnevnik, stanje ur in dopust, poročilo */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F6F3] border border-[#DEDFD8] rounded-lg w-fit">
        {([
          { id: 'log', label: 'Dnevnik prisotnosti' },
          { id: 'ledger', label: 'Stanje ur in dopust' },
          { id: 'report', label: 'Poročilo o delovnem času' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`h-[36px] px-3.5 rounded-md text-[13px] font-semibold transition-colors ${
              subTab === tab.id
                ? 'bg-white text-[#282824] shadow-sm'
                : 'text-[#63635D] hover:text-[#282824]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'ledger' && (
        <WorkTimeLedgerView
          operators={operators}
          attendance={attendance}
          entries={workTimeEntries || []}
          activeOperator={activeOperator}
          settings={settings}
          onAddWorkTimeEntry={onAddWorkTimeEntry || (() => {})}
          onDeleteWorkTimeEntry={onDeleteWorkTimeEntry || (() => {})}
          onShowToast={onShowToast}
        />
      )}

      {subTab === 'report' && (
        <WorkTimeReportView
          operators={operators}
          attendance={attendance}
          entries={workTimeEntries || []}
          settings={settings}
          onExportCSV={(type) => onExportCSV?.(type)}
          onShowToast={onShowToast}
        />
      )}

      {subTab === 'log' && (
      <>
      {/* Top Banner: Real-time Presence Status */}
      <div className="p-4 rounded-xl border border-[#DEDFD8] bg-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EDF3E4] border border-[#3D580B]/30 flex items-center justify-center text-[#3D580B] shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-bold text-[#282824]">
                Trenutno prisotno osebje ({currentlyActiveWorkers.length})
              </h2>
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#EAF5EE] text-[#256044]">
                V ŽIVO
              </span>
            </div>
            <div className="text-[12px] text-[#63635D] mt-0.5 flex flex-wrap gap-x-3 gap-y-1">
              {currentlyActiveWorkers.length === 0 ? (
                <span>Trenutno nihče ni prijavljen na delo.</span>
              ) : (
                currentlyActiveWorkers.map((w) => (
                  <span key={w.id} className="inline-flex items-center gap-1.5 font-medium text-[#282824]">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: ATTENDANCE_STATE_COLORS[w.state].dot }}
                    />
                    {w.operatorName} ({ATTENDANCE_STATE_LABELS[w.state]}) · od {formatTime(w.clockIn)}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            onClick={onOpenKiosk}
            className="flex-1 md:flex-none h-[40px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-bold hover:bg-[#314609] transition-colors flex items-center justify-center gap-1.5"
          >
            <Clock className="w-4 h-4" />
            Registriraj delovni čas (Kiosk)
          </button>
          <button
            type="button"
            onClick={() => onExportCSV?.('attendance')}
            className="h-[40px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-medium hover:bg-[#F7F6F3] transition-colors flex items-center gap-1.5"
            title="Izvozi CSV datoteko po ZEPDSV-A"
          >
            <Download className="w-4 h-4 text-[#63635D]" />
            <span className="hidden sm:inline">Izvozi CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[40px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-medium hover:bg-[#F7F6F3] transition-colors flex items-center gap-1.5"
            title="Natisni uradni list prisotnosti"
          >
            <Printer className="w-4 h-4 text-[#63635D]" />
            <span className="hidden sm:inline">Natisni</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-3.5 rounded-xl border border-[#DEDFD8] bg-[#F7F6F3] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <label className="text-[11px] font-semibold text-[#63635D] block mb-0.5">
              Zaposleni
            </label>
            <select
              value={operatorFilter}
              onChange={(e) => setOperatorFilter(e.target.value)}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824]"
            >
              <option value="all">Vsi zaposleni ({operators.length})</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name} ({op.role === 'manager' ? 'Vodja' : op.role === 'server' ? 'Natakar' : 'Blagajnik'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-[#63635D] block mb-0.5">
              Mesec / obdobje
            </label>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824]"
            />
          </div>
        </div>

        <div className="text-[12px] text-[#63635D]">
          Prikazanih zapisov: <strong className="text-[#282824]">{filteredRecords.length}</strong>
        </div>
      </div>

      {/* Summary KPI Cards for Selected Month */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-3 rounded-lg bg-white border border-[#DEDFD8]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
            Skupaj opravljene ure
          </span>
          <span className="text-[20px] font-bold text-[#282824] tabular-nums">
            {formatHoursFriendly(stats.totalHours)}
          </span>
          <span className="text-[11px] text-[#63635D] block mt-0.5 tabular-nums">
            {formatFixedSl(stats.totalHours)} ur neto
          </span>
        </div>

        <div className="p-3 rounded-lg bg-white border border-[#DEDFD8]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
            Redne ure (do 8h)
          </span>
          <span className="text-[20px] font-bold text-[#256044] tabular-nums">
            {formatHoursFriendly(stats.regularHours)}
          </span>
          <span className="text-[11px] text-[#63635D] block mt-0.5 tabular-nums">
            Osnovna obveznost
          </span>
        </div>

        <div className="p-3 rounded-lg bg-white border border-[#DEDFD8]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
            Opravljene nadure
          </span>
          <span className={`text-[20px] font-bold tabular-nums ${stats.overtimeHours > 0 ? 'text-[#825400]' : 'text-[#63635D]'}`}>
            {formatHoursFriendly(stats.overtimeHours)}
          </span>
          <span className="text-[11px] text-[#63635D] block mt-0.5 tabular-nums">
            {stats.overtimeHours > 0 ? '+ Nadure za obračun' : 'Brez nadur'}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-white border border-[#DEDFD8]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block flex items-center gap-1">
            <Moon className="w-3.5 h-3.5 text-[#3D580B]" />
            Nočne ure (22–06)
          </span>
          <span className="text-[20px] font-bold text-[#3D580B] tabular-nums">
            {formatHoursFriendly(stats.nightHours)}
          </span>
          <span className="text-[11px] text-[#63635D] block mt-0.5 tabular-nums">
            Gostinski dodatek za nočno delo
          </span>
        </div>

        <div className="p-3 rounded-lg bg-white border border-[#DEDFD8] col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block flex items-center gap-1">
            <Coffee className="w-3.5 h-3.5 text-[#825400]" />
            Izraba malice
          </span>
          <span className="text-[20px] font-bold text-[#825400] tabular-nums">
            {stats.breakTotalMin} min
          </span>
          <span className="text-[11px] text-[#63635D] block mt-0.5 tabular-nums">
            Odmori med delovnim časom
          </span>
        </div>
      </div>

      {/* Main Table: Detailed Attendance Log */}
      <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-hidden">
        <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3]">
          <div>
            <h3 className="font-bold text-[15px] text-[#282824]">
              Uradni dnevnik prisotnosti (ZEPDSV-A)
            </h3>
            <p className="text-[12px] text-[#63635D]">
              Beleženje časa prihoda, odhoda, odmora in posebnih pogojev dela
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EDF3E4] text-[#3D580B] text-[11px] font-bold border border-[#3D580B]/25">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zakonodajna usklajenost
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-bold text-[#63635D] uppercase tracking-wider">
                <th className="p-3.5">Datum & Dan</th>
                <th className="p-3.5">Zaposleni</th>
                <th className="p-3.5">Prihod</th>
                <th className="p-3.5">Odhod</th>
                <th className="p-3.5 text-center">Malica</th>
                <th className="p-3.5 text-right">Redne</th>
                <th className="p-3.5 text-right">Nadure</th>
                <th className="p-3.5 text-right">Nočne</th>
                <th className="p-3.5 text-right">Skupaj</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Dejanje</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-[#63635D]">
                    Za izbrano obdobje ni zabeleženih vnosov delovnega časa.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const totals = totalsFor(rec);
                  const isOngoing = rec.state !== 'completed';
                  const dateObj = new Date(rec.clockIn);
                  const dayName = dateObj.toLocaleDateString('sl-SI', { weekday: 'short' });
                  const dateFormatted = dateObj.toLocaleDateString('sl-SI', {
                    day: 'numeric',
                    month: 'numeric',
                    year: 'numeric',
                  });

                  return (
                    <tr key={rec.id} className="hover:bg-[#F7F6F3] transition-colors">
                      <td className="p-3.5 tabular-nums text-[#282824] whitespace-nowrap">
                        <span className="font-semibold">{dateFormatted}</span>{' '}
                        <span className="text-[#63635D] text-[12px] uppercase">({dayName})</span>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-medium text-[#282824]">{rec.operatorName}</div>
                        {rec.correctedBy && (
                          <div className="text-[11px] text-[#825400] flex items-center gap-1">
                            <span>Popravil: {rec.correctedBy}</span>
                          </div>
                        )}
                      </td>

                      <td className="p-3.5 tabular-nums font-semibold text-[#282824] whitespace-nowrap">
                        {formatTime(rec.clockIn)}
                      </td>

                      <td className="p-3.5 tabular-nums whitespace-nowrap">
                        {rec.clockOut ? (
                          <span className="font-semibold text-[#282824]">{formatTime(rec.clockOut)}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#FFF2D1] text-[#825400] animate-pulse">
                            V teku…
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-center tabular-nums whitespace-nowrap">
                        <span className="font-medium text-[#825400]">{rec.breakMinutes} min</span>
                      </td>

                      <td className="p-3.5 text-right tabular-nums text-[#256044] font-semibold whitespace-nowrap">
                        {formatFixedSl(totals.regularHours)} h
                      </td>

                      <td className="p-3.5 text-right tabular-nums whitespace-nowrap">
                        {totals.overtimeHours > 0 ? (
                          <span className="font-bold text-[#AD3030]">+{formatFixedSl(totals.overtimeHours)} h</span>
                        ) : (
                          <span className="text-[#63635D]">–</span>
                        )}
                      </td>

                      <td className="p-3.5 text-right tabular-nums whitespace-nowrap">
                        {totals.nightHours > 0 ? (
                          <span className="font-semibold text-[#3D580B]">{formatFixedSl(totals.nightHours)} h</span>
                        ) : (
                          <span className="text-[#63635D]">–</span>
                        )}
                      </td>

                      <td className="p-3.5 text-right tabular-nums font-bold text-[#282824] whitespace-nowrap">
                        {formatFixedSl(totals.totalHours)} h
                      </td>

                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                          style={{
                            backgroundColor: ATTENDANCE_STATE_COLORS[rec.state].bg,
                            color: ATTENDANCE_STATE_COLORS[rec.state].text,
                          }}
                        >
                          {ATTENDANCE_STATE_LABELS[rec.state]}
                        </span>
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rec)}
                          className="h-[30px] px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1 ml-auto"
                        >
                          <Edit2 className="w-3 h-3 text-[#63635D]" />
                          Uredi
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Record Modal (Manager PIN protected) */}
      <Modal
        open={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        titleId="edit-attendance-title"
        maxWidthClass="max-w-md"
      >
        {editingRecord && (
          <div className="p-6 flex flex-col gap-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <div>
                <h3 id="edit-attendance-title" className="font-bold text-[16px] text-[#282824]">
                  Popravek vnosa delovnega časa
                </h3>
                <span className="text-[12px] text-[#63635D]">
                  Zaposleni: {editingRecord.operatorName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                aria-label="Zapri okno"
                className="text-[#63635D] hover:text-[#282824]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-[13px]">
              <div>
                <label className="font-semibold text-[#282824] block mb-1">
                  Čas prihoda na delo *
                </label>
                <input
                  type="datetime-local"
                  value={editClockIn}
                  onChange={(e) => setEditClockIn(e.target.value)}
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] font-medium"
                />
              </div>

              <div>
                <label className="font-semibold text-[#282824] block mb-1">
                  Čas odhoda z dela
                </label>
                <input
                  type="datetime-local"
                  value={editClockOut}
                  onChange={(e) => setEditClockOut(e.target.value)}
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] font-medium"
                />
                <span className="text-[11px] text-[#63635D] block mt-0.5">
                  Če delavec še dela, pustite prazno.
                </span>
              </div>

              <div>
                <label className="font-semibold text-[#282824] block mb-1">
                  Odmor / Malica (minute)
                </label>
                <input
                  type="number"
                  min="0"
                  max="180"
                  value={editBreakMin}
                  onChange={(e) => setEditBreakMin(e.target.value)}
                  placeholder="30"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="font-semibold text-[#282824] block mb-1">
                  Obvezen razlog za popravek s strani vodje *
                </label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="npr. Pozabljena odjava ob odhodu domov"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#DEDFD8]">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="h-[38px] px-4 rounded border border-[#DEDFD8] text-[13px] font-semibold"
              >
                Prekliči
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="h-[38px] px-5 rounded bg-[#3D580B] text-white text-[13px] font-bold hover:bg-[#314609]"
              >
                Shrani popravek
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Manager PIN Dialog */}
      {pinRequest && (
        <ManagerPinDialog
          open={Boolean(pinRequest)}
          actionSummary={pinRequest.summary}
          operators={operators}
          onApprove={pinRequest.onApprove}
          onCancel={() => setPinRequest(null)}
        />
      )}
      </>
      )}
    </div>
  );
}
