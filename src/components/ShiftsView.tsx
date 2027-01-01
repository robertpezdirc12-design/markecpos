import { useEffect, useState, useMemo } from 'react';
import { Shift, Operator, Order, CashMovement, RestaurantSettings, AttendanceRecord, WorkTimeEntry } from '../types';
import { computeShiftAggregates, formatCents, formatDateTime, formatTime } from '../storage';
import { parseEurToCents } from '../lib/totals';
import { validateCashMovement } from '../lib/cashMovement';
import { getFiscalCountry } from '../lib/fiscal';
import { 
  Clock, 
  DollarSign, 
  AlertTriangle, 
  CheckCircle2, 
  PlusCircle, 
  MinusCircle, 
  FileText, 
  Printer, 
  Download, 
  Calendar,
  User,
  Users,
  ExternalLink,
  X
} from 'lucide-react';
import { AttendanceLogView } from './attendance/AttendanceLogView';

interface ShiftsViewProps {
  shifts: Shift[];
  currentShift: Shift | undefined;
  activeOperator: Operator;
  orders: Order[];
  settings?: RestaurantSettings;
  onOpenShift: (openingFloatCents: number, notes: string) => void;
  onCloseShift: (countedCashCents: number, closingNotes: string) => void;
  onAddCashMovement: (type: 'paid_in' | 'paid_out', amountCents: number, reason: string) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
  // Attendance props (ZEPDSV-A)
  attendance?: AttendanceRecord[];
  operators?: Operator[];
  onOpenAttendanceKiosk?: () => void;
  onUpdateAttendanceRecord?: (
    recordId: string,
    updates: Partial<AttendanceRecord>,
    managerName: string,
    reason: string
  ) => void;
  onExportCSV?: (
    type:
      | 'orders'
      | 'history'
      | 'payments'
      | 'shifts'
      | 'menu'
      | 'customers'
      | 'attendance'
      | 'attendance_events'
      | 'accounting'
  ) => void;
  workTimeEntries?: WorkTimeEntry[];
  onAddWorkTimeEntry?: (
    entry: Omit<WorkTimeEntry, 'id' | 'createdAt'> & { createdBy?: string }
  ) => { ok: boolean; message?: string; record?: WorkTimeEntry } | void;
  onDeleteWorkTimeEntry?: (entryId: string) => void;
}

