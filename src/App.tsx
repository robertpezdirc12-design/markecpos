import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ActiveNav,
  Customer,
  DiscountRule,
  MenuItem,
  Order,
  OrderLine,
  RestaurantTable,
  Route,
  StockChange,
} from './types';
import { recalculateOrderTotals, registerQuotaErrorHandler, useStorage } from './storage';
import { formatGoogleAuthError, isPopupCancelledError } from './firebase';
import { buildTickets } from './lib/kds';
import { evaluateWorkTimeControl } from './lib/attendance';
import { activeScheduledRules } from './lib/discounts';
import { splitOrderLines } from './lib/splitOrderLines';
import { canSend, computeSendStockChanges, roundStockQty, stockStatus } from './lib/stock';
import { useNow } from './hooks/useNow';
import { useIdleLock } from './hooks/useIdleLock';
import { Navigation } from './components/Navigation';
import { RegisterView } from './components/RegisterView';
import { OrdersView } from './components/OrdersView';
import { KitchenView } from './components/kitchen/KitchenView';
import { TablesView } from './components/TablesView';
import { ReservationsView } from './components/reservations/ReservationsView';
import { MenuView } from './components/MenuView';
import { InventoryView } from './components/inventory/InventoryView';
import { DiscountsView } from './components/discounts/DiscountsView';
import { CustomersView } from './components/CustomersView';
import { ShiftsView } from './components/ShiftsView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { AttendanceModal } from './components/attendance/AttendanceModal';
import { ManagerPinDialog } from './components/ManagerPinDialog';
import { OperatorAccessModal } from './components/OperatorAccessModal';
import { getOperatorPermissions } from './lib/permissions';
import { canCloseOrder, type CloseOrderGuard } from './lib/orderClose';
import { canViewNav } from './components/Navigation';
import { getClockedInOperatorIds } from './lib/operatorAuth';
import { Toast, ToastMessage } from './components/Toast';
import { OfflineBanner } from './components/OfflineBanner';

const Landing = lazy(() =>
  import('./components/landing/Landing').then((m) => ({ default: m.Landing }))
);
const ReportsView = lazy(() =>
  import('./components/reports/ReportsView').then((m) => ({
    default: m.ReportsView,
  }))
);

const NAV_TITLES: Record<ActiveNav, string> = {
  register: 'Blagajna',
  orders: 'Naročila',
  kitchen: 'Kuhinjski zaslon',
  tables: 'Mize',
  reservations: 'Rezervacije',
  menu: 'Jedilnik',
  inventory: 'Zaloga',
  discounts: 'Popusti',
  customers: 'Stranke',
  reports: 'Poročila',
  shifts: 'Izmene',
  settings: 'Nastavitve',
};

const VALID_NAVS = new Set<ActiveNav>(Object.keys(NAV_TITLES) as ActiveNav[]);

