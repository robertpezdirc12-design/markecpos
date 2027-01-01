import { useEffect, useState, useMemo } from 'react';
import { RestaurantTable, Reservation, Order, Operator, RestaurantSettings } from '../types';
import {
  Users,
  Sparkles,
  ArrowRightLeft,
  ExternalLink,
  LayoutGrid,
  List,
  PlusCircle,
  Clock,
  CheckCircle,
  AlertCircle,
  CalendarClock,
  Merge,
  LogOut,
} from 'lucide-react';
import { formatCents, formatTime, recalculateOrderTotals } from '../storage';
import { dateKey, formatHHMM, parseHHMM } from '../lib/time';
import { SeatPartyDialog } from './reservations/SeatPartyDialog';
import { pluralGuests, pluralPeople, pluralTables } from '../lib/plural';
import { planTableRelease } from '../lib/tableRelease';

interface TablesViewProps {
  tables: RestaurantTable[];
  orders: Order[];
  reservations: Reservation[];
  activeOperator: Operator;
  settings: RestaurantSettings;
  onUpdateTable: (table: RestaurantTable) => void;
  onUpdateTablesBatch: (tables: RestaurantTable[]) => void;
  onUpdateOrder: (order: Order) => void;
  onSeatParty: (params: {
    tableNumber: number;
    guestCount: number;
    customerId: string | null;
    customerName: string | null;
  }) => void;
  onOpenOrderInRegister: (order: Order) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function TablesView({
  tables,
  orders,
  reservations,
  activeOperator,
  settings,
  onUpdateTable,
  onUpdateTablesBatch,
  onUpdateOrder,
  onSeatParty,
  onOpenOrderInRegister,
  onShowToast,
}: TablesViewProps) {
  const [viewMode, setViewMode] = useState<'plan' | 'list'>('plan');
  const [areaFilter, setAreaFilter] = useState<'all' | 'Jedilnica' | 'Terasa'>('all');

  // Modals state
  const [seatingTable, setSeatingTable] = useState<RestaurantTable | null>(null);
  const [releasingTable, setReleasingTable] = useState<RestaurantTable | null>(null);

  const [transferringTable, setTransferringTable] = useState<RestaurantTable | null>(null);
  const [targetTableNumber, setTargetTableNumber] = useState<number | null>(null);

  const [mergingTable, setMergingTable] = useState<RestaurantTable | null>(null);
  const [mergeTargetNumber, setMergeTargetNumber] = useState<number | null>(null);

  useEffect(() => {
    if (!transferringTable && !mergingTable && !releasingTable) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (releasingTable) setReleasingTable(null);
        else if (mergingTable) setMergingTable(null);
        else if (transferringTable) setTransferringTable(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [transferringTable, mergingTable, releasingTable]);

  // Match each table with its active order if seated
  const tableOrderMap = useMemo(() => {
    const map = new Map<number, Order>();
    for (const ord of orders) {
      if (
        ord.type === 'dine_in' &&
        ord.tableNumber !== null &&
        ord.serviceStatus !== 'closed' &&
        ord.serviceStatus !== 'canceled'
      ) {
        map.set(ord.tableNumber, ord);
      }
    }
    return map;
  }, [orders]);

  // Summary Metrics
  const summary = useMemo(() => {
    let availableCount = 0;
    let seatedCount = 0;
    let cleaningCount = 0;
    let totalSeatedGuests = 0;

    for (const t of tables) {
      if (t.status === 'available') availableCount++;
      else if (t.status === 'seated') {
        seatedCount++;
        totalSeatedGuests += t.currentGuestCount || t.capacity;
      } else if (t.status === 'needs_cleaning') cleaningCount++;
    }

    return {
      total: tables.length,
      available: availableCount,
      seated: seatedCount,
      needsCleaning: cleaningCount,
      seatedGuests: totalSeatedGuests,
    };
  }, [tables]);

  // Filtered Tables
  const filteredTables = useMemo(() => {
    if (areaFilter === 'all') return tables;
    return tables.filter((t) => t.area === areaFilter);
  }, [tables, areaFilter]);

  // Action: Mark Clean
  const handleMarkClean = (table: RestaurantTable) => {
    const updated: RestaurantTable = {
      ...table,
      status: 'available',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    };
    onUpdateTable(updated);
    onShowToast(`Miza ${table.number} je označena kot čista in prosta`, 'success');
  };

  // Action: Release a seated table without closing its order
  const handleOpenReleaseModal = (table: RestaurantTable) => {
    setReleasingTable(table);
  };

  const handleConfirmRelease = () => {
    if (!releasingTable) return;
    const activeOrder = tableOrderMap.get(releasingTable.number) ?? null;
    const plan = planTableRelease(
      releasingTable,
      activeOrder,
      new Date().toISOString(),
      activeOperator.name
    );
    if (!plan) {
          setReleasingTable(null);
          onShowToast(
            'Sprostitev ni mogoča: aktivno naročilo ne ustreza mizi. Preverite stanje mize.',
            'error'
          );
          return;
        }
    onUpdateTable(plan.table);
    if (plan.order) onUpdateOrder(plan.order);
    setReleasingTable(null);
    onShowToast(
      plan.hadActiveOrder
        ? `Miza ${releasingTable.number} sprosti, naročilo ${plan.order?.orderNumber ?? ''} ostane odprto.`
        : `Miza ${releasingTable.number} je sprosti.`,
      'success'
    );
  };

  // Action: Transfer Table
  const handleOpenTransferModal = (table: RestaurantTable) => {
    setTransferringTable(table);
    // Find first available table
    const firstAvail = tables.find(
      (t) => t.status === 'available' && t.number !== table.number
    );
    setTargetTableNumber(firstAvail ? firstAvail.number : null);
  };

  const handleConfirmTransfer = () => {
    if (!transferringTable || targetTableNumber === null) return;
    const target = tables.find((t) => t.number === targetTableNumber);
    if (!target) return;

    const sourceOrder = tableOrderMap.get(transferringTable.number);
    const now = new Date().toISOString();

    // 1. Update source table to needs cleaning
    const updatedSource: RestaurantTable = {
      ...transferringTable,
      status: 'needs_cleaning',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    };

    // 2. Update target table to seated
    const updatedTarget: RestaurantTable = {
      ...target,
      status: 'seated',
      currentOrderId: sourceOrder?.id || null,
      currentGuestCount: transferringTable.currentGuestCount,
      seatedAt: transferringTable.seatedAt || now,
    };

    onUpdateTablesBatch([updatedSource, updatedTarget]);

    // 3. Update order record with new table number and audit log entry
    if (sourceOrder) {
      const updatedOrder: Order = {
        ...sourceOrder,
        tableNumber: target.number,
        timeline: [
          ...sourceOrder.timeline,
          {
            timestamp: now,
            description: `Prestavljeno z mize ${transferringTable.number} na mizo ${target.number}`,
            operatorName: activeOperator.name,
          },
        ],
      };
      onUpdateOrder(updatedOrder);
    }

    setTransferringTable(null);
    onShowToast(
      `Naročilo prestavljeno z mize ${transferringTable.number} na mizo ${target.number}`,
      'success'
    );
  };

  // Action: Merge Two Seated Tables
  const handleOpenMergeModal = (table: RestaurantTable) => {
    const otherSeated = tables.find(
      (t) => t.status === 'seated' && t.number !== table.number
    );
    if (!otherSeated) {
      onShowToast('Za združevanje morata biti zasedeni vsaj dve mizi.', 'warning');
      return;
    }
    setMergingTable(table);
    setMergeTargetNumber(otherSeated.number);
  };

  const handleConfirmMerge = () => {
    if (!mergingTable || mergeTargetNumber === null) return;
    const targetTable = tables.find((t) => t.number === mergeTargetNumber);
    if (!targetTable) return;

    const sourceOrder = tableOrderMap.get(mergingTable.number);
    const targetOrder = tableOrderMap.get(targetTable.number);

    if (!sourceOrder || !targetOrder) {
      onShowToast('Obe mizi morata imeti aktivno naročilo.', 'error');
      return;
    }

    if (sourceOrder.amountPaidCents > 0 || targetOrder.amountPaidCents > 0) {
      onShowToast(
        'Miz z delnim ali zaključenim plačilom ni mogoče združiti.',
        'error'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const activeSourceLines = sourceOrder.lines.filter((l) => !l.voided);
    const mergedLines = [...targetOrder.lines, ...activeSourceLines];
    const combinedPrep = [targetOrder.prepNote, sourceOrder.prepNote]
      .filter((s) => s && s.trim())
      .join(' | ');
    const combinedGuests =
      (targetTable.currentGuestCount || targetOrder.guestCount || 1) +
      (mergingTable.currentGuestCount || sourceOrder.guestCount || 1);

    const updatedTargetOrder = recalculateOrderTotals(
      {
        ...targetOrder,
        lines: mergedLines,
        guestCount: combinedGuests,
        prepNote: combinedPrep,
        timeline: [
          ...targetOrder.timeline,
          {
            timestamp: nowIso,
            description: `Združeno naročilo z mize ${mergingTable.number} (${sourceOrder.orderNumber})`,
            operatorName: activeOperator.name,
          },
        ],
      },
      settings,
      new Map(),
      new Map()
    );

    const canceledSourceOrder: Order = {
      ...sourceOrder,
      serviceStatus: 'canceled',
      closedAt: nowIso,
      timeline: [
        ...sourceOrder.timeline,
        {
          timestamp: nowIso,
          description: `Postavke združene z mizo ${targetTable.number} (${targetOrder.orderNumber})`,
          operatorName: activeOperator.name,
        },
      ],
    };

    const updatedSourceTable: RestaurantTable = {
      ...mergingTable,
      status: 'needs_cleaning',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    };
    const updatedTargetTable: RestaurantTable = {
      ...targetTable,
      currentGuestCount: combinedGuests,
    };

    onUpdateOrder(updatedTargetOrder);
    onUpdateOrder(canceledSourceOrder);
    onUpdateTablesBatch([updatedSourceTable, updatedTargetTable]);

    setMergingTable(null);
    onShowToast(
      `Miza ${mergingTable.number} združena z mizo ${targetTable.number}.`,
      'success'
    );
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#DEDFD8]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#282824] leading-tight">
            Mize in tloris
          </h1>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            Zasedenost miz v realnem času, posedanje gostov in pospravljanje
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Area Filter */}
          <div className="inline-flex rounded-md border border-[#DEDFD8] bg-white p-0.5">
            <button
              onClick={() => setAreaFilter('all')}
              className={`px-3 py-1 text-[12px] font-semibold rounded ${
                areaFilter === 'all'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Vsi prostori
            </button>
            <button
              onClick={() => setAreaFilter('Jedilnica')}
              className={`px-3 py-1 text-[12px] font-semibold rounded ${
                areaFilter === 'Jedilnica'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Jedilnica
            </button>
            <button
              onClick={() => setAreaFilter('Terasa')}
              className={`px-3 py-1 text-[12px] font-semibold rounded ${
                areaFilter === 'Terasa'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Terasa
            </button>
          </div>

          {/* View mode toggle */}
          <div className="inline-flex rounded-md border border-[#DEDFD8] bg-white p-0.5">
            <button
              onClick={() => setViewMode('plan')}
              className={`p-1.5 rounded ${
                viewMode === 'plan' ? 'bg-[#F7F6F3] text-[#3D580B]' : 'text-[#63635D]'
              }`}
              title="Prikaz tlorisa"
              aria-label="Prikaz tlorisa"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${
                viewMode === 'list' ? 'bg-[#F7F6F3] text-[#3D580B]' : 'text-[#63635D]'
              }`}
              title="Prikaz seznama"
              aria-label="Prikaz seznama"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Active Summary Strip Across the Top */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 my-4">
        <div className="p-3 rounded-lg border border-[#DEDFD8] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D]">
            Skupaj miz
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#282824]">
            {summary.total}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#DEDFD8] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#256044]">
            Proste
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#256044]">
            {summary.available}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#DEDFD8] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#3D580B]">
            Zasedene
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#3D580B]">
            {summary.seated}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#DEDFD8] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#825400]">
            Posprava
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#825400]">
            {summary.needsCleaning}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#DEDFD8] bg-white flex flex-col col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D]">
            Posedeni gosti
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#282824]">
            {summary.seatedGuests}
          </span>
        </div>
      </div>

      {/* Table Cards Layout */}
      {viewMode === 'plan' ? (
        <div className="flex flex-col gap-6">
          {/* Areas Separation */}
          {(['Jedilnica', 'Terasa'] as const)
            .filter((area) => areaFilter === 'all' || areaFilter === area)
            .map((areaName) => {
              const areaTables = filteredTables.filter((t) => t.area === areaName);
              if (areaTables.length === 0) return null;

              return (
                <div key={areaName} className="flex flex-col gap-3">
                  <div className="flex items-center gap-2 pb-1 border-b border-[#DEDFD8]">
                    <h2 className="text-[16px] font-bold text-[#282824]">
                      {areaName} ({areaTables.length} {pluralTables(areaTables.length)})
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {areaTables.map((table) => {
                      const activeOrder = tableOrderMap.get(table.number);
                      const isAvailable = table.status === 'available';
                      const isSeated = table.status === 'seated';
                      const isCleaning = table.status === 'needs_cleaning';

                      return (
                        <div
                          key={table.id}
                          className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                            isSeated
                              ? 'bg-[#FFFFFF] border-[#3D580B] shadow-sm'
                              : isCleaning
                              ? 'bg-[#FFF2D1]/40 border-[#825400]/40'
                              : 'bg-[#FFFFFF] border-[#DEDFD8] hover:border-[#63635D]'
                          }`}
                        >
                          <div>
                            {/* Card Top: Number, shape/cap badge, Status */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-[20px] font-bold text-[#282824]">
                                  Miza {table.number}
                                </span>
                                <div className="flex items-center gap-1.5 text-[12px] text-[#63635D] mt-0.5">
                                  <Users className="w-3.5 h-3.5" />
                                  <span>
                                    {table.capacity} {pluralPeople(table.capacity)} ({table.shape === 'round' ? 'okrogla' : table.shape === 'booth' ? 'separe' : 'kvadratna'})
                                  </span>
                                </div>
                              </div>

                              {/* Status Badge */}
                              <div>
                                {isAvailable && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EAF5EE] text-[#256044] border border-[#256044]/20">
                                    Prosta
                                  </span>
                                )}
                                {isSeated && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EDF3E4] text-[#3D580B] border border-[#3D580B]/30">
                                    Zasedena
                                  </span>
                                )}
                                {isCleaning && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/40">
                                    Posprava
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Active Order Summary (if seated) */}
                            {isSeated && activeOrder && (
                              <div className="mt-3 p-2.5 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] text-[12px] flex flex-col gap-1">
                                <div className="flex justify-between items-center">
                                  <span className="font-bold text-[#282824]">
                                    {activeOrder.orderNumber}
                                  </span>
                                  <span className="font-semibold text-[#3D580B] tabular-nums">
                                    {formatCents(activeOrder.totalDueCents)}
                                  </span>
                                </div>
                                <div className="flex justify-between text-[#63635D]">
                                  <span>
                                    {table.currentGuestCount || activeOrder.guestCount} {pluralGuests(
                                      table.currentGuestCount || activeOrder.guestCount
                                    )}
                                  </span>
                                  <span>{activeOrder.serviceStatus === 'draft' ? 'osnutek' : activeOrder.serviceStatus === 'sent' ? 'poslano' : activeOrder.serviceStatus === 'preparing' ? 'v pripravi' : activeOrder.serviceStatus === 'ready' ? 'pripravljeno' : activeOrder.serviceStatus === 'served' ? 'postreženo' : activeOrder.serviceStatus}</span>
                                </div>
                                {table.seatedAt && (
                                  <div className="text-[11px] text-[#63635D] flex items-center gap-1 pt-0.5">
                                    <Clock className="w-3 h-3" />
                                    <span>Od {formatTime(table.seatedAt)}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {isAvailable && (() => {
                              const now = new Date();
                              const todayStr = dateKey(now);
                              const nowM = now.getHours() * 60 + now.getMinutes();
                              const nextRes = reservations
                                .filter((r) => {
                                  if (r.date !== todayStr || r.tableId !== table.id) return false;
                                  if (r.status !== 'booked' && r.status !== 'arrived') return false;
                                  const rm = parseHHMM(r.time);
                                  return r.status === 'arrived' || (rm >= nowM - 15 && rm <= nowM + 180);
                                })
                                .sort((a, b) => a.time.localeCompare(b.time))[0];
                              if (!nextRes) return null;
                              const lastName = nextRes.guestName.trim().split(/\s+/).slice(-1)[0];
                              return (
                                <div
                                  className={`mt-2 flex items-center gap-1.5 text-[12px] font-medium ${
                                    nextRes.status === 'arrived' ? 'text-[#825400]' : 'text-[#63635D]'
                                  }`}
                                >
                                  <CalendarClock className="w-3 h-3 shrink-0" />
                                  <span>
                                    {nextRes.status === 'arrived'
                                      ? `${lastName} je prispel/a`
                                      : `Naslednja: ${lastName} · ${nextRes.partySize} · ${formatHHMM(nextRes.time)}`}
                                  </span>
                                </div>
                              );
                            })()}

                            {isCleaning && (
                              <div className="mt-3 p-2 rounded bg-[#FFF2D1] border border-[#825400]/20 text-[12px] text-[#825400]">
                                Miza je zaključena. Čaka na pospravljanje in pripravo.
                              </div>
                            )}
                          </div>

                          {/* Direct Actions on Card */}
                          <div className="pt-4 border-t border-[#DEDFD8] flex items-center gap-2 mt-4">
                            {isAvailable && (
                              <button
                                onClick={() => setSeatingTable(table)}
                                className="h-[44px] w-full rounded-md bg-[#282824] text-white text-[13px] font-semibold hover:bg-black transition-colors flex items-center justify-center gap-1.5"
                              >
                                <PlusCircle className="w-4 h-4" />
                                Posedi goste
                              </button>
                            )}

                            {isSeated && (
                              <div className="flex items-center gap-1.5 w-full">
                                {activeOrder ? (
                                  <button
                                    onClick={() => onOpenOrderInRegister(activeOrder)}
                                    className="h-[38px] flex-1 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-1"
                                    title="Odpri aktivno naročilo neposredno v blagajni"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    Odpri račun
                                  </button>
                                ) : (
                                  <button
                                    onClick={() =>
                                      onSeatParty({
                                        tableNumber: table.number,
                                        guestCount: table.currentGuestCount || 2,
                                        customerId: null,
                                        customerName: null,
                                      })
                                    }
                                    className="h-[38px] flex-1 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609]"
                                  >
                                    Začni osnutek
                                  </button>
                                )}

                                <button
                                  onClick={() => handleOpenReleaseModal(table)}
                                  className="h-[38px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1"
                                  title="Sprosti mizo, naročilo ostane odprto"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                  Sprosti
                                </button>
                                <button
                                  onClick={() => handleOpenTransferModal(table)}
                                  className="h-[38px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3]"
                                  title="Prestavi naročilo na prosto mizo"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleOpenMergeModal(table)}
                                  className="h-[38px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3]"
                                  title="Združi z drugo zasedeno mizo"
                                >
                                  <Merge className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            {isCleaning && (
                              <button
                                onClick={() => handleMarkClean(table)}
                                className="h-[38px] w-full rounded-md bg-[#256044] text-white text-[13px] font-semibold hover:bg-[#1f5039] transition-colors flex items-center justify-center gap-1.5"
                              >
                                <Sparkles className="w-4 h-4" />
                                Označi kot čisto
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      ) : (
        /* List View */
        <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-hidden">
          <table className="w-full text-left text-[14px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[12px] font-semibold text-[#63635D] uppercase tracking-wider">
                <th className="p-3.5">Miza</th>
                <th className="p-3.5">Prostor</th>
                <th className="p-3.5">Kapaciteta</th>
                <th className="p-3.5">Oblika</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Trenutni gosti</th>
                <th className="p-3.5">Povezan račun</th>
                <th className="p-3.5 text-right">Dejanja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {filteredTables.map((table) => {
                const activeOrder = tableOrderMap.get(table.number);
                return (
                  <tr key={table.id} className="hover:bg-[#F7F6F3] h-[52px]">
                    <td className="p-3.5 font-bold text-[#282824]">Miza {table.number}</td>
                    <td className="p-3.5 text-[#63635D]">{table.area}</td>
                    <td className="p-3.5 tabular-nums">{table.capacity} {pluralPeople(table.capacity)}</td>
                    <td className="p-3.5 text-[#63635D]">{table.shape === 'round' ? 'Okrogla' : table.shape === 'booth' ? 'Separe' : 'Kvadratna'}</td>
                    <td className="p-3.5">
                      {table.status === 'available' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EAF5EE] text-[#256044]">
                          Prosta
                        </span>
                      )}
                      {table.status === 'seated' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EDF3E4] text-[#3D580B]">
                          Zasedena
                        </span>
                      )}
                      {table.status === 'needs_cleaning' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FFF2D1] text-[#825400]">
                          Posprava
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 tabular-nums">
                      {table.status === 'seated' ? table.currentGuestCount || '-' : '-'}
                    </td>
                    <td className="p-3.5 font-semibold text-[#282824]">
                      {activeOrder ? activeOrder.orderNumber : '-'}
                    </td>
                    <td className="p-3.5 text-right">
                      {table.status === 'available' && (
                        <button
                          onClick={() => setSeatingTable(table)}
                          className="h-[44px] px-3 rounded bg-[#282824] text-white text-[12px] font-semibold hover:bg-black"
                        >
                          Posedi goste
                        </button>
                      )}
                      {table.status === 'seated' && activeOrder && (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => onOpenOrderInRegister(activeOrder)}
                            className="h-[32px] px-3 rounded bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609]"
                          >
                            Odpri račun
                          </button>
                          <button
                            onClick={() => handleOpenReleaseModal(table)}
                            className="h-[32px] px-2 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1"
                            title="Sprosti mizo, naročilo ostane odprto"
                          >
                            <LogOut className="w-3 h-3" />
                            Sprosti
                          </button>
                        </div>
                      )}
                      {table.status === 'needs_cleaning' && (
                        <button
                          onClick={() => handleMarkClean(table)}
                          className="h-[32px] px-3 rounded bg-[#256044] text-white text-[12px] font-semibold hover:bg-[#1f5039]"
                        >
                          Označi čisto
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Seat Guests Dialog */}
      <SeatPartyDialog
        open={Boolean(seatingTable)}
        guestName="Brez rezervacije"
        initialPartySize={seatingTable ? Math.min(2, seatingTable.capacity) : 2}
        allowPartyEdit
        preferredTableId={seatingTable?.id || null}
        tables={tables}
        onConfirm={(tableNumber, partySize) => {
          setSeatingTable(null);
          onSeatParty({
            tableNumber,
            guestCount: partySize,
            customerId: null,
            customerName: null,
          });
        }}
        onClose={() => setSeatingTable(null)}
      />

      {/* Transfer Table Modal */}
      {transferringTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTransferringTable(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-table-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-sm p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="transfer-table-title" className="font-semibold text-[17px] text-[#282824]">
                Premik mize {transferringTable.number}
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setTransferringTable(null)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <p className="text-[13px] text-[#63635D]">
              Izberite prosto ciljno mizo, na katero želite prenesti aktivno naročilo in goste.
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Ciljna miza:
              </label>
              <select
                value={targetTableNumber ?? ''}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  setTargetTableNumber(Number.isFinite(parsed) ? parsed : null);
                }}
                className="h-[44px] px-3 rounded border border-[#DEDFD8] text-[14px]"
              >
                {tables
                  .filter((t) => t.status === 'available' && t.number !== transferringTable.number)
                  .map((t) => (
                    <option key={t.id} value={t.number}>
                      Miza {t.number} ({t.area}, {t.capacity} {pluralPeople(t.capacity)})
                    </option>
                  ))}
              </select>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setTransferringTable(null)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmTransfer}
                disabled={targetTableNumber === null}
                className="h-[40px] px-5 rounded bg-[#3D580B] disabled:opacity-50 text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Potrdi premik
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merge Seated Tables Modal */}
      {mergingTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMergingTable(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="merge-table-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-sm p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="merge-table-title" className="font-semibold text-[17px] text-[#282824]">
                Združi mizo {mergingTable.number}
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setMergingTable(null)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <p className="text-[13px] text-[#63635D]">
              Vse postavke z mize {mergingTable.number} se prenesejo na izbrano ciljno mizo, miza {mergingTable.number} pa se sprosti.
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Združi v ciljno mizo:
              </label>
              <select
                value={mergeTargetNumber ?? ''}
                onChange={(e) => setMergeTargetNumber(parseInt(e.target.value, 10))}
                className="h-[44px] px-3 rounded border border-[#DEDFD8] text-[14px] bg-white"
              >
                {tables
                  .filter((t) => t.status === 'seated' && t.number !== mergingTable.number)
                  .map((t) => {
                    const ord = tableOrderMap.get(t.number);
                    return (
                      <option key={t.id} value={t.number}>
                        Miza {t.number} ({t.area}
                        {ord ? ` · ${ord.orderNumber} · ${formatCents(ord.totalDueCents)}` : ''})
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setMergingTable(null)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmMerge}
                disabled={mergeTargetNumber === null}
                className="h-[40px] px-5 rounded bg-[#3D580B] disabled:opacity-50 text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Združi mizi
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Release Table Modal */}
      {releasingTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReleasingTable(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="release-table-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-sm p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="release-table-title" className="font-semibold text-[17px] text-[#282824]">
                Sprosti mizo {releasingTable.number}
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setReleasingTable(null)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Miza se bo sprostila in postala prosta.{' '}
              {tableOrderMap.get(releasingTable.number)
                ? `Naročilo ${tableOrderMap.get(releasingTable.number)?.orderNumber} pa ostane odprto brez mize; račun ne bo zaključen.`
                : ''}{' '}
              Nadaljuj?
            </p>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setReleasingTable(null)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmRelease}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Sprosti mizo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