export function ShiftsView({
  shifts,
  currentShift,
  activeOperator,
  orders,
  settings,
  onOpenShift,
  onCloseShift,
  onAddCashMovement,
  onShowToast,
  attendance,
  operators,
  onOpenAttendanceKiosk,
  onUpdateAttendanceRecord,
  onExportCSV,
  workTimeEntries,
  onAddWorkTimeEntry,
  onDeleteWorkTimeEntry,
}: ShiftsViewProps) {
  // Tab state: Shifts vs Attendance (ZEPDSV-A)
  const [activeTab, setActiveTab] = useState<'shifts' | 'attendance'>('shifts');

  const activeStaffCount = useMemo(() => {
    return (attendance || []).filter(
      (r) => r.state === 'present' || r.state === 'on_break' || r.state === 'on_business_trip'
    ).length;
  }, [attendance]);

  // Modal states
  const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState(false);
  const [openingFloatDollars, setOpeningFloatDollars] = useState('200,00');
  const [openingNotes, setOpeningNotes] = useState('');

  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [countedCashDollars, setCountedCashDollars] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [movementType, setMovementType] = useState<'paid_in' | 'paid_out'>('paid_out');
  const [movementAmountDollars, setMovementAmountDollars] = useState('20,00');
  const [movementReason, setMovementReason] = useState('');

  // Selected archived shift for detail view
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const [isXReportOpen, setIsXReportOpen] = useState(false);

  const anyShiftModalOpen =
    isOpenShiftModalOpen ||
    isCloseShiftModalOpen ||
    isMovementModalOpen ||
    Boolean(selectedShift) ||
    isXReportOpen;

  useEffect(() => {
    if (!anyShiftModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isXReportOpen) setIsXReportOpen(false);
      else if (selectedShift) setSelectedShift(null);
      else if (isMovementModalOpen) setIsMovementModalOpen(false);
      else if (isCloseShiftModalOpen) setIsCloseShiftModalOpen(false);
      else if (isOpenShiftModalOpen) setIsOpenShiftModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [
    anyShiftModalOpen,
    isXReportOpen,
    selectedShift,
    isMovementModalOpen,
    isCloseShiftModalOpen,
    isOpenShiftModalOpen,
  ]);

  // Real-time calculations for active shift
  const shiftMetrics = useMemo(() => {
    if (!currentShift || currentShift.status !== 'open') return null;
    const agg = computeShiftAggregates(currentShift, orders);
    return {
      ...agg,
      expectedDrawerCashCents: agg.expectedCashCents,
    };
  }, [currentShift, orders]);

  const xReportExtra = useMemo(() => {
    if (!currentShift) return { openOrdersCount: 0, openOrdersCents: 0, closedOrdersCount: 0, tipsCents: 0, b2bCount: 0 };
    const openOrders = orders.filter(
      (o) =>
        o.serviceStatus !== 'closed' &&
        o.serviceStatus !== 'canceled' &&
        o.serviceStatus !== 'draft'
    );
    const shiftOrders = orders.filter(
      (o) =>
        o.serviceStatus === 'closed' &&
        (o.shiftId === currentShift.id || new Date(o.closedAt || o.openedAt) >= new Date(currentShift.openedAt))
    );
    const tipsCents = shiftOrders.reduce(
      (sum, o) => sum + o.payments.reduce((ps, p) => ps + (p.tipCents || 0), 0),
      0
    );
    const b2bCount = shiftOrders.filter((o) => o.isB2bInvoice).length;
    return {
      openOrdersCount: openOrders.length,
      openOrdersCents: openOrders.reduce((s, o) => s + o.totalDueCents, 0),
      closedOrdersCount: shiftOrders.length,
      tipsCents,
      b2bCount,
    };
  }, [currentShift, orders]);

  // Handle Open Shift
  const handleConfirmOpenShift = () => {
    const parsed = parseEurToCents(openingFloatDollars);
    if (!Number.isFinite(parsed) || parsed < 0) {
      onShowToast('Vnesite veljavni začetni polog', 'error');
      return;
    }
    onOpenShift(parsed, openingNotes.trim());
    setIsOpenShiftModalOpen(false);
    onShowToast('Izmena uspešno odprta', 'success');
  };

  // Handle Close Shift
  const handleConfirmCloseShift = () => {
    if (!currentShift || !shiftMetrics) return;
    const parsedCounted = parseEurToCents(countedCashDollars);
    if (!Number.isFinite(parsedCounted) || parsedCounted < 0) {
      onShowToast('Vnesite veljavni prešteti znesek gotovine', 'error');
      return;
    }

    const variance = parsedCounted - shiftMetrics.expectedDrawerCashCents;
    if (variance !== 0 && !closingNotes.trim()) {
      onShowToast('Ob razliki v blagajni je obvezna opomba', 'error');
      return;
    }

    onCloseShift(parsedCounted, closingNotes.trim());
    setIsCloseShiftModalOpen(false);
    onShowToast('Izmena zaprta in usklajena', 'success');
  };

  // Handle Cash Movement
  const handleConfirmCashMovement = () => {
    const parsed = parseEurToCents(movementAmountDollars);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onShowToast('Vnesite veljavni pozitivni znesek', 'error');
      return;
    }
    if (!movementReason.trim()) {
          onShowToast('Razlog za premik gotovine je obvezen', 'error');
          return;
        }
        const validation = validateCashMovement({
          type: movementType,
          amountCents: parsed,
          availableCents: shiftMetrics?.expectedCashCents ?? 0,
          isOpen: Boolean(currentShift && currentShift.status === 'open'),
        });
        if (!validation.ok) {
          onShowToast(validation.error ?? 'Premik gotovine ni mogoč.', 'error');
          return;
        }

        onAddCashMovement(movementType, parsed, movementReason.trim());
    setIsMovementModalOpen(false);
    onShowToast(movementType === 'paid_in' ? 'Polog gotovine zabeležen' : 'Dvig gotovine zabeležen', 'success');
  };

  // Print shift report
  const handlePrintReport = (shift: Shift) => {
    window.print();
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-[#DEDFD8]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#282824] leading-tight">
            {activeTab === 'shifts' ? 'Izmene in blagajniški promet' : 'Evidenca delovnega časa (ZEPDSV-A)'}
          </h1>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            {activeTab === 'shifts'
              ? 'Sledenje blagajni, pologi/dvigi gotovine, zaključki operaterjev in nadzor razlik'
              : 'Sledenje prihodov, odmorov za malico, službenih izhodov in nočnega dela po standardu Advantik'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Tab Switcher */}
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F3] border border-[#DEDFD8] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('shifts')}
              className={`h-[36px] px-3.5 text-[13px] font-semibold rounded-md transition-colors flex items-center gap-2 ${
                activeTab === 'shifts'
                  ? 'bg-white text-[#282824] shadow-sm'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              <Clock className="w-4 h-4 text-[#3D580B]" />
              <span>Blagajna</span>
              {currentShift && currentShift.status === 'open' && (
                <span className="w-2 h-2 rounded-full bg-[#256044]" title="Izmena odprta" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('attendance')}
              className={`h-[36px] px-3.5 text-[13px] font-semibold rounded-md transition-colors flex items-center gap-2 ${
                activeTab === 'attendance'
                  ? 'bg-white text-[#282824] shadow-sm'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              <Users className="w-4 h-4 text-[#3D580B]" />
              <span>Delovni čas</span>
              {activeStaffCount > 0 && (
                <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-[#EAF5EE] text-[#256044]">
                  {activeStaffCount}
                </span>
              )}
            </button>
          </div>

          {activeTab === 'shifts' && (
            currentShift && currentShift.status === 'open' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsXReportOpen(true)}
                  className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4 text-[#3D580B]" />
                  X-poročilo
                </button>
                <button
                  onClick={() => {
                    setMovementType('paid_out');
                    setMovementAmountDollars('20,00');
                    setMovementReason('');
                    setIsMovementModalOpen(true);
                  }}
                  className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5"
                >
                  <DollarSign className="w-4 h-4 text-[#63635D]" />
                  Premik gotovine
                </button>
                <button
                  onClick={() => {
                    setCountedCashDollars(
                      shiftMetrics
                        ? (shiftMetrics.expectedDrawerCashCents / 100).toFixed(2).replace('.', ',')
                        : '0,00'
                    );
                    setClosingNotes('');
                    setIsCloseShiftModalOpen(true);
                  }}
                  className="h-[38px] px-4 rounded-md bg-[#AD3030] text-white text-[13px] font-semibold hover:bg-[#902424] transition-colors"
                >
                  Zaključi izmeno
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setOpeningFloatDollars('200,00');
                  setOpeningNotes('');
                  setIsOpenShiftModalOpen(true);
                }}
                className="h-[38px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" />
                Odpri novo izmeno
              </button>
            )
          )}
        </div>
      </div>

      {activeTab === 'attendance' ? (
        <div className="my-5">
          <AttendanceLogView
            attendance={attendance || []}
            operators={operators || []}
            activeOperator={activeOperator}
            settings={settings}
            onOpenKiosk={onOpenAttendanceKiosk || (() => {})}
            onUpdateAttendanceRecord={onUpdateAttendanceRecord}
            onExportCSV={onExportCSV}
            workTimeEntries={workTimeEntries}
            onAddWorkTimeEntry={onAddWorkTimeEntry}
            onDeleteWorkTimeEntry={onDeleteWorkTimeEntry}
            onShowToast={onShowToast}
          />
        </div>
      ) : (
        <>
          {/* Active Shift Card or Banner */}
          {currentShift && currentShift.status === 'open' && shiftMetrics ? (
        <div className="my-5 p-5 rounded-xl border-2 border-[#256044]/40 bg-white flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[#DEDFD8]">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-[#256044] animate-pulse" />
              <h2 className="text-[18px] font-bold text-[#282824]">
                Trenutna izmena je aktivna
              </h2>
              <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#EAF5EE] text-[#256044]">
                Odprta {formatTime(currentShift.openedAt)}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[13px] text-[#63635D]">
              <span className="flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                Operater: <strong className="text-[#282824]">{currentShift.openedByOperatorName || currentShift.operatorName}</strong>
              </span>
            </div>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                Začetni polog
              </span>
              <span className="text-[18px] font-bold text-[#282824] tabular-nums">
                {formatCents(currentShift.openingFloatCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                Prodaja (gotovina)
              </span>
              <span className="text-[18px] font-bold text-[#282824] tabular-nums">
                {formatCents(shiftMetrics.cashSalesCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                Prodaja (kartice · demo)
              </span>
              <span className="text-[18px] font-bold text-[#282824] tabular-nums">
                {formatCents(shiftMetrics.cardSalesCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                Pologi / Dvigi / Vračila
              </span>
              <span className="text-[16px] font-bold text-[#282824] tabular-nums">
                +{formatCents(shiftMetrics.paidInCents)} / −{formatCents(shiftMetrics.paidOutCents)}
              </span>
              {shiftMetrics.cashRefundsCents > 0 && (
                <span className="block text-[11px] text-[#AD3030] tabular-nums">
                  Got. vračila: −{formatCents(shiftMetrics.cashRefundsCents)}
                </span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-[#EDF3E4] border border-[#3D580B]/40 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#3D580B] block">
                Pričakovana gotovina
              </span>
              <span className="text-[20px] font-bold text-[#3D580B] tabular-nums">
                {formatCents(shiftMetrics.expectedDrawerCashCents)}
              </span>
            </div>
          </div>

          {/* Cash movements recorded in this shift */}
          {(currentShift.cashMovements || currentShift.movements || []).length > 0 && (
            <div className="flex flex-col gap-2 pt-2 border-t border-[#DEDFD8]">
              <span className="text-[12px] font-bold text-[#63635D] uppercase tracking-wider">
                Premiki gotovine v izmeni ({(currentShift.cashMovements || currentShift.movements || []).length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {(currentShift.cashMovements || currentShift.movements || []).map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[12px] flex justify-between items-center"
                  >
                    <div>
                      <span className="font-semibold text-[#282824] block">
                        {m.type === 'paid_in' ? '+ Polog' : '- Dvig'}: {formatCents(m.amountCents)}
                      </span>
                      <span className="text-[11px] text-[#63635D]">{m.reason}</span>
                    </div>
                    <span className="text-[11px] text-[#63635D] tabular-nums">
                      {formatTime(m.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-3 rounded-lg bg-[#FFF2D1]/60 border border-[#825400]/30 text-[12px] text-[#825400] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#825400]" />
            <span>
              <strong>Pojasnilo prometa (bruto vs. neto):</strong> Promet v izmeni prikazuje skupne zbrane izkupičke (bruto plačila: gotovina in kartice), medtem ko poročila prikazujejo neto prihodek po odbitku DDV, popustov in stornov. Razlika predstavlja obračunani DDV in dajatve.
            </span>
          </div>
        </div>
      ) : (
        <div className="my-5 p-6 rounded-xl border border-[#DEDFD8] bg-white flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#FFF2D1] text-[#825400] flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-[18px] font-bold text-[#282824]">
              Ni odprte izmene
            </h2>
            <p className="text-[13px] text-[#63635D] max-w-md mt-1">
              Gotovinska plačila na blagajni so blokirana, dokler ne odprete izmene z začetnim pologom.
            </p>
          </div>
          <button
            onClick={() => {
              setOpeningFloatDollars('200,00');
              setOpeningNotes('');
              setIsOpenShiftModalOpen(true);
            }}
            className="mt-2 h-[42px] px-6 rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] transition-colors"
          >
            Odpri izmeno zdaj
          </button>
        </div>
      )}

      {/* Shifts History Table */}
      <div className="mt-4 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold text-[#282824]">
          Zgodovina izmen in arhiv
        </h2>

        <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-hidden">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-semibold text-[#63635D] uppercase tracking-wider">
                <th className="p-3.5">Odprta</th>
                <th className="p-3.5">Zaprta</th>
                <th className="p-3.5">Operater</th>
                <th className="p-3.5 text-right">Začetni polog</th>
                <th className="p-3.5 text-right">Prešteto</th>
                <th className="p-3.5 text-right">Razlika</th>
                <th className="p-3.5 text-right">Skupna prodaja</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Poročilo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[#63635D]">
                    Ni zabeleženih preteklih izmen.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const isOpen = s.status === 'open';
                  const variance = s.varianceCents || 0;

                  return (
                    <tr key={s.id} className="hover:bg-[#F7F6F3] h-[52px]">
                      <td className="p-3.5 tabular-nums text-[#282824]">
                        {formatDateTime(s.openedAt)}
                      </td>
                      <td className="p-3.5 tabular-nums text-[#63635D]">
                        {s.closedAt ? formatDateTime(s.closedAt) : 'Trenutno odprta'}
                      </td>
                      <td className="p-3.5 font-medium text-[#282824]">
                        {s.openedByOperatorName || s.operatorName}
                      </td>
                      <td className="p-3.5 text-right tabular-nums">
                        {formatCents(s.openingFloatCents)}
                      </td>
                      <td className="p-3.5 text-right tabular-nums font-semibold">
                        {(s.closingCountedCashCents ?? s.countedCashCents) !== null && (s.closingCountedCashCents ?? s.countedCashCents) !== undefined
                          ? formatCents((s.closingCountedCashCents ?? s.countedCashCents)!)
                          : '-'}
                      </td>
                      <td className="p-3.5 text-right tabular-nums">
                        {s.varianceCents !== null ? (
                          <span
                            className={`font-semibold ${
                              variance === 0
                                ? 'text-[#256044]'
                                : variance > 0
                                ? 'text-[#256044]'
                                : 'text-[#AD3030]'
                            }`}
                          >
                            {variance > 0 ? `+${formatCents(variance)}` : formatCents(variance)}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="p-3.5 text-right tabular-nums font-bold text-[#282824]">
                        {formatCents(s.totalSalesCents ?? s.cashSalesCents)}
                      </td>
                      <td className="p-3.5 text-center">
                        {isOpen ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EAF5EE] text-[#256044]">
                            Odprta
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F7F6F3] text-[#63635D] border border-[#DEDFD8]">
                            Zaprta
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => setSelectedShift(s)}
                          className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium hover:bg-[#F7F6F3]"
                        >
                          Poglej poročilo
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
        </>
      )}

      {/* Open Shift Modal */}
      {isOpenShiftModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpenShiftModalOpen(false);
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-label="Odpri izmeno"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                Odpri izmeno
              </h3>
              <button
                onClick={() => setIsOpenShiftModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
                aria-label="Zapri okno"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Aktivni operater
                </label>
                <div className="p-2.5 rounded bg-[#F7F6F3] border border-[#DEDFD8] font-semibold text-[#282824]">
                  {activeOperator.name} ({activeOperator.role === 'manager' ? 'Vodja' : activeOperator.role === 'cashier' ? 'Blagajnik' : 'Natakar'})
                </div>
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Začetni polog gotovine (€) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={openingFloatDollars}
                  onChange={(e) => setOpeningFloatDollars(e.target.value)}
                  placeholder="200,00"
                  className="h-[44px] px-3 w-full rounded border border-[#DEDFD8] text-[16px] font-bold tabular-nums"
                />
                <span className="text-[11px] text-[#63635D] mt-1 block">
                  Pred odprtjem fizično preštejte gotovino v predalu.
                </span>
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Začetne opombe (neobvezno)
                </label>
                <input
                  type="text"
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                  placeholder="npr. Dodatni zvitki kovancev v predalu"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsOpenShiftModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmOpenShift}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Potrdi in odpri
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Shift Modal */}
      {isCloseShiftModalOpen && currentShift && shiftMetrics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCloseShiftModalOpen(false);
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-label="Zaključi in uskladi izmeno"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                Zaključi in uskladi izmeno
              </h3>
              <button
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
                aria-label="Zapri okno"
              >
                ✕
              </button>
            </div>

            {xReportExtra.openOrdersCount > 0 && (
              <div className="p-3 rounded-lg bg-[#FFF2D1] border border-[#825400]/30 text-[12px] text-[#825400] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#825400]" />
                <span>
                  Odprtih je še <strong>{xReportExtra.openOrdersCount}</strong> naročil v skupni vrednosti{' '}
                  <strong className="tabular-nums">{formatCents(xReportExtra.openOrdersCents)}</strong>. Preverite, ali jih želite pred zaključkom izmene zapreti ali prenesti v naslednjo izmeno.
                </span>
              </div>
            )}

            {/* Shift Summary Breakdown */}
            <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex flex-col gap-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#63635D]">Začetni polog:</span>
                <span className="tabular-nums font-semibold">
                  {formatCents(currentShift.openingFloatCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Prodaja (gotovina):</span>
                <span className="tabular-nums font-semibold">
                  +{formatCents(shiftMetrics.cashSalesCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Prodaja (kartice · demo):</span>
                <span className="tabular-nums font-semibold">
                  {formatCents(shiftMetrics.cardSalesCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Neto pologi / dvigi:</span>
                <span className="tabular-nums">
                  {formatCents(shiftMetrics.paidInCents - shiftMetrics.paidOutCents)}
                </span>
              </div>
              {shiftMetrics.cashRefundsCents > 0 && (
                <div className="flex justify-between text-[#AD3030]">
                  <span>Gotovinska vračila:</span>
                  <span className="tabular-nums font-semibold">
                    −{formatCents(shiftMetrics.cashRefundsCents)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#DEDFD8] font-bold text-[15px] text-[#282824]">
                <span>Pričakovana gotovina v predalu:</span>
                <span className="tabular-nums text-[#3D580B]">
                  {formatCents(shiftMetrics.expectedDrawerCashCents)}
                </span>
              </div>
            </div>

            {/* Counted Cash Input */}
            <div className="flex flex-col gap-1.5 text-[13px]">
              <label className="font-medium text-[#282824]">
                Dejansko prešteta gotovina v predalu (€) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={countedCashDollars}
                onChange={(e) => setCountedCashDollars(e.target.value)}
                placeholder="0,00"
                className="h-[44px] px-3 w-full rounded border border-[#DEDFD8] text-[16px] font-bold tabular-nums"
              />

              {/* Dynamic Variance calculation */}
              {countedCashDollars && (
                <div className="p-3 rounded-lg border flex justify-between items-center text-[14px]">
                  <span>Razlika (prešteto vs. pričakovano):</span>
                  {(() => {
                    const parsed = parseEurToCents(countedCashDollars);
                    if (!Number.isFinite(parsed)) {
                      return <span className="text-[#AD3030] font-semibold">Neveljaven vnos</span>;
                    }
                    const diff = parsed - shiftMetrics.expectedDrawerCashCents;
                    return (
                      <span
                        className={`font-bold tabular-nums ${
                          diff === 0
                            ? 'text-[#256044]'
                            : diff > 0
                            ? 'text-[#256044]'
                            : 'text-[#AD3030]'
                        }`}
                      >
                        {diff === 0
                          ? `Točno ujemanje (${formatCents(0)})`
                          : diff > 0
                          ? `+${formatCents(diff)} (Presežek)`
                          : `−${formatCents(Math.abs(diff))} (Primanjkljaj)`}
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>

            <div>
              <label className="text-[13px] font-medium text-[#282824] block mb-1">
                Opombe zaključka (obvezno ob razliki)
              </label>
              <textarea
                rows={2}
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                placeholder="npr. Blagajna se ujema; ali obrazložite vzrok za presežek/primanjkljaj"
                className="p-2.5 w-full rounded border border-[#DEDFD8] text-[13px]"
              />
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmCloseShift}
                className="h-[40px] px-5 rounded bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Uskladi in zaključi izmeno
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cash Movement Modal */}
      {isMovementModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMovementModalOpen(false);
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-label="Zabeleži premik gotovine"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                Zabeleži premik gotovine
              </h3>
              <button
                onClick={() => setIsMovementModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
                aria-label="Zapri okno"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMovementType('paid_out')}
                className={`flex-1 h-[40px] rounded text-[13px] font-semibold border ${
                  movementType === 'paid_out'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-white border-[#DEDFD8]'
                }`}
              >
                - Dvig (izdatek / trezor)
              </button>
              <button
                type="button"
                onClick={() => setMovementType('paid_in')}
                className={`flex-1 h-[40px] rounded text-[13px] font-semibold border ${
                  movementType === 'paid_in'
                    ? 'bg-[#EAF5EE] border-[#256044] text-[#256044]'
                    : 'bg-white border-[#DEDFD8]'
                }`}
              >
                + Polog (dodatek gotovine)
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Znesek (€) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={movementAmountDollars}
                  onChange={(e) => setMovementAmountDollars(e.target.value)}
                  placeholder="20,00"
                  className="h-[44px] px-3 w-full rounded border border-[#DEDFD8] text-[16px] font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Obvezni razlog / opis *
                </label>
                <input
                  type="text"
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  placeholder="npr. Nujni nakup limet v trgovini, dopolnitev mleka"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsMovementModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmCashMovement}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Shrani premik
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Report Detail Modal */}
      {selectedShift && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedShift(null);
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-label="Povzetek poročila izmene"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                Povzetek poročila izmene
              </h3>
              <button
                onClick={() => setSelectedShift(null)}
                className="text-[#63635D] hover:text-[#282824]"
                aria-label="Zapri poročilo"
              >
                ✕
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] text-[13px] flex flex-col gap-2">
              <div className="flex justify-between">
                <span className="text-[#63635D]">Status izmene:</span>
                <span className="font-bold">{selectedShift.status === 'open' ? 'Odprta' : 'Zaprta'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Odprta:</span>
                <span className="tabular-nums font-medium">{formatDateTime(selectedShift.openedAt)}</span>
              </div>
              {selectedShift.closedAt && (
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Zaprta:</span>
                  <span className="tabular-nums font-medium">{formatDateTime(selectedShift.closedAt)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#63635D]">Operater:</span>
                <span className="font-medium">{selectedShift.openedByOperatorName || selectedShift.operatorName}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#DEDFD8]">
                <span className="text-[#63635D]">Začetni polog:</span>
                <span className="tabular-nums font-semibold">{formatCents(selectedShift.openingFloatCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Prodaja (gotovina):</span>
                <span className="tabular-nums">{formatCents(selectedShift.cashSalesCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Prodaja (kartice · demo):</span>
                <span className="tabular-nums">{formatCents(selectedShift.cardSalesCents || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Skupna prodaja:</span>
                <span className="tabular-nums font-bold text-[#282824]">{formatCents(selectedShift.totalSalesCents ?? selectedShift.cashSalesCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Zbrani DDV:</span>
                <span className="tabular-nums">{formatCents(selectedShift.totalTaxCents || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Dani popusti:</span>
                <span className="tabular-nums">-{formatCents(selectedShift.totalDiscountCents || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Izvedena vračila:</span>
                <span className="tabular-nums text-[#AD3030]">-{formatCents(selectedShift.totalRefundsCents || 0)}</span>
              </div>
              {(selectedShift.closingCountedCashCents ?? selectedShift.countedCashCents) !== null &&
                (selectedShift.closingCountedCashCents ?? selectedShift.countedCashCents) !== undefined && (
                <>
                  <div className="flex justify-between pt-2 border-t border-[#DEDFD8]">
                    <span className="text-[#63635D]">Prešteta gotovina:</span>
                    <span className="tabular-nums font-bold">
                      {formatCents((selectedShift.closingCountedCashCents ?? selectedShift.countedCashCents)!)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#63635D]">Razlika:</span>
                    <span
                      className={`tabular-nums font-bold ${
                        (selectedShift.varianceCents || 0) < 0 ? 'text-[#AD3030]' : 'text-[#256044]'
                      }`}
                    >
                      {(selectedShift.varianceCents || 0) > 0
                        ? `+${formatCents(selectedShift.varianceCents || 0)}`
                        : formatCents(selectedShift.varianceCents || 0)}
                    </span>
                  </div>
                </>
              )}
              {(selectedShift.closingNotes || selectedShift.varianceNote) && (
                <div className="pt-2 border-t border-[#DEDFD8] text-[12px] text-[#63635D]">
                  <strong>Opombe zaključka:</strong> {selectedShift.closingNotes || selectedShift.varianceNote}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => handlePrintReport(selectedShift)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] bg-white text-[13px] font-medium flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Natisni poročilo
              </button>
              <button
                onClick={() => setSelectedShift(null)}
                className="h-[40px] px-5 rounded bg-[#282824] text-white text-[13px] font-semibold"
              >
                Zapri
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable X-Report (Mid-Shift Reading) Modal */}
      {isXReportOpen && currentShift && shiftMetrics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsXReportOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="X-poročilo"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-[420px] max-h-[90vh] flex flex-col overflow-hidden"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="px-4 py-3 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3] no-print">
              <h3 className="font-semibold text-[16px] text-[#282824]">X-poročilo (vmesni presek)</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-[34px] px-3 rounded-md bg-[#282824] text-white text-[12px] font-medium flex items-center gap-1.5 hover:bg-black"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Natisni
                </button>
                <button
                  type="button"
                  onClick={() => setIsXReportOpen(false)}
                  aria-label="Zapri X-poročilo"
                  className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto font-sans tabular-nums text-[13px] text-[#282824] space-y-3 print-root">
              <div className="text-center space-y-0.5 pb-3 border-b border-dashed border-[#DEDFD8]">
                <div className="font-serif font-bold text-[18px]">
                  {settings?.name || 'markecpos'}
                </div>
                {settings?.receiptTaxId && (
                  <div className="text-[11px] text-[#63635D]">
                    {getFiscalCountry(settings) === 'HR' ? 'OIB' : 'ID za DDV'}: {settings.receiptTaxId}
                  </div>
                )}
                <div className="pt-1.5 font-bold text-[12px] tracking-[0.1em] uppercase">
                  X-POROČILO · VMESNI PRESEK
                </div>
                <div className="text-[11px] text-[#63635D]">
                  Izmena odprta: {formatDateTime(currentShift.openedAt)}
                </div>
                <div className="text-[11px] text-[#63635D]">
                  Izpisano: {formatDateTime(new Date().toISOString())} · {activeOperator.name}
                </div>
              </div>

              <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Začetni polog</span>
                  <span>{formatCents(currentShift.openingFloatCents)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Prodaja (gotovina)</span>
                  <span>{formatCents(shiftMetrics.cashSalesCents)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Prodaja (kartice · demo)</span>
                  <span>{formatCents(shiftMetrics.cardSalesCents)}</span>
                </div>
                {xReportExtra.tipsCents > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#63635D]">Napitnine (kartica)</span>
                    <span>{formatCents(xReportExtra.tipsCents)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#DEDFD8]">
                  <span>Skupaj promet</span>
                  <span>{formatCents(shiftMetrics.cashSalesCents + shiftMetrics.cardSalesCents)}</span>
                </div>
              </div>

              <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Pologi v blagajno</span>
                  <span>+{formatCents(shiftMetrics.paidInCents)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Dvigi iz blagajne</span>
                  <span>−{formatCents(shiftMetrics.paidOutCents)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Gotovinska vračila</span>
                  <span className={shiftMetrics.cashRefundsCents > 0 ? 'text-[#AD3030]' : ''}>
                    −{formatCents(shiftMetrics.cashRefundsCents)}
                  </span>
                </div>
                <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#DEDFD8] text-[#3D580B]">
                  <span>Pričakovano v predalu</span>
                  <span>{formatCents(shiftMetrics.expectedDrawerCashCents)}</span>
                </div>
              </div>

              <div className="space-y-1 pb-2 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Zaključeni računi v izmeni</span>
                  <span className="font-semibold">{xReportExtra.closedOrdersCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Od tega R1 / na podjetje</span>
                  <span>{xReportExtra.b2bCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Trenutno odprta naročila</span>
                  <span className={xReportExtra.openOrdersCount > 0 ? 'text-[#825400] font-semibold' : ''}>
                    {xReportExtra.openOrdersCount} ({formatCents(xReportExtra.openOrdersCents)})
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-dashed border-[#DEDFD8] text-center text-[11px] text-[#63635D]">
                <div>Izmena ostaja odprta (vmesni izpis ne zapre blagajne).</div>
                <div>markecpos · X-poročilo</div>
              </div>
            </div>

            <div className="p-3 border-t border-[#DEDFD8] bg-[#F7F6F3] flex justify-end no-print">
              <button
                type="button"
                onClick={() => setIsXReportOpen(false)}
                className="h-[38px] px-4 rounded-md bg-[#282824] text-white text-[13px] font-semibold hover:bg-black"
              >
                Zapri
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