function parseHashRoute(): Route {
  const raw = window.location.hash || '';
  if (raw === '' || raw === '#' || raw === '#/') {
    return { kind: 'landing' };
  }
  const clean = raw.replace(/^#\/?/, '');
  const [pathPart, queryPart] = clean.split('?');
  const seg = pathPart.split('/')[0] as ActiveNav;
  if (VALID_NAVS.has(seg)) {
    const params = new URLSearchParams(queryPart || '');
    return {
      kind: 'app',
      nav: seg,
      zReportToday: seg === 'reports' && params.get('z') === 'today',
          };
        }
        return { kind: 'notFound' };
      }

export function App() {
  const {
    settings,
    operators,
    activeOperator,
    menuItems,
    categories,
    modifierGroups,
    tables,
    customers,
    orders,
    orderHistory,
    shifts,
    reservations,
    waitlist,
    discountRules,
    stockLog,
    deliveryNotes,
    attendance,
    workTimeEntries,
    addWorkTimeEntry,
    deleteWorkTimeEntry,
    currentShift,
    currentRegisterOrderId,
    storageBytesUsed,
    authUser,
    cloudStatus,
    cloudError,
    signInCloud,
    signOutCloud,
    saveSettings,
    saveOperators,
    setActiveOperatorId,
    setCurrentRegisterOrderId,
    saveMenuItem,
    saveCategory,
    saveCategoriesBatch,
    saveModifierGroup,
    importCatalogDefaults,
    saveTable,
    saveTablesBatch,
    saveOrder,
    issueStornoCreditNote,
    reopenInvoiceAsDraft,
    syncFiscalQueue,
    createDraftOrder,
    openShift,
    closeShift,
    addCashMovement,
    clockIn,
    clockOut,
    startBreak,
    endBreak,
    startBusinessTrip,
    endBusinessTrip,
    updateAttendanceRecord,
    saveCustomer,
    saveReservation,
    saveWaitlistEntry,
    saveDiscountRule,
    deleteDiscountRule,
    applyStockChanges,
    receiveDeliveryNote,
    bumpLines,
    unbumpLines,
    exportCSV,
    resetAllData,
  } = useStorage();

  const [route, setRoute] = useState<Route>(() => parseHashRoute());
  const now = useNow(30000);

  const [currentOrder, setCurrentOrder] = useState<Order>(() => {
    const byId = currentRegisterOrderId
      ? orders.find((o) => o.id === currentRegisterOrderId)
      : undefined;
    if (byId && byId.serviceStatus !== 'closed' && byId.serviceStatus !== 'canceled') {
      return byId;
    }
    const existingDraft = orders.find((o) => o.serviceStatus === 'draft');
    if (existingDraft) return existingDraft;
    return createDraftOrder('dine_in', 1, 2);
  });

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [reportsPinOpen, setReportsPinOpen] = useState(false);
      const [reportsUnlocked, setReportsUnlocked] = useState(false);
      const [pinDialogNav, setPinDialogNav] = useState<ActiveNav | null>(null);
      const [pinUnlockedNav, setPinUnlockedNav] = useState<ActiveNav | null>(null);
    const [authSigningIn, setAuthSigningIn] = useState(false);
    const [isOperatorUnlocked, setIsOperatorUnlocked] = useState(false);
    const [isOperatorAccessOpen, setIsOperatorAccessOpen] = useState(false);
        const [operatorAccessMode, setOperatorAccessMode] = useState<'lock' | 'switch'>('lock');
        useIdleLock(
          isOperatorUnlocked && route.kind !== 'landing' && route.kind !== 'notFound',
          settings.autoLockMinutes ?? 0,
          () => {
            setIsOperatorAccessOpen(false);
            setIsOperatorUnlocked(false);
          }
        );
        const permissions = getOperatorPermissions(activeOperator);
        const navAllowed = (nav: ActiveNav) =>
          canViewNav(permissions, activeOperator.role, nav) || pinUnlockedNav === nav;

    const clockedInOperatorIds = useMemo(
      () => getClockedInOperatorIds(attendance),
      [attendance]
    );

  useEffect(() => {
    setReportsUnlocked(false);
    setReportsPinOpen(false);
  }, [activeOperator.id]);

  const activeAttendanceRecord = useMemo(() => {
    return attendance.find(
      (a) => a.operatorId === activeOperator.id && a.state !== 'completed'
    );
  }, [attendance, activeOperator.id]);

  const activeAttendanceState = activeAttendanceRecord?.state;

  const showToast = (
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info'
  ) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    registerQuotaErrorHandler(() => {
      showToast(
        'Pomnilnik brskalnika je poln. Izvozite CSV datoteke v Nastavitvah in ponastavite demo podatke.',
        'error'
      );
    });
    return () => registerQuotaErrorHandler(null);
  }, []);

  useEffect(() => {
    if (cloudError) {
      showToast(`Sinhronizacija v oblaku ni uspela: ${cloudError}`, 'error');
    }
  }, [cloudError]);

  const handleSignInCloud = async () => {
    if (authSigningIn) return;
    setAuthSigningIn(true);
    try {
      const outcome = await signInCloud();
      if (outcome.status === 'redirecting') {
        showToast('Preusmerjanje na Google prijavo…', 'info');
      } else {
        showToast('Prijava uspešna — sinhronizacija v oblaku je aktivna.', 'success');
      }
    } catch (err) {
      showToast(
        formatGoogleAuthError(err),
        isPopupCancelledError(err) ? 'warning' : 'error'
      );
    } finally {
      setAuthSigningIn(false);
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (route.kind === 'landing') {
          document.title = 'markecpos · Gostinska POS blagajna';
        } else if (route.kind === 'notFound') {
          document.title = '404 · markecpos';
        } else {
          document.title = `${NAV_TITLES[route.nav]} · markecpos`;
        }
    window.scrollTo(0, 0);
    const timer = window.setTimeout(() => {
      document.getElementById('view-title')?.focus({ preventScroll: true });
    }, 20);
    return () => window.clearTimeout(timer);
  }, [route]);

  const navigateTo = (nav: ActiveNav) => {
    window.location.hash = `#/${nav}`;
  };

  // Keep current order in step with storage
  useEffect(() => {
    if (currentOrder) {
      const match = orders.find((o) => o.id === currentOrder.id);
      if (match) {
        setCurrentOrder(match);
      }
    }
  }, [orders]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpdateCurrentOrder = (updated: Order): Order => {
    const saved = saveOrder(updated);
    setCurrentOrder(saved);
    setCurrentRegisterOrderId(saved.id);
    return saved;
  };

  const handleHoldOrder = (order: Order) => {
    saveOrder(order);
    showToast(`Naročilo ${order.orderNumber} shranjeno kot osnutek`, 'info');
    const newDraft = createDraftOrder('dine_in', null, 2);
    setCurrentOrder(newDraft);
    setCurrentRegisterOrderId(newDraft.id);
  };

  const salesBlockedByClockIn = Boolean(settings.requireClockInForSales) && !activeAttendanceRecord;

  const ensureSalesAllowed = (): boolean => {
    if (!salesBlockedByClockIn) return true;
    showToast(
      'Za prodajo v blagajni morate najprej registrirati prihod na delo.',
      'error'
    );
    return false;
  };

  const handleSendOrder = (order: Order, newlySentLines: OrderLine[]): boolean => {
    if (!ensureSalesAllowed()) return false;
    const check = canSend(
      newlySentLines.map((l) => ({ ...l, sent: false })),
      menuItems
    );
    if (check.ok === false) {
      showToast(
        `Premalo zaloge: ${check.itemName} (na voljo še ${check.remaining}).`,
        'error'
      );
      return false;
    }

    const saved = saveOrder(order);
    setCurrentOrder(saved);
    setCurrentRegisterOrderId(saved.id);

    if (order.type === 'dine_in' && order.tableNumber !== null) {
      const table = tables.find((t) => t.number === order.tableNumber);
      if (table && table.status !== 'seated') {
        saveTable({
          ...table,
          status: 'seated',
          currentOrderId: order.id,
          currentGuestCount: order.guestCount,
          seatedAt: table.seatedAt || new Date().toISOString(),
        });
      }
    }

    const menuMap = new Map<string, MenuItem>(menuItems.map((m) => [m.id, m]));
    const { changes: stockChanges, deductedByItem } = computeSendStockChanges(
      newlySentLines,
      menuItems,
      order.orderNumber
    );

    if (stockChanges.length > 0) {
      applyStockChanges(stockChanges);
      for (const [itemId, qty] of deductedByItem.entries()) {
        const m = menuMap.get(itemId);
        if (!m) continue;
        const nextQty = Math.max(0, roundStockQty(m.stockOnHand - qty));
        if (nextQty === 0 && m.stockOnHand > 0) {
          showToast(`${m.name} je razprodano (skrito).`, 'warning');
        } else if (nextQty > 0 && nextQty <= m.lowStockAt && m.stockOnHand > m.lowStockAt) {
          showToast(`${m.name} — nizka zaloga: še ${nextQty}.`, 'warning');
        }
      }
    }

    return true;
  };

  const handleSplitOrderByItems = (
    sourceOrder: Order,
    moveQtyByLineId: Record<string, number>
  ): Order => {
    const nowIso = new Date().toISOString();
    const menuItemsMap = new Map<string, MenuItem>(menuItems.map((m) => [m.id, m]));
    const discountRulesMap = new Map<string, DiscountRule>(discountRules.map((r) => [r.id, r]));

    const { remainingLines, movedLines } = splitOrderLines(sourceOrder, moveQtyByLineId);

        const origAfterLines = Math.max(
      0,
      sourceOrder.subtotalCents - sourceOrder.compCents - sourceOrder.lineDiscountCents
    );
    const movedAfterLines = movedLines
      .filter((l) => !l.voided)
      .reduce((s, l) => s + Math.max(0, l.lineTotalCents - l.lineDiscountCents), 0);

    const stayDiscounts: typeof sourceOrder.orderDiscounts = [];
    const movedDiscounts: typeof sourceOrder.orderDiscounts = [];
    const tsBase = Date.now();
    sourceOrder.orderDiscounts.forEach((od, idx) => {
      if (od.kind === 'percent') {
        stayDiscounts.push({
          ...od,
          source: od.source === 'coupon' ? 'manual' : od.source,
          ruleId: od.source === 'coupon' ? null : od.ruleId,
        });
        movedDiscounts.push({
          ...od,
          id: `od-split-${tsBase}-${idx}`,
          source: od.source === 'coupon' ? 'manual' : od.source,
          ruleId: od.source === 'coupon' ? null : od.ruleId,
          amountCents: 0,
        });
      } else {
        const movedVal =
          origAfterLines > 0
            ? Math.round((od.value * movedAfterLines) / origAfterLines)
            : 0;
        const stayVal = Math.max(0, od.value - movedVal);
        if (stayVal > 0) {
          stayDiscounts.push({ ...od, value: stayVal, amountCents: 0 });
        }
        if (movedVal > 0) {
          movedDiscounts.push({
            ...od,
            id: `od-split-${tsBase}-${idx}`,
            value: movedVal,
            amountCents: 0,
          });
        }
      }
    });

    let updatedSource = recalculateOrderTotals(
      {
        ...sourceOrder,
        lines: remainingLines,
        orderDiscounts: stayDiscounts,
        timeline: [
          ...sourceOrder.timeline,
          {
            timestamp: nowIso,
            description: `Račun razdeljen po postavkah (${movedLines.reduce((s, l) => s + l.quantity, 0)} kos prenesenih)`,
            operatorName: activeOperator.name,
          },
        ],
      },
      settings,
      menuItemsMap,
      discountRulesMap
    );

    const hasSentInMoved = movedLines.some((l) => l.sent);
    const freshDraft = createDraftOrder(
      sourceOrder.type,
      sourceOrder.tableNumber,
      1,
      null,
      null
    );
    let splitOrder = recalculateOrderTotals(
      {
        ...freshDraft,
        customerId: sourceOrder.customerId,
        customerName: sourceOrder.customerName,
        lines: movedLines,
        orderDiscounts: movedDiscounts,
        sentAt: hasSentInMoved ? nowIso : null,
        serviceStatus: hasSentInMoved ? 'sent' : 'draft',
        timeline: [
          ...freshDraft.timeline,
          {
            timestamp: nowIso,
            description: `Ustvarjen z delitvijo računa ${sourceOrder.orderNumber}`,
            operatorName: activeOperator.name,
          },
        ],
      },
      settings,
      menuItemsMap,
      discountRulesMap
    );

    // Uskladi morebitno zaokrožitveno razliko 1 centa, da je vsota delov enaka izvirnemu računu do centa
    const centDiff =
      updatedSource.totalDueCents + splitOrder.totalDueCents - sourceOrder.totalDueCents;
    if (centDiff !== 0) {
      if (splitOrder.orderDiscounts.length > 0) {
        const lastIdx = splitOrder.orderDiscounts.length - 1;
        const fixedDiscounts = splitOrder.orderDiscounts.map((d, i) =>
          i === lastIdx
            ? {
                ...d,
                kind: 'amount' as const,
                value: Math.max(0, d.amountCents + centDiff),
              }
            : d
        );
        splitOrder = recalculateOrderTotals(
          { ...splitOrder, orderDiscounts: fixedDiscounts },
          settings,
          menuItemsMap,
          discountRulesMap
        );
      } else if (centDiff > 0) {
        splitOrder = recalculateOrderTotals(
          {
            ...splitOrder,
            orderDiscounts: [
              {
                id: `od-round-${tsBase}`,
                ruleId: null,
                name: 'Izravnava zaokrožitve',
                kind: 'amount',
                value: centDiff,
                source: 'manual',
                couponCode: null,
                reason: 'Uskladitev delitve računa do centa',
                approvedBy: null,
                appliedAt: nowIso,
                amountCents: centDiff,
                note: null,
              },
            ],
          },
          settings,
          menuItemsMap,
          discountRulesMap
        );
      } else if (updatedSource.orderDiscounts.length > 0) {
        const lastIdx = updatedSource.orderDiscounts.length - 1;
        const fixedDiscounts = updatedSource.orderDiscounts.map((d, i) =>
          i === lastIdx
            ? {
                ...d,
                kind: 'amount' as const,
                value: Math.max(0, d.amountCents + centDiff),
              }
            : d
        );
        updatedSource = recalculateOrderTotals(
          { ...updatedSource, orderDiscounts: fixedDiscounts },
          settings,
          menuItemsMap,
          discountRulesMap
        );
      }
    }

    saveOrder(updatedSource);
    const savedSplit = saveOrder(splitOrder);
    setCurrentOrder(savedSplit);
    setCurrentRegisterOrderId(savedSplit.id);
    showToast(
      `Ustvarjen deljeni račun ${savedSplit.orderNumber}. Z njim lahko takoj sprejmete plačilo.`,
      'success'
    );
    return savedSplit;
  };

  const handleCloseOrder = (order: Order) => {
      if (!ensureSalesAllowed()) return;
      const closeGuard = canCloseOrder(order);
          if (!closeGuard.ok) {
            const message = (closeGuard as Extract<CloseOrderGuard, { ok: false }>).message;
            showToast(message, 'error');
            return;
          }
    const nowIso = new Date().toISOString();
    const workTimeEval = evaluateWorkTimeControl(activeOperator, attendance, nowIso, settings);
    if (workTimeEval.blocked) {
      showToast(
        `Računa ni mogoče izdati: ${workTimeEval.violations.map((v) => v.message).join(' ')}`,
        'error'
      );
      return;
    }
    if (workTimeEval.warning) {
      showToast(
        `Opozorilo delovnega časa: ${workTimeEval.violations.map((v) => v.message).join(' ')}`,
        'warning'
      );
    }
    const closedOrder: Order = {
      ...order,
      serviceStatus: 'closed',
      closedAt: nowIso,
      timeline: [
        ...order.timeline,
        {
          timestamp: nowIso,
          description: 'Naročilo zaključeno in zaprto',
          operatorName: activeOperator.name,
        },
      ],
    };
    const savedClosed = saveOrder(closedOrder);

    // Posodobimo statistiko povezane stranke (število obiskov, skupna poraba, zadnji obisk)
    if (savedClosed.customerId) {
      const cust = customers.find((c) => c.id === savedClosed.customerId);
      if (cust) {
        const netOrderPaid = Math.max(
          0,
          savedClosed.amountPaidCents - savedClosed.refundedAmountCents
        );
        const nextCount = (cust.orderCount ?? cust.totalOrdersCount ?? 0) + 1;
        const nextSpend = (cust.netPaidCents ?? cust.totalSpendCents ?? 0) + netOrderPaid;
        saveCustomer({
          ...cust,
          orderCount: nextCount,
          totalOrdersCount: nextCount,
          netPaidCents: nextSpend,
          totalSpendCents: nextSpend,
          lastVisit: nowIso,
          lastVisitAt: nowIso,
        });
      }
    }

    if (savedClosed.type === 'dine_in' && savedClosed.tableNumber !== null) {
      const table = tables.find((t) => t.number === savedClosed.tableNumber);
      const otherOpenOnTable = orders.find(
        (o) =>
          o.id !== savedClosed.id &&
          o.type === 'dine_in' &&
          o.tableNumber === savedClosed.tableNumber &&
          o.serviceStatus !== 'closed' &&
          o.serviceStatus !== 'canceled'
      );
      if (table) {
        if (otherOpenOnTable) {
          saveTable({
            ...table,
            currentOrderId: otherOpenOnTable.id,
          });
        } else {
          saveTable({
            ...table,
            status: 'needs_cleaning',
            currentOrderId: null,
            currentGuestCount: null,
            seatedAt: null,
          });
        }
      }
    }

    showToast(
      savedClosed.type === 'dine_in' && savedClosed.tableNumber !== null
        ? `Račun ${savedClosed.orderNumber} zaključen. Miza čaka na čiščenje.`
        : `Račun ${savedClosed.orderNumber} zaključen.`,
      'success'
    );
    if (currentOrder.id === savedClosed.id) {
      const newDraft = createDraftOrder('dine_in', null, 2);
      setCurrentOrder(newDraft);
      setCurrentRegisterOrderId(newDraft.id);
    }
  };

  const handleIssuePurchaseOrderForOrder = (
    sourceOrder: Order,
    buyerDetails: {
      isB2bInvoice: boolean;
      buyerCompanyName: string | null;
      buyerTaxId: string | null;
      buyerAddress: string | null;
    },
    purchaseOrderNumber: string
  ): Order => {
    if (!ensureSalesAllowed()) return sourceOrder;
    const nowIso = new Date().toISOString();
    const workTimeEval = evaluateWorkTimeControl(activeOperator, attendance, nowIso, settings);
    if (workTimeEval.blocked) {
      showToast(
        `Računa ni mogoče izdati: ${workTimeEval.violations.map((v) => v.message).join(' ')}`,
        'error'
      );
      return sourceOrder;
    }
    if (workTimeEval.warning) {
      showToast(
        `Opozorilo delovnega časa: ${workTimeEval.violations.map((v) => v.message).join(' ')}`,
        'warning'
      );
    }
    const poLabel = purchaseOrderNumber ? ` (naročilnica ${purchaseOrderNumber})` : '';
    const closedOrder: Order = {
      ...sourceOrder,
      ...buyerDetails,
      purchaseOrderNumber: purchaseOrderNumber || null,
      serviceStatus: 'closed',
      closedAt: nowIso,
      timeline: [
        ...sourceOrder.timeline,
        {
          timestamp: nowIso,
          description: `Izdan račun z naročilnico${poLabel} — kasnejše plačilo · R1: ${
            buyerDetails.buyerCompanyName || 'kupec'
          }`,
          operatorName: activeOperator.name,
        },
      ],
    };
    const savedClosed = saveOrder(closedOrder);

    if (savedClosed.type === 'dine_in' && savedClosed.tableNumber !== null) {
      const table = tables.find((t) => t.number === savedClosed.tableNumber);
      const otherOpenOnTable = orders.find(
        (o) =>
          o.id !== savedClosed.id &&
          o.type === 'dine_in' &&
          o.tableNumber === savedClosed.tableNumber &&
          o.serviceStatus !== 'closed' &&
          o.serviceStatus !== 'canceled'
      );
      if (table) {
        if (otherOpenOnTable) {
          saveTable({ ...table, currentOrderId: otherOpenOnTable.id });
        } else {
          saveTable({
            ...table,
            status: 'needs_cleaning',
            currentOrderId: null,
            currentGuestCount: null,
            seatedAt: null,
          });
        }
      }
    }

    showToast(
      `Račun ${savedClosed.orderNumber} izdan na naročilnico${poLabel} — kasnejše plačilo.`,
      'success'
    );
    if (currentOrder.id === savedClosed.id) {
      const newDraft = createDraftOrder('dine_in', null, 2);
      setCurrentOrder(newDraft);
      setCurrentRegisterOrderId(newDraft.id);
    }
    return savedClosed;
  };

  const handleOrderUpdateFromList = (updated: Order) => {
    const prev = orders.find((o) => o.id === updated.id);
    const saved = saveOrder(updated);

    // Če je bilo zabeleženo vračilo na že zaprtem naročilu stranke, odštejemo iz porabe stranke
    if (
      prev &&
      prev.serviceStatus === 'closed' &&
      saved.customerId &&
      saved.refundedAmountCents > prev.refundedAmountCents
    ) {
      const refundDelta = saved.refundedAmountCents - prev.refundedAmountCents;
      const cust = customers.find((c) => c.id === saved.customerId);
      if (cust) {
        const nextSpend = Math.max(
          0,
          (cust.netPaidCents ?? cust.totalSpendCents ?? 0) - refundDelta
        );
        saveCustomer({
          ...cust,
          netPaidCents: nextSpend,
          totalSpendCents: nextSpend,
        });
      }
    }

    // Če je bilo preklicano zasedeno naročilo na mizi, mizo sprostimo
    if (
      prev &&
      prev.serviceStatus !== 'canceled' &&
      saved.serviceStatus === 'canceled' &&
      saved.type === 'dine_in' &&
      saved.tableNumber !== null
    ) {
      const table = tables.find((t) => t.number === saved.tableNumber);
      if (table && table.currentOrderId === saved.id) {
        saveTable({
          ...table,
          status: 'available',
          currentOrderId: null,
          currentGuestCount: null,
          seatedAt: null,
        });
      }
    }
  };

  const handleSelectOrderForRegister = (order: Order) => {
    setCurrentOrder(order);
    setCurrentRegisterOrderId(order.id);
    navigateTo('register');
  };

  const handleSeatParty = (params: {
    tableNumber: number;
    guestCount: number;
    customerId: string | null;
    customerName: string | null;
    reservationId?: string;
    waitlistId?: string;
  }) => {
    const table = tables.find((t) => t.number === params.tableNumber);
    if (!table || table.status !== 'available') {
      showToast(`Miza ${params.tableNumber} je že zasedena.`, 'error');
      return;
    }

    const customer = params.customerId
      ? customers.find((c) => c.id === params.customerId) || null
      : null;

    const draft = createDraftOrder(
      'dine_in',
      params.tableNumber,
      params.guestCount,
      customer,
      params.reservationId || null
    );
    if (!customer && params.customerName) {
      draft.customerName = params.customerName;
    }
    const savedOrder = saveOrder(draft);
    const nowIso = new Date().toISOString();

    saveTable({
      ...table,
      status: 'seated',
      currentOrderId: savedOrder.id,
      currentGuestCount: params.guestCount,
      seatedAt: nowIso,
    });

    if (params.reservationId) {
      const res = reservations.find((r) => r.id === params.reservationId);
      if (res) {
        saveReservation({
          ...res,
          status: 'seated',
          seatedAt: nowIso,
          tableId: table.id,
          orderId: savedOrder.id,
        });
      }
    }

    if (params.waitlistId) {
      const wl = waitlist.find((w) => w.id === params.waitlistId);
      if (wl) {
        saveWaitlistEntry({
          ...wl,
          status: 'seated',
          seatedAt: nowIso,
          tableId: table.id,
        });
      }
    }

    setCurrentOrder(savedOrder);
    setCurrentRegisterOrderId(savedOrder.id);
    navigateTo('register');
    showToast(
      `Posedeni gosti: ${params.customerName || 'Brez rezervacije'} (${params.guestCount}), miza ${params.tableNumber}.`,
      'success'
    );
  };

  const handleStartOrderForCustomer = (customer: Customer) => {
    const newDraft = createDraftOrder('dine_in', null, 2, customer, null);
    const saved = saveOrder(newDraft);
    setCurrentOrder(saved);
    setCurrentRegisterOrderId(saved.id);
    navigateTo('register');
    showToast(`Odprto novo naročilo za ${customer.name}`, 'info');
  };

  const handleBumpLines = (orderId: string, lineIds: string[]) => {
    const readyOrder = bumpLines(orderId, lineIds);
    if (readyOrder) {
      const target =
        readyOrder.type === 'dine_in' && readyOrder.tableNumber !== null
          ? `M${readyOrder.tableNumber}`
          : 'Za s seboj';
      showToast(`${readyOrder.orderNumber} · ${target} je pripravljeno za postrežbo.`, 'success');
    }
  };

  const activeTicketsCount = useMemo(
    () => buildTickets(orders, menuItems).activeTickets.length,
    [orders, menuItems]
  );

  const openOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.serviceStatus !== 'closed' &&
          o.serviceStatus !== 'canceled' &&
          o.serviceStatus !== 'draft'
      ).length,
    [orders]
  );

  const waitlistCount = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting' || w.status === 'notified').length,
    [waitlist]
  );

  const inventoryAlertCount = useMemo(
    () =>
      menuItems.filter(
        (m) => !m.archived && m.trackStock && (stockStatus(m) === 'low' || stockStatus(m) === 'out')
      ).length,
    [menuItems]
  );

  const happyHourLive = useMemo(
    () => activeScheduledRules(discountRules, now).length > 0,
    [discountRules, now]
  );

  if (route.kind === 'landing') {
      return (
        <Suspense fallback={null}>
          <Landing
            orderHistory={orderHistory}
            orders={orders}
            menuItems={menuItems}
            categories={categories}
            shifts={shifts}
            settings={settings}
            onNavigate={navigateTo}
          />
        </Suspense>
      );
    }

    if (route.kind === 'notFound') {
      return (
        <div className="min-h-screen bg-[#F7F6F3] text-[#282824] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-[#DEDFD8] bg-white p-6 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3D580B]">404</div>
            <h1 className="font-serif text-[22px] font-semibold mt-2">Stran ne obstaja</h1>
            <p className="mt-2 text-[13px] text-[#63635D]">
              Preveri naslov ali se vrni na blagajno. Nepravilen zapis v naslovu ni dostopen.
            </p>
            <div className="mt-4 flex flex-col sm:flex-row gap-2 justify-center">
              <a
                href="#/register"
                className="h-11 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center justify-center"
              >
                Na blagajno
              </a>
              <a
                href="#/"
                className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-semibold hover:bg-[#F7F6F3] inline-flex items-center justify-center"
              >
                Nazaj domov
              </a>
            </div>
          </div>
        </div>
      );
    }

    if (!isOperatorUnlocked) {
          return (
            <div className="min-h-screen bg-[#F7F6F3] text-[#282824]">
              <OperatorAccessModal
                open
                mode="lock"
                operators={operators}
                activeOperatorId={activeOperator?.id ?? ''}
                activeOperatorIds={clockedInOperatorIds}
                onApprove={(op) => {
                  setActiveOperatorId(op.id);
                  setIsOperatorUnlocked(true);
                }}
                onCancel={() => {}}
              />
            </div>
          );
        }

        if (!navAllowed(route.nav)) {
          return (
            <div className="min-h-screen bg-[#F7F6F3] text-[#282824] flex items-center justify-center p-6">
              <div className="w-full max-w-md rounded-xl border border-[#DEDFD8] bg-white p-6 text-center">
                <h1 className="font-serif text-[22px] font-semibold">Ta stran je zaklenjena</h1>
                <p className="mt-2 text-[13px] text-[#63635D]">
                  {activeOperator.name} ({activeOperator.role === 'manager' ? 'Vodja' : activeOperator.role === 'server' ? 'Natakar' : 'Blagajnik'}) nima pravice za {NAV_TITLES[route.nav].toLowerCase()}.
                </p>
                <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-2">
                  <a
                    href="#/register"
                    className="h-[42px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center justify-center"
                  >
                    Meni
                  </a>
                  <a
                    href="#/"
                    className="h-[42px] px-5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] inline-flex items-center justify-center"
                  >
                    Nazaj
                  </a>
                  <button
                    type="button"
                    onClick={() => setPinDialogNav(route.nav)}
                    className="h-[42px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609]"
                  >
                    Odobri dostop (PIN vodje)
                  </button>
                </div>
              </div>
              <ManagerPinDialog
                open={pinDialogNav === route.nav}
                actionSummary={`Odpri ${NAV_TITLES[route.nav]}`}
                operators={operators}
                onApprove={() => {
                  setPinUnlockedNav(route.nav);
                  setPinDialogNav(null);
                }}
                onCancel={() => setPinDialogNav(null)}
              />
            </div>
          );
        }

        return (
          <div className="min-h-screen flex bg-[#F7F6F3] text-[#282824] font-sans antialiased selection:bg-[#EDF3E4] selection:text-[#3D580B]">
            <Navigation
              activeNav={route.nav}
              onSelectNav={navigateTo}
              restaurantName={settings.name}
              operators={operators}
              activeOperator={activeOperator}
              permissions={permissions}
              onSelectOperator={() => {
                setOperatorAccessMode('switch');
                setIsOperatorAccessOpen(true);
              }}
              onLockOperator={() => {
                setIsOperatorAccessOpen(false);
                setIsOperatorUnlocked(false);
              }}
              currentShift={currentShift}
        openOrdersCount={openOrdersCount}
        activeTicketsCount={activeTicketsCount}
        waitlistCount={waitlistCount}
        inventoryAlertCount={inventoryAlertCount}
        happyHourLive={happyHourLive}
        cloudStatus={cloudStatus}
        authEmail={authUser?.email || null}
        authSigningIn={authSigningIn}
        onOpenAttendanceModal={() => setIsAttendanceModalOpen(true)}
        activeAttendanceState={activeAttendanceState}
        onSignInCloud={handleSignInCloud}
        onSignOutCloud={async () => {
          try {
            await signOutCloud();
            showToast('Odjavljeni iz oblaka. Podatki ostajajo shranjeni lokalno.', 'info');
          } catch {
            showToast('Napaka pri odjavi.', 'error');
          }
        }}
      >
        <div className="flex-1 flex flex-col h-[calc(100vh-56px)] overflow-hidden">
          {route.nav === 'register' && (
            <RegisterView
              currentOrder={currentOrder}
              menuItems={menuItems}
              categories={categories}
              modifierGroups={modifierGroups}
              tables={tables}
              customers={customers}
              operators={operators}
              activeOperator={activeOperator}
              settings={settings}
              currentShift={currentShift}
              discountRules={discountRules}
              salesBlocked={salesBlockedByClockIn}
              onSaveSettings={saveSettings}
              onUpdateOrder={handleUpdateCurrentOrder}
              onHoldOrder={handleHoldOrder}
              onSendOrder={handleSendOrder}
              onSplitOrder={handleSplitOrderByItems}
              onCloseOrder={handleCloseOrder}
              onIssuePurchaseOrder={handleIssuePurchaseOrderForOrder}
              onOpenReceipt={(ord) => setReceiptOrder(ord)}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'orders' && (
            <OrdersView
              orders={orders}
              orderHistory={orderHistory}
              tables={tables}
              menuItems={menuItems}
              operators={operators}
              settings={settings}
              activeOperator={activeOperator}
              currentShift={currentShift}
              onSelectOrderForRegister={handleSelectOrderForRegister}
              onUpdateOrder={handleOrderUpdateFromList}
              onUpdateTable={(t: RestaurantTable) => saveTable(t)}
              onCloseOrder={handleCloseOrder}
              onIssueStorno={(ord, reason, approvedBy) =>
                issueStornoCreditNote(ord, reason, approvedBy)
              }
              onReopenInvoice={(ord, reason, approvedBy) =>
                reopenInvoiceAsDraft(ord, reason, approvedBy)
              }
              onSyncFiscalQueue={(ids) => syncFiscalQueue(ids)}
              onOpenReceipt={(ord) => setReceiptOrder(ord)}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'kitchen' && (
            <KitchenView
              orders={orders}
              menuItems={menuItems}
              modifierGroups={modifierGroups}
              settings={settings}
              onBumpLines={handleBumpLines}
              onUnbumpLines={unbumpLines}
              onShowToast={showToast}
              onNavigateRegister={() => navigateTo('register')}
            />
          )}

          {route.nav === 'tables' && (
            <TablesView
              tables={tables}
              orders={orders}
              reservations={reservations}
              activeOperator={activeOperator}
              settings={settings}
              onUpdateTable={(t) => saveTable(t)}
              onUpdateTablesBatch={(batch) => saveTablesBatch(batch)}
              onUpdateOrder={(ord) => saveOrder(ord)}
              onSeatParty={handleSeatParty}
              onOpenOrderInRegister={handleSelectOrderForRegister}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'reservations' && (
            <ReservationsView
              reservations={reservations}
              waitlist={waitlist}
              tables={tables}
              customers={customers}
              orders={orders}
              onSaveReservation={saveReservation}
              onSaveWaitlistEntry={saveWaitlistEntry}
              onSeatParty={handleSeatParty}
              onOpenOrder={handleSelectOrderForRegister}
              onOpenCustomer={() => navigateTo('customers')}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'menu' && (
            <MenuView
                          menuItems={menuItems}
                          categories={categories}
                          modifierGroups={modifierGroups}
                          settings={settings}
                          activeOperator={activeOperator}
                          operators={operators}
                          onSaveMenuItem={(item) => saveMenuItem(item)}
              onSaveCategory={(cat) => saveCategory(cat)}
              onSaveCategoriesBatch={(batch) => saveCategoriesBatch(batch)}
              onSaveModifierGroup={(group) => saveModifierGroup(group)}
              onImportCatalogDefaults={importCatalogDefaults}
              onApplyStockChanges={applyStockChanges}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'inventory' && (
            <InventoryView
              menuItems={menuItems}
              categories={categories}
              stockLog={stockLog}
              deliveryNotes={deliveryNotes}
              cloudStatus={cloudStatus}
              onApplyStockChanges={applyStockChanges}
              onReceiveDeliveryNote={receiveDeliveryNote}
              onSaveMenuItem={saveMenuItem}
              onImportCatalogDefaults={importCatalogDefaults}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'discounts' && (
            <DiscountsView
              discountRules={discountRules}
              categories={categories}
              menuItems={menuItems}
              orders={orders}
              orderHistory={orderHistory}
              settings={settings}
              onSaveRule={saveDiscountRule}
              onDeleteRule={deleteDiscountRule}
              onSaveSettings={saveSettings}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'customers' && (
            <CustomersView
              customers={customers}
              orders={orders}
              deliveryNotes={deliveryNotes}
              onSaveCustomer={(c) => saveCustomer(c)}
              onStartOrderForCustomer={handleStartOrderForCustomer}
              onViewOrderDetail={(ord) => setReceiptOrder(ord)}
              onShowToast={showToast}
            />
          )}

          {route.nav === 'reports' &&
            (getOperatorPermissions(activeOperator).reports || reportsUnlocked ? (
              <Suspense fallback={null}>
                <ReportsView
                  orders={orders}
                  orderHistory={orderHistory}
                  shifts={shifts}
                  menuItems={menuItems}
                  categories={categories}
                  settings={settings}
                  deliveryNotes={deliveryNotes}
                  initialZOpen={Boolean(route.zReportToday)}
                  onShowToast={showToast}
                />
              </Suspense>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
                <h1
                  id="view-title"
                  tabIndex={-1}
                  className="font-serif font-semibold text-[24px] leading-tight text-[#282824] focus:outline-none"
                >
                  Poročila so zaklenjena
                </h1>
                <p className="text-[13px] text-[#63635D] max-w-md">
                  Operater {activeOperator.name} nima pravice za ogled poročil. Dostop lahko
                  odobri vodja s svojo PIN kodo.
                </p>
                <button
                  type="button"
                  onClick={() => setReportsPinOpen(true)}
                  className="h-[42px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609]"
                >
                  Odobri dostop (PIN vodje)
                </button>
              </div>
            ))}

          {route.nav === 'shifts' && (
            <ShiftsView
              shifts={shifts}
              currentShift={currentShift}
              activeOperator={activeOperator}
              orders={orders}
              settings={settings}
              onOpenShift={(float, notes) => openShift(float, notes)}
              onCloseShift={(counted, notes) => closeShift(counted, notes)}
              onAddCashMovement={(type, amount, reason) =>
                addCashMovement(type, amount, reason)
              }
              onShowToast={showToast}
              attendance={attendance}
              operators={operators}
              onOpenAttendanceKiosk={() => setIsAttendanceModalOpen(true)}
              onUpdateAttendanceRecord={updateAttendanceRecord}
              onExportCSV={(type) => exportCSV(type)}
              workTimeEntries={workTimeEntries}
              onAddWorkTimeEntry={addWorkTimeEntry}
              onDeleteWorkTimeEntry={deleteWorkTimeEntry}
            />
          )}

          {route.nav === 'settings' && (
            <SettingsView
              settings={settings}
              operators={operators}
              orders={orders}
              authEmail={authUser?.email || null}
              authSigningIn={authSigningIn}
              onSignInCloud={handleSignInCloud}
              storageBytesUsed={storageBytesUsed}
              onSaveSettings={(s) => saveSettings(s)}
              onSaveOperators={(ops) => saveOperators(ops)}
              onSyncFiscalQueue={(ids) => syncFiscalQueue(ids)}
              onExportCSV={(type) => exportCSV(type)}
              onResetDemoData={() => {
                const seed = resetAllData();
                const l6 = seed.orders.find((o) => o.id === seed.currentRegisterOrderId);
                if (l6) setCurrentOrder(l6);
                showToast('Demo podatki so obnovljeni na začetno stanje', 'success');
              }}
              onShowToast={showToast}
            />
          )}
        </div>
      </Navigation>

      <ReceiptModal
        isOpen={receiptOrder !== null}
        order={receiptOrder}
        menuItems={menuItems}
        settings={settings}
        onClose={() => setReceiptOrder(null)}
        onShowToast={showToast}
      />

      <AttendanceModal
        isOpen={isAttendanceModalOpen}
        onClose={() => setIsAttendanceModalOpen(false)}
        operators={operators}
        activeOperator={activeOperator}
        attendance={attendance}
        orders={orders}
        settings={settings}
        workTimeEntries={workTimeEntries}
        onClockIn={clockIn}
        onStartBreak={startBreak}
        onEndBreak={endBreak}
        onStartBusinessTrip={startBusinessTrip}
        onEndBusinessTrip={endBusinessTrip}
        onClockOut={clockOut}
        onAddWorkTimeEntry={addWorkTimeEntry}
        onDeleteWorkTimeEntry={deleteWorkTimeEntry}
        onShowToast={showToast}
      />

      <OperatorAccessModal
              open={isOperatorAccessOpen}
              mode={operatorAccessMode}
              operators={operators}
              activeOperatorId={activeOperator?.id ?? ''}
              activeOperatorIds={clockedInOperatorIds}
              onApprove={(op) => {
                setActiveOperatorId(op.id);
                setIsOperatorAccessOpen(false);
              }}
              onCancel={() => setIsOperatorAccessOpen(false)}
            />

            <ManagerPinDialog
              open={reportsPinOpen}
        actionSummary={`Dostop do poročil (${activeOperator.name})`}
        operators={operators}
        onApprove={(mgr) => {
          setReportsPinOpen(false);
          setReportsUnlocked(true);
          showToast(`Dostop do poročil je odobril/a ${mgr}.`, 'success');
        }}
        onCancel={() => setReportsPinOpen(false)}
      />

      <OfflineBanner />
      <Toast toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}

export default App;
