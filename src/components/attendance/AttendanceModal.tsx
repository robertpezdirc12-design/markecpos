import { useState, useMemo, useEffect } from 'react';
import {
  Operator,
  AttendanceRecord,
  Order,
  RestaurantSettings,
  WorkTimeEntry,
} from '../../types';
import {
  Clock,
  Coffee,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Car,
  X,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  computeRecordTotalsForOperator,
  formatHoursFriendly,
  ATTENDANCE_STATE_LABELS,
  ATTENDANCE_STATE_COLORS,
  evaluateWorkTimeControl,
  getEffectiveEmployment,
  maxAllowedBreakMinutes,
  canViewMyWorkToday,
  EMPLOYMENT_TYPE_LABELS,
} from '../../lib/attendance';
import { formatTime, formatDateTime } from '../../storage';
import { pluralOpenOrders } from '../../lib/plural';
import { MyWorkView } from './MyWorkView';
import { WorkTimeLedgerView } from './WorkTimeLedgerView';

interface ClockInResult {
  ok: boolean;
  message?: string;
  warning?: string;
}

interface ClockOutResult {
  ok: boolean;
  message?: string;
}

interface AttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  operators: Operator[];
  activeOperator: Operator;
  attendance: AttendanceRecord[];
  orders: Order[];
  settings?: RestaurantSettings;
  workTimeEntries?: WorkTimeEntry[];
  onClockIn: (operatorId: string, operatorName: string) => ClockInResult;
  onStartBreak: (operatorId: string) => void;
  onEndBreak: (operatorId: string) => void;
  onStartBusinessTrip: (operatorId: string) => void;
  onEndBusinessTrip: (operatorId: string) => void;
  onClockOut: (
    operatorId: string,
    customBreakMinutes?: number,
    breakSource?: 'manual' | 'ask_on_exit'
  ) => ClockOutResult | void;
  onAddWorkTimeEntry?: (
    entry: Omit<WorkTimeEntry, 'id' | 'createdAt'> & { createdBy?: string }
  ) => { ok: boolean; message?: string; record?: WorkTimeEntry } | void;
  onDeleteWorkTimeEntry?: (entryId: string) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function AttendanceModal({
  isOpen,
  onClose,
  operators,
  activeOperator,
  attendance,
  orders,
  settings,
  workTimeEntries,
  onClockIn,
  onStartBreak,
  onEndBreak,
  onStartBusinessTrip,
  onEndBusinessTrip,
  onClockOut,
  onAddWorkTimeEntry,
  onDeleteWorkTimeEntry,
  onShowToast,
}: AttendanceModalProps) {
  const [selectedOperatorId, setSelectedOperatorId] = useState<string>(activeOperator.id);
  const [pinInput, setPinInput] = useState('');
  const [isPinVerified, setIsPinVerified] = useState(false);
  const [confirmClockOutModal, setConfirmClockOutModal] = useState(false);
  const [breakPrompt, setBreakPrompt] = useState<{
    grossHours: number;
    maxMinutes: number;
    entered: number;
  } | null>(null);
  const [showMyWork, setShowMyWork] = useState<0 | 1 | null>(null);
  const [showLedger, setShowLedger] = useState(false);
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (!isOpen) return;
    setSelectedOperatorId(activeOperator.id);
    setPinInput('');
    setIsPinVerified(false);
    setConfirmClockOutModal(false);
    setBreakPrompt(null);
    setShowMyWork(null);
    setShowLedger(false);
    setNowIso(new Date().toISOString());
  }, [isOpen, activeOperator.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (breakPrompt) setBreakPrompt(null);
      else if (confirmClockOutModal) setConfirmClockOutModal(false);
      else if (showMyWork !== null) setShowMyWork(null);
      else if (showLedger) setShowLedger(false);
      else onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, breakPrompt, confirmClockOutModal, showMyWork, showLedger, onClose]);

  const targetOperator = useMemo(() => {
    return operators.find((op) => op.id === selectedOperatorId) || activeOperator;
  }, [operators, selectedOperatorId, activeOperator]);

  const effectiveEmployment = useMemo(
    () => getEffectiveEmployment(targetOperator),
    [targetOperator]
  );

  const activeRecord = useMemo(() => {
    return attendance.find(
      (a) => a.operatorId === targetOperator.id && a.state !== 'completed'
    );
  }, [attendance, targetOperator.id]);

  const lastCompletedRecord = useMemo(() => {
    const done = attendance
      .filter((a) => a.operatorId === targetOperator.id && a.state === 'completed' && a.clockOut)
      .slice()
      .sort((a, b) => new Date(b.clockOut || 0).getTime() - new Date(a.clockOut || 0).getTime());
    return done[0];
  }, [attendance, targetOperator.id]);

  const openOrdersForOperator = useMemo(() => {
    return orders.filter(
      (o) =>
        o.operatorId === targetOperator.id &&
        o.serviceStatus !== 'closed' &&
        o.serviceStatus !== 'canceled' &&
        o.serviceStatus !== 'draft'
    );
  }, [orders, targetOperator.id]);

  const evaluation = useMemo(
    () => evaluateWorkTimeControl(targetOperator, attendance, nowIso, settings),
    [targetOperator, attendance, nowIso, settings]
  );

  if (!isOpen) return null;

  const currentMetrics = activeRecord
    ? computeRecordTotalsForOperator(activeRecord, targetOperator, null)
    : null;

  const currentState = activeRecord ? activeRecord.state : 'completed';
  const stateColor = ATTENDANCE_STATE_COLORS[currentState];

  const isManager = activeOperator.role === 'manager';
  const myWorkAllowed = isManager || canViewMyWorkToday(settings);

  const handleOperatorChange = (opId: string) => {
    setSelectedOperatorId(opId);
    setPinInput('');
    setIsPinVerified(false);
    setConfirmClockOutModal(false);
    setBreakPrompt(null);
    setNowIso(new Date().toISOString());
  };

  const handleVerifyPin = () => {
    if (pinInput.trim() === targetOperator.pin) {
      setIsPinVerified(true);
      onShowToast(`PIN potrjen: ${targetOperator.name}`, 'success');
    } else {
      onShowToast('Napačna koda PIN', 'error');
      setPinInput('');
    }
  };

  const handleActionClockIn = () => {
    const res = onClockIn(targetOperator.id, targetOperator.name);
    if (!res.ok) {
      onShowToast(res.message || 'Prihod ni dovoljen.', 'error');
      return;
    }
    if (res.warning) {
      onShowToast(`Opozorilo: ${res.warning}`, 'warning');
    }
    onShowToast(`Prihod zabeležen: ${targetOperator.name}`, 'success');
  };

  const handleActionStartBreak = () => {
    onStartBreak(targetOperator.id);
    onShowToast(`${targetOperator.name} je odšel/la na malico (odmor)`, 'success');
  };

  const handleActionEndBreak = () => {
    const rec = attendance.find(
      (a) => a.operatorId === targetOperator.id && a.state === 'on_break'
    );
    if (rec) {
      const nowMs = Date.now();
      const rawStartMs = rec.breakStart ? new Date(rec.breakStart).getTime() : nowMs;
      const startMs = Number.isFinite(rawStartMs) ? rawStartMs : nowMs;
      const rawClockInMs = new Date(rec.clockIn).getTime();
      const clockInMs = Number.isFinite(rawClockInMs) ? rawClockInMs : nowMs;
      const elapsedMin = Math.max(1, Math.round((nowMs - startMs) / 60000));
      const grossHours = Math.max(0, (nowMs - clockInMs) / 3600000);
      const allowedMin = maxAllowedBreakMinutes(grossHours, targetOperator);
      if (elapsedMin > allowedMin) {
        onShowToast(
          `Odmor (${elapsedMin} min) presega plačani odmor (${allowedMin} min) za ${elapsedMin - allowedMin} min. Presežek se odšteje od opravljenih ur in se izkaže kot prekoračen odmor.`,
          'warning'
        );
      } else {
        onShowToast(`${targetOperator.name} se je vrnil/a z malice`, 'success');
      }
    }
    onEndBreak(targetOperator.id);
  };

  const handleActionStartBusinessTrip = () => {
    onStartBusinessTrip(targetOperator.id);
    onShowToast(`${targetOperator.name}: zabeležen službeni izhod`, 'success');
  };

  const handleActionEndBusinessTrip = () => {
    onEndBusinessTrip(targetOperator.id);
    onShowToast(`${targetOperator.name}: zabeležena vrnitev s službene poti`, 'success');
  };

  const executeClockOut = (
    customBreakMinutes?: number,
    breakSource?: 'manual' | 'ask_on_exit'
  ) => {
    const res = onClockOut(targetOperator.id, customBreakMinutes, breakSource);
    if (res && res.ok === false) {
      onShowToast(res.message || 'Odhod ni uspel.', 'error');
      return;
    }
    setConfirmClockOutModal(false);
    setBreakPrompt(null);
    onShowToast(`Odhod zabeležen: ${targetOperator.name}`, 'success');
  };

  const handleInitiateClockOut = () => {
    if (openOrdersForOperator.length > 0) {
      if (settings?.preventClockOutWithOpenOrders) {
        onShowToast(
          `Odhod ni mogoč: ${targetOperator.name} ima še ${openOrdersForOperator.length} ${pluralOpenOrders(openOrdersForOperator.length)}. Najprej jih zaključite ali prenesite drugemu natakarju.`,
          'error'
        );
        return;
      }
      setConfirmClockOutModal(true);
      return;
    }
    proceedToBreakOrClockOut();
  };

  const proceedToBreakOrClockOut = () => {
    if (!activeRecord) {
      executeClockOut();
      return;
    }
    const freshNowIso = new Date().toISOString();
    setNowIso(freshNowIso);
    const grossHours = Math.max(
      0,
      (new Date(freshNowIso).getTime() - new Date(activeRecord.clockIn).getTime()) / 3600000
    );
    const alreadyHasBreak =
      (activeRecord.breakMinutes || 0) > 0 || Boolean(activeRecord.breakStart);
    if (settings?.workTimeBreakMode === 'ask_on_exit' && !alreadyHasBreak) {
      const maxMinutes = maxAllowedBreakMinutes(grossHours, targetOperator);
      setBreakPrompt({
        grossHours: Number(grossHours.toFixed(2)),
        maxMinutes,
        entered: 0,
      });
      return;
    }
    executeClockOut();
  };

  const handleConfirmBreakPrompt = () => {
    if (!breakPrompt) return;
    const minutes = Math.max(
      0,
      Math.min(breakPrompt.maxMinutes, Math.round(Number(breakPrompt.entered) || 0))
    );
    executeClockOut(minutes, 'ask_on_exit');
  };

  if (showMyWork !== null) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowMyWork(null);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-mywork-title"
          className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-4xl overflow-hidden flex flex-col my-8 max-h-[90vh]"
          style={{ boxShadow: '0 8px 30px rgba(35,30,20,0.18)' }}
        >
          <div className="px-6 py-4 bg-[#F7F6F3] border-b border-[#DEDFD8] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#EDF3E4] border border-[#3D580B]/30 flex items-center justify-center text-[#3D580B]">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 id="attendance-mywork-title" className="text-[17px] font-bold text-[#282824]">Moje delo</h2>
                <p className="text-[12px] text-[#63635D]">
                  Tekoči in prejšnji mesec · stanje ur · preostali dopust
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowMyWork(null)}
              className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50 transition-colors"
              aria-label="Nazaj"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto">
            <MyWorkView
              operator={targetOperator}
              attendance={attendance}
              entries={workTimeEntries || []}
              settings={settings}
              initialMonthOffset={showMyWork}
            />
          </div>
          <div className="px-6 py-3.5 bg-[#F7F6F3] border-t border-[#DEDFD8] flex justify-end">
            <button
              type="button"
              onClick={() => setShowMyWork(null)}
              className="h-[36px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold hover:bg-[#F7F6F3]"
            >
              Nazaj
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (showLedger) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowLedger(false);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-ledger-title"
          className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-6xl overflow-hidden flex flex-col my-8 max-h-[92vh]"
          style={{ boxShadow: '0 8px 30px rgba(35,30,20,0.18)' }}
        >
          <div className="px-6 py-4 bg-[#F7F6F3] border-b border-[#DEDFD8] flex items-center justify-between">
            <div>
              <h2 id="attendance-ledger-title" className="text-[17px] font-bold text-[#282824]">Druge registracije delovnega časa</h2>
              <p className="text-[12px] text-[#63635D]">
                Koriščenje dopusta, odsotnosti, določitev in korekcija stanja ur, izplačilo nadur
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLedger(false)}
              className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50 transition-colors"
              aria-label="Nazaj"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto">
            <WorkTimeLedgerView
              operators={operators}
              attendance={attendance}
              entries={workTimeEntries || []}
              activeOperator={targetOperator}
              settings={settings}
              onAddWorkTimeEntry={onAddWorkTimeEntry || (() => ({ ok: true }))}
              onDeleteWorkTimeEntry={onDeleteWorkTimeEntry || (() => undefined)}
              onShowToast={onShowToast}
            />
          </div>
          <div className="px-6 py-3.5 bg-[#F7F6F3] border-t border-[#DEDFD8] flex justify-end">
            <button
              type="button"
              onClick={() => setShowLedger(false)}
              className="h-[36px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold hover:bg-[#F7F6F3]"
            >
              Nazaj
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !breakPrompt && !confirmClockOutModal) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-modal-title"
        className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-lg overflow-hidden flex flex-col my-8"
        style={{ boxShadow: '0 8px 30px rgba(35,30,20,0.18)' }}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#F7F6F3] border-b border-[#DEDFD8] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#EDF3E4] border border-[#3D580B]/30 flex items-center justify-center text-[#3D580B]">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 id="attendance-modal-title" className="text-[17px] font-bold text-[#282824]">
                Registracija delovnega časa
              </h2>
              <p className="text-[12px] text-[#63635D]">
                Skladno z ZEPDSV-A · Prihodi, odmori in zaključki
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50 transition-colors"
            aria-label="Zapri evidenco delovnega časa"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-5">
          {/* Operator Selection Tabs */}
          <div>
            <label className="text-[12px] font-bold uppercase tracking-wider text-[#63635D] block mb-2">
              Izbira zaposlenega
            </label>
            <div className="grid grid-cols-3 gap-2">
              {operators.map((op) => {
                const isSelected = op.id === targetOperator.id;
                const opActive = attendance.find(
                  (a) => a.operatorId === op.id && a.state !== 'completed'
                );
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => handleOperatorChange(op.id)}
                    className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                      isSelected
                        ? 'border-[#3D580B] bg-[#EDF3E4] shadow-sm'
                        : 'border-[#DEDFD8] bg-white hover:bg-[#F7F6F3]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[13px] text-[#282824] truncate">
                        {op.name}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 ml-1"
                        style={{
                          backgroundColor: opActive
                            ? opActive.state === 'on_break'
                              ? '#825400'
                              : '#256044'
                            : '#DEDFD8',
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-[#63635D] mt-1">
                      {op.role === 'manager'
                        ? 'Vodja'
                        : op.role === 'server'
                        ? 'Natakar'
                        : 'Blagajnik'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current Status Card for Selected Operator */}
          <div className="p-4 rounded-xl border border-[#DEDFD8] bg-[#F7F6F3] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#63635D]">Trenutni status:</span>
              <span
                className="px-2.5 py-1 rounded-full text-[12px] font-bold flex items-center gap-1.5"
                style={{ backgroundColor: stateColor.bg, color: stateColor.text }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: stateColor.dot }}
                />
                {ATTENDANCE_STATE_LABELS[currentState]}
              </span>
            </div>

            {activeRecord ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#DEDFD8] text-[13px]">
                <div>
                  <span className="text-[11px] text-[#63635D] block">Prihod:</span>
                  <span className="font-bold tabular-nums text-[#282824]">
                    {formatTime(activeRecord.clockIn)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-[#63635D] block">Čas odmora:</span>
                  <span className="font-bold tabular-nums text-[#825400]">
                    {activeRecord.breakMinutes} min
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-[#63635D] block">Skupaj opravljeno:</span>
                  <span className="font-bold tabular-nums text-[#256044]">
                    {currentMetrics ? formatHoursFriendly(currentMetrics.totalHours) : '–'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-[12px] text-[#63635D] pt-1 border-t border-[#DEDFD8]">
                {lastCompletedRecord ? (
                  <span>
                    Zadnji odhod: {formatDateTime(lastCompletedRecord.clockOut || '')} (
                    {formatHoursFriendly(
                      lastCompletedRecord.regularHours + lastCompletedRecord.overtimeHours
                    )}
                    ).
                  </span>
                ) : (
                  <span>Zaposleni danes še ni zabeležil prihoda.</span>
                )}
              </div>
            )}

            <div className="text-[11px] text-[#63635D] flex flex-wrap gap-x-3 gap-y-1 pt-2 border-t border-[#DEDFD8]">
              <span>
                Tip: <strong className="text-[#282824]">{EMPLOYMENT_TYPE_LABELS[effectiveEmployment.employmentType]}</strong>
              </span>
              <span>
                Dnevni normativ: <strong className="text-[#282824]">{effectiveEmployment.normHours} h</strong>
              </span>
              <span>
                Omejitev dnevno: <strong className="text-[#282824]">{formatHoursFriendly(evaluation.dailyLimitHours)}</strong>
              </span>
              <span>
                Počitek med dnevi: <strong className="text-[#282824]">{formatHoursFriendly(evaluation.minRestHours)}</strong>
              </span>
            </div>
          </div>

          {/* Work-time control warnings */}
          {(evaluation.violations.length > 0 || openOrdersForOperator.length > 0) && (
            <div
              className={`p-3 rounded-lg border text-[12px] flex flex-col gap-1 ${
                evaluation.blocked
                  ? 'border-[#AD3030]/40 bg-[#FDECEC] text-[#AD3030]'
                  : 'border-[#825400]/40 bg-[#FFF2D1] text-[#825400]'
              }`}
            >
              {evaluation.violations.map((v, i) => (
                <span key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {v.message}
                    {evaluation.blocked
                      ? ' Prihod in izdaja računa sta prepovedana.'
                      : ' Delo je dovoljeno, upoštevajte omejitev.'}
                  </span>
                </span>
              ))}
              {settings?.preventClockOutWithOpenOrders && openOrdersForOperator.length > 0 && (
                <span className="flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Odprtih naročil: {openOrdersForOperator.length}. Odhod z dela ni mogoč, dokler jih ne zaključite.
                  </span>
                </span>
              )}
            </div>
          )}

          {/* Action Buttons Matrix with Advantik State Machine */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#63635D]">
              Dogodki delovnega časa
            </span>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Prihod na delo */}
              <button
                type="button"
                disabled={currentState !== 'completed' || evaluation.blocked}
                onClick={handleActionClockIn}
                className="h-[52px] rounded-lg border border-[#256044]/30 bg-[#EAF5EE] text-[#256044] font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-[#d6ecdd] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <CheckCircle2 className="w-5 h-5 text-[#256044]" />
                Prihod na delo
              </button>

              {/* Odhod z dela */}
              <button
                type="button"
                disabled={
                  currentState === 'completed' ||
                  currentState === 'on_break' ||
                  currentState === 'on_business_trip'
                }
                title={
                  currentState === 'on_break'
                    ? 'Najprej se vrnite iz odmora'
                    : currentState === 'on_business_trip'
                    ? 'Najprej se vrnite s službene poti'
                    : undefined
                }
                onClick={handleInitiateClockOut}
                className="h-[52px] rounded-lg border border-[#AD3030]/30 bg-[#FDECEC] text-[#AD3030] font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-[#fbd6d6] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <LogOut className="w-5 h-5 text-[#AD3030]" />
                Odhod z dela
              </button>

              {/* Malica / Odmor */}
              {currentState === 'on_break' ? (
                <button
                  type="button"
                  onClick={handleActionEndBreak}
                  className="col-span-2 h-[48px] rounded-lg border-2 border-[#825400] bg-[#FFF2D1] text-[#825400] font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-[#fae6b1] transition-colors"
                >
                  <Coffee className="w-5 h-5" />
                  Konec odmora · Vrnitev na delo
                </button>
              ) : (
                <button
                  type="button"
                  disabled={currentState !== 'present'}
                  onClick={handleActionStartBreak}
                  className="h-[48px] rounded-lg border border-[#DEDFD8] bg-white text-[#825400] font-semibold text-[13px] flex items-center justify-center gap-2 hover:bg-[#FFF2D1]/60 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  <Coffee className="w-4 h-4" />
                  Odhod na odmor
                </button>
              )}

              {/* Službeni izhod */}
              {currentState === 'on_business_trip' ? (
                <button
                  type="button"
                  onClick={handleActionEndBusinessTrip}
                  className="col-span-2 h-[48px] rounded-lg border-2 border-[#3D580B] bg-[#EDF3E4] text-[#3D580B] font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-[#e0eccd] transition-colors"
                >
                  <Car className="w-5 h-5" />
                  Vrnitev s službene poti
                </button>
              ) : currentState !== 'on_break' ? (
                <button
                  type="button"
                  disabled={currentState !== 'present'}
                  onClick={handleActionStartBusinessTrip}
                  className="h-[48px] rounded-lg border border-[#DEDFD8] bg-white text-[#282824] font-semibold text-[13px] flex items-center justify-center gap-2 hover:bg-[#F7F6F3] disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  <Car className="w-4 h-4 text-[#63635D]" />
                  Službeni izhod
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#F7F6F3] border-t border-[#DEDFD8] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#63635D]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 mr-1">
              <ShieldCheck className="w-4 h-4 text-[#3D580B]" />
              ZEPDSV-A skladno beleženje
            </span>
            {myWorkAllowed && (
              <>
                <button
                  type="button"
                  onClick={() => setShowMyWork(0)}
                  className="h-[32px] px-3 rounded-md border border-[#3D580B]/40 bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold hover:bg-[#E3ECCF]"
                >
                  Moje delo – tekoči mesec
                </button>
                <button
                  type="button"
                  onClick={() => setShowMyWork(1)}
                  className="h-[32px] px-3 rounded-md border border-[#3D580B]/40 bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold hover:bg-[#E3ECCF]"
                >
                  Moje delo – pretekli mesec
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowLedger(true)}
              className="h-[32px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[12px] font-semibold hover:bg-[#F7F6F3]"
            >
              Druge registracije delovnega časa
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold hover:bg-[#F7F6F3]"
          >
            Zapri
          </button>
        </div>
      </div>

      {/* Break prompt at clock-out (mode b) */}
      {breakPrompt && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBreakPrompt(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="attendance-break-title"
            className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center gap-3 text-[#825400]">
              <div className="w-10 h-10 rounded-full bg-[#FFF2D1] flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <h3 id="attendance-break-title" className="font-bold text-[16px] text-[#282824]">
                  Koliko odmora ste izrabili?
                </h3>
                <span className="text-[12px] text-[#63635D]">
                  {targetOperator.name} · čas na delu {formatHoursFriendly(breakPrompt.grossHours)}
                </span>
              </div>
            </div>

            <div className="text-[13px] text-[#282824] space-y-2">
              <p>
                Za evidentiranje odmora vpišite minute odmora med delom. Največ{' '}
                <strong>{breakPrompt.maxMinutes} min</strong> za ta delovni čas.
              </p>
              <div>
                <label className="font-semibold block mb-1">Izkoriščen odmor (minute)</label>
                <input
                  type="number"
                  min={0}
                  max={breakPrompt.maxMinutes}
                  value={breakPrompt.entered}
                  onChange={(e) =>
                    setBreakPrompt((prev) =>
                      prev ? { ...prev, entered: Number(e.target.value) || 0 } : prev
                    )
                  }
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px] font-bold tabular-nums"
                />
                <span className="text-[11px] text-[#63635D] block mt-0.5">
                  Dovoljeno: 0–{breakPrompt.maxMinutes} min (prekoračitev se samodejno omeji).
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#DEDFD8]">
              <button
                type="button"
                onClick={() => setBreakPrompt(null)}
                className="h-[38px] px-4 rounded-md border border-[#DEDFD8] text-[13px] font-semibold"
              >
                Prekliči
              </button>
              <button
                type="button"
                onClick={handleConfirmBreakPrompt}
                className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609]"
              >
                Zaključi odhod
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warning confirmation if waiter has open orders before clock-out */}
      {confirmClockOutModal && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmClockOutModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="attendance-clockout-title"
            className="bg-white rounded-xl border border-[#AD3030]/40 w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center gap-3 text-[#AD3030]">
              <div className="w-10 h-10 rounded-full bg-[#FDECEC] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 id="attendance-clockout-title" className="font-bold text-[16px] text-[#282824]">
                  Opozorilo pred odhodom z dela!
                </h3>
                <span className="text-[12px] text-[#63635D]">Varnostni mehanizem</span>
              </div>
            </div>

            <div className="text-[13px] text-[#282824] space-y-2">
              <p>
                Zaposleni <strong>{targetOperator.name}</strong> ima v sistemu še{' '}
                <strong>{openOrdersForOperator.length}</strong>{' '}
                {pluralOpenOrders(openOrdersForOperator.length)}:
              </p>
              <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] max-h-32 overflow-y-auto space-y-1">
                {openOrdersForOperator.map((o) => (
                  <div key={o.id} className="flex justify-between text-[12px]">
                    <span className="font-medium">
                      {o.type === 'dine_in' ? `Miza ${o.tableNumber}` : 'Za s seboj'} (#{o.orderNumber})
                    </span>
                    <span className="text-[#63635D]">{o.serviceStatus}</span>
                  </div>
                ))}
              </div>
              <p className="text-[12px] text-[#63635D]">
                Priporočamo, da račune zaključite ali prenesete mize drugemu natakarju z gumbom
                »Prenesi natakarju«.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#DEDFD8]">
              <button
                type="button"
                onClick={() => setConfirmClockOutModal(false)}
                className="h-[38px] px-4 rounded-md border border-[#DEDFD8] text-[13px] font-semibold"
              >
                Prekliči in uredi mize
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClockOutModal(false);
                  proceedToBreakOrClockOut();
                }}
                className="h-[38px] px-4 rounded-md bg-[#AD3030] text-white text-[13px] font-semibold hover:bg-[#8f2525]"
              >
                Vseeno zaključi odhod
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
