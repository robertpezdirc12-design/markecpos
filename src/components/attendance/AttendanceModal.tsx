import { useState, useMemo } from 'react';
import { Operator, AttendanceRecord, Order } from '../../types';
import {
  Clock,
  Coffee,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Car,
  X,
  User,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import {
  computeAttendanceTotals,
  formatHoursFriendly,
  ATTENDANCE_STATE_LABELS,
  ATTENDANCE_STATE_COLORS,
} from '../../lib/attendance';
import { formatTime, formatDateTime } from '../../storage';

interface AttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  operators: Operator[];
  activeOperator: Operator;
  attendance: AttendanceRecord[];
  orders: Order[];
  onClockIn: (operatorId: string, operatorName: string) => void;
  onStartBreak: (operatorId: string) => void;
  onEndBreak: (operatorId: string) => void;
  onStartBusinessTrip: (operatorId: string) => void;
  onEndBusinessTrip: (operatorId: string) => void;
  onClockOut: (operatorId: string, customBreakMinutes?: number) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function AttendanceModal({
  isOpen,
  onClose,
  operators,
  activeOperator,
  attendance,
  orders,
  onClockIn,
  onStartBreak,
  onEndBreak,
  onStartBusinessTrip,
  onEndBusinessTrip,
  onClockOut,
  onShowToast,
}: AttendanceModalProps) {
  const [selectedOperatorId, setSelectedOperatorId] = useState<string>(activeOperator.id);
  const [pinInput, setPinInput] = useState('');
  const [isPinVerified, setIsPinVerified] = useState(false);
  const [confirmClockOutModal, setConfirmClockOutModal] = useState(false);

  // Selected operator object
  const targetOperator = useMemo(() => {
    return operators.find((op) => op.id === selectedOperatorId) || activeOperator;
  }, [operators, selectedOperatorId, activeOperator]);

  // Find latest active or today's attendance record for the target operator
  const activeRecord = useMemo(() => {
    return attendance.find(
      (a) => a.operatorId === targetOperator.id && a.state !== 'completed'
    );
  }, [attendance, targetOperator.id]);

  const lastCompletedRecord = useMemo(() => {
    return attendance.find(
      (a) => a.operatorId === targetOperator.id && a.state === 'completed'
    );
  }, [attendance, targetOperator.id]);

  // Check if selected operator has open orders in register
  const openOrdersForOperator = useMemo(() => {
    return orders.filter(
      (o) =>
        o.operatorId === targetOperator.id &&
        o.serviceStatus !== 'closed' &&
        o.serviceStatus !== 'canceled' &&
        o.serviceStatus !== 'draft'
    );
  }, [orders, targetOperator.id]);

  if (!isOpen) return null;

  // Real-time calculation for active record
  const currentMetrics = activeRecord
    ? computeAttendanceTotals(activeRecord.clockIn, null, activeRecord.breakMinutes)
    : null;

  const currentState = activeRecord ? activeRecord.state : 'completed';
  const stateColor = ATTENDANCE_STATE_COLORS[currentState];

  const handleOperatorChange = (opId: string) => {
    setSelectedOperatorId(opId);
    setPinInput('');
    setIsPinVerified(false);
    setConfirmClockOutModal(false);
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

  // Actions
  const handleActionClockIn = () => {
    onClockIn(targetOperator.id, targetOperator.name);
    onShowToast(`Prihod zabeležen: ${targetOperator.name}`, 'success');
  };

  const handleActionStartBreak = () => {
    onStartBreak(targetOperator.id);
    onShowToast(`${targetOperator.name} je odšel/la na malico (odmor)`, 'success');
  };

  const handleActionEndBreak = () => {
    onEndBreak(targetOperator.id);
    onShowToast(`${targetOperator.name} se je vrnil/a iz malice`, 'success');
  };

  const handleActionStartBusinessTrip = () => {
    onStartBusinessTrip(targetOperator.id);
    onShowToast(`${targetOperator.name}: zabeležen službeni izhod`, 'success');
  };

  const handleActionEndBusinessTrip = () => {
    onEndBusinessTrip(targetOperator.id);
    onShowToast(`${targetOperator.name}: zabeležena vrnitev s službene poti`, 'success');
  };

  const handleInitiateClockOut = () => {
    if (openOrdersForOperator.length > 0) {
      setConfirmClockOutModal(true);
      return;
    }
    executeClockOut();
  };

  const executeClockOut = () => {
    onClockOut(targetOperator.id);
    setConfirmClockOutModal(false);
    onShowToast(`Odhod zabeležen: ${targetOperator.name}`, 'success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
      <div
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
              <h2 className="text-[17px] font-bold text-[#282824]">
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
            aria-label="Zapri"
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
                  <span className="text-[11px] text-[#63635D] block">Čas malice:</span>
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
                    {formatHoursFriendly(lastCompletedRecord.regularHours + lastCompletedRecord.overtimeHours)}).
                  </span>
                ) : (
                  <span>Zaposleni danes še ni zabeležil prihoda.</span>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons Matrix with Advantik State Machine */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#63635D]">
              Dogodki delovnega časa
            </span>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Prihod na delo */}
              <button
                type="button"
                disabled={currentState !== 'completed'}
                onClick={handleActionClockIn}
                className="h-[52px] rounded-lg border border-[#256044]/30 bg-[#EAF5EE] text-[#256044] font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-[#d6ecdd] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <CheckCircle2 className="w-5 h-5 text-[#256044]" />
                Prihod na delo
              </button>

              {/* Odhod z dela */}
              <button
                type="button"
                disabled={currentState === 'completed'}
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
                  Konec malice · Vrnitev na delo
                </button>
              ) : (
                <button
                  type="button"
                  disabled={currentState !== 'present'}
                  onClick={handleActionStartBreak}
                  className="h-[48px] rounded-lg border border-[#DEDFD8] bg-white text-[#825400] font-semibold text-[13px] flex items-center justify-center gap-2 hover:bg-[#FFF2D1]/60 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  <Coffee className="w-4 h-4" />
                  Odhod na malico (odmor)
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
        <div className="px-6 py-3.5 bg-[#F7F6F3] border-t border-[#DEDFD8] flex items-center justify-between text-[12px] text-[#63635D]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#3D580B]" />
            ZEPDSV-A skladno beleženje
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold hover:bg-[#F7F6F3]"
          >
            Zapri
          </button>
        </div>
      </div>

      {/* Warning confirmation if waiter has open orders before clock-out */}
      {confirmClockOutModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white rounded-xl border border-[#AD3030]/40 w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center gap-3 text-[#AD3030]">
              <div className="w-10 h-10 rounded-full bg-[#FDECEC] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-[16px] text-[#282824]">
                  Opozorilo pred odhodom z dela!
                </h3>
                <span className="text-[12px] text-[#63635D]">
                  Advantik varnostni mehanizem
                </span>
              </div>
            </div>

            <div className="text-[13px] text-[#282824] space-y-2">
              <p>
                Zaposleni <strong>{targetOperator.name}</strong> ima v sistemu še{' '}
                <strong>{openOrdersForOperator.length}</strong> odprtih naročil:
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
                onClick={executeClockOut}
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
