import { useEffect, useState, useMemo } from 'react';
import { 
  Order, 
  Operator, 
  RestaurantSettings, 
  RestaurantTable,
  MenuItem,
  ServiceStatus, 
  PaymentStatus, 
  Shift,
  RefundRecord
} from '../types';
import { formatCents, formatDateTime, formatTime } from '../storage';
import { orderMatchesSearch } from '../lib/search';
import { matchesOperatorScope } from '../lib/operatorScope';
import { parseEurToCents } from '../lib/totals';
import { pluralGuests, pluralInvoices, pluralPeople } from '../lib/plural';
import { OrderTotals } from './OrderTotals';
import { 
  Search, 
  ExternalLink, 
  Printer, 
  RotateCcw, 
  XCircle, 
  ChefHat, 
  ChevronLeft, 
  ChevronRight,
  AlertTriangle,
  CheckCircle,
  Clock,
  Lock,
  CloudOff,
  FileMinus2,
  Send,
  FileCode2,
  FileSpreadsheet,
  Utensils,
  Wallet,
  PencilLine,
  ArrowRightLeft,
  GitMerge,
  UserCheck
} from 'lucide-react';
import {
  FISCAL_COUNTRY_PRESETS,
  getFiscalCountry,
  isOrderFiscalLocked,
  resolveOrderPaymentCode,
} from '../lib/fiscal';
import { requestFiscalXmlPreview } from '../lib/fiscalClient';
import { buildUbl21InvoiceXml } from '../lib/ublInvoice';
import { FiscalXmlModal } from './FiscalXmlModal';
import { StationTicketModal } from './StationTicketModal';
import { ManagerPinDialog } from './ManagerPinDialog';
import { getOperatorPermissions, type PermissionKey } from '../lib/permissions';
import { getCustomerEInvoiceMeta } from '../lib/eInvoiceStore';
import {
  PendingOrderTransfer,
  clearOrderTransfer,
  loadOrderTransfers,
  requestOrderTransfer,
} from '../lib/waiterToolsStore';
import { EInvoicePackageModal } from './office/EInvoicePackageModal';
import {
  ConsolidatedBillingTab,
  QuotesTab,
  ReceivablesTab,
} from './office/DocumentsSection';

interface OrdersViewProps {
  orders: Order[];
  orderHistory?: Order[];
  tables?: RestaurantTable[];
  menuItems?: MenuItem[];
  operators: Operator[];
  settings: RestaurantSettings;
  activeOperator: Operator;
  currentShift: Shift | undefined;
  onSelectOrderForRegister: (order: Order) => void;
  onUpdateOrder: (updated: Order) => void;
  onUpdateTable?: (table: RestaurantTable) => void;
  onCloseOrder: (order: Order) => void;
  onIssueStorno: (order: Order, reason: string, approvedBy?: string | null) => Order;
  onReopenInvoice: (
    order: Order,
    reason: string,
    approvedBy?: string | null
  ) => { creditNote: Order; draft: Order };
  onSyncFiscalQueue: (orderIds?: string[]) => Promise<{ synced: number; failed: number }>;
  onOpenReceipt: (order: Order) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

type OrderTab = 'open' | 'held' | 'closed' | 'receivables' | 'consolidated' | 'quotes';

export function OrdersView({
  orders,
  orderHistory = [],
  tables = [],
  menuItems = [],
  operators,
  settings,
  activeOperator,
  currentShift,
  onSelectOrderForRegister,
  onUpdateOrder,
  onUpdateTable,
  onCloseOrder,
  onIssueStorno,
  onReopenInvoice,
  onSyncFiscalQueue,
  onOpenReceipt,
  onShowToast,
}: OrdersViewProps) {
  const operatorPerms = getOperatorPermissions(activeOperator);
  const authorize = (
    perm: PermissionKey,
    summary: string,
    onAllow: (managerName: string | null) => void
  ) => {
    if (operatorPerms[perm]) {
      onAllow(null);
      return;
    }
    setPinRequest({
      summary,
      onApprove: (mgr) => {
        setPinRequest(null);
        onAllow(mgr);
      },
    });
  };
    const can = (permission: PermissionKey) => Boolean(operatorPerms[permission]);
    const withPermission = (
      permission: PermissionKey,
      summary: string,
      action: (managerName: string | null) => void
    ) => authorize(permission, summary, action);
    // Main view tabs: Open, Held, Closed
  const [activeTab, setActiveTab] = useState<OrderTab>('open');

  // Compact Preparation List toggle for open orders
  const [showPrepList, setShowPrepList] = useState(false);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'dine_in' | 'takeaway'>('all');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [operatorFilter, setOperatorFilter] = useState<string>('all');

  // Pagination (25 rows per page)
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 25;

  // Selected order for Detail Drawer
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Refund Modal State
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundMethod, setRefundMethod] = useState<'cash' | 'card_demo'>('card_demo');
  const [refundReason, setRefundReason] = useState('');

  // Cancel Confirmation Modal State
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  // Storno / Credit Note Modal State
  const [isStornoModalOpen, setIsStornoModalOpen] = useState(false);
  const [stornoReason, setStornoReason] = useState('');
  const [isSyncingFiscal, setIsSyncingFiscal] = useState(false);

  // Correct (storno + reopen as draft) modal
  const [isCorrectModalOpen, setIsCorrectModalOpen] = useState(false);
  const [correctReason, setCorrectReason] = useState('');

  // Change payment method on issued receipt
  const [isChangePaymentOpen, setIsChangePaymentOpen] = useState(false);
  const [changePaymentMethod, setChangePaymentMethod] = useState<'cash' | 'card_demo'>('cash');

  // Settle purchase-order invoice later
  const [isSettlePoOpen, setIsSettlePoOpen] = useState(false);
  const [settlePoMethod, setSettlePoMethod] = useState<'cash' | 'card_demo'>('card_demo');

  // Manager PIN authorization (one-time access to a locked action)
  const [pinRequest, setPinRequest] = useState<{
    summary: string;
    onApprove: (managerName: string) => void;
  } | null>(null);

  // SOAP / UBL XML Preview Modal State
  const [xmlModalOpen, setXmlModalOpen] = useState(false);
  const [xmlLoading, setXmlLoading] = useState(false);
  const [xmlError, setXmlError] = useState<string | null>(null);
  const [xmlContent, setXmlContent] = useState('');
  const [xmlSchema, setXmlSchema] = useState('');
  const [xmlOrderNumber, setXmlOrderNumber] = useState('');
  const [xmlTitlePrefix, setXmlTitlePrefix] = useState('SOAP XML');
  const [xmlFileSuffix, setXmlFileSuffix] = useState('.xml');
  const [stationTicketOrder, setStationTicketOrder] = useState<Order | null>(null);

  // eRačun package modal
  const [eInvoiceOrder, setEInvoiceOrder] = useState<Order | null>(null);

  // Orderman waiter tools state
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');
  const [transfers, setTransfers] = useState<Record<string, PendingOrderTransfer>>(() =>
    loadOrderTransfers()
  );
  const [moveTableOpen, setMoveTableOpen] = useState(false);
  const [targetTableNumber, setTargetTableNumber] = useState<number | ''>('');
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [mergeSourceOrderId, setMergeSourceOrderId] = useState('');
  const [handoffModalOpen, setHandoffModalOpen] = useState(false);
  const [handoffTargetOpId, setHandoffTargetOpId] = useState('');

  useEffect(() => {
    const anyModalOpen =
      Boolean(selectedOrder) ||
      isRefundModalOpen ||
      isCancelConfirmOpen ||
      isStornoModalOpen ||
      isCorrectModalOpen ||
      isChangePaymentOpen ||
      isSettlePoOpen ||
      moveTableOpen ||
      mergeModalOpen ||
      handoffModalOpen;
    if (!anyModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pinRequest || xmlModalOpen || stationTicketOrder || eInvoiceOrder) return;
      e.stopPropagation();
      if (handoffModalOpen) setHandoffModalOpen(false);
      else if (mergeModalOpen) setMergeModalOpen(false);
      else if (moveTableOpen) setMoveTableOpen(false);
      else if (isSettlePoOpen) setIsSettlePoOpen(false);
      else if (isChangePaymentOpen) setIsChangePaymentOpen(false);
      else if (isCorrectModalOpen) setIsCorrectModalOpen(false);
      else if (isStornoModalOpen) setIsStornoModalOpen(false);
      else if (isCancelConfirmOpen) setIsCancelConfirmOpen(false);
      else if (isRefundModalOpen) setIsRefundModalOpen(false);
      else if (selectedOrder) setSelectedOrder(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedOrder,
    isRefundModalOpen,
    isCancelConfirmOpen,
    isStornoModalOpen,
    isCorrectModalOpen,
    isChangePaymentOpen,
    isSettlePoOpen,
    moveTableOpen,
    mergeModalOpen,
    handoffModalOpen,
    pinRequest,
    xmlModalOpen,
    stationTicketOrder,
    eInvoiceOrder,
  ]);

  // Combine active orders and orderHistory (deduplicating by order.id)
  const allOrdersList = useMemo(() => {
    if (!orderHistory || orderHistory.length === 0) return orders;
    const existingIds = new Set(orders.map((o) => o.id));
    const extra = orderHistory.filter((o) => !existingIds.has(o.id));
    return [...orders, ...extra];
  }, [orders, orderHistory]);

  // Filter orders by tab
  const tabFilteredOrders = useMemo(() => {
    return allOrdersList.filter((order) => {
      if (activeTab === 'open') {
        return (
          order.serviceStatus !== 'closed' &&
          order.serviceStatus !== 'canceled' &&
          order.serviceStatus !== 'draft'
        );
      }
      if (activeTab === 'held') {
        return order.serviceStatus === 'draft';
      }
      if (activeTab === 'closed') {
        return (
          order.serviceStatus === 'closed' ||
          order.serviceStatus === 'canceled'
        );
      }
      return true;
    });
  }, [allOrdersList, activeTab]);

  // Apply search & advanced filters
    const filteredOrders = useMemo(() => {
        return tabFilteredOrders.filter((order) => {
        // Search: match query words across order number, table, customer, and all dish/item names
        if (!orderMatchesSearch(order, searchQuery)) return false;

        // Type
      if (typeFilter !== 'all' && order.type !== typeFilter) return false;

      // Service status
      if (serviceStatusFilter !== 'all' && order.serviceStatus !== serviceStatusFilter) return false;

      // Payment status
      if (paymentStatusFilter !== 'all' && order.paymentStatus !== paymentStatusFilter) return false;

      // Operator scope ('mine' = Orderman Moja naročila)
      if (!matchesOperatorScope(order, activeOperator.id, scopeFilter)) return false;

      // Operator dropdown filter
      if (operatorFilter !== 'all' && order.operatorId !== operatorFilter) return false;

      return true;
    }).sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime());
  }, [
    tabFilteredOrders,
    searchQuery,
    typeFilter,
    serviceStatusFilter,
    paymentStatusFilter,
    scopeFilter,
    activeOperator.id,
    operatorFilter,
  ]);

  const incomingTransfers = useMemo(() => {
    const list: PendingOrderTransfer[] = Object.values(transfers);
    return list.filter(
      (t) =>
        t.toOperatorId === activeOperator.id &&
        orders.some(
          (o) =>
            o.id === t.orderId &&
            o.serviceStatus !== 'closed' &&
            o.serviceStatus !== 'canceled'
        )
    );
  }, [transfers, activeOperator.id, orders]);

  const handleAcceptTransfer = (tr: PendingOrderTransfer) => {
    const target = orders.find((o) => o.id === tr.orderId);
    if (!target) {
      setTransfers(clearOrderTransfer(tr.orderId));
      return;
    }
    const nowIso = new Date().toISOString();
    const updated: Order = {
      ...target,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
      timeline: [
        ...target.timeline,
        {
          timestamp: nowIso,
          description: `Prevzel/a naročilo od ${tr.fromOperatorName}`,
          operatorName: activeOperator.name,
        },
      ],
    };
    onUpdateOrder(updated);
    setTransfers(clearOrderTransfer(tr.orderId));
    if (selectedOrder?.id === updated.id) setSelectedOrder(updated);
    onShowToast(`Prevzeli ste naročilo ${target.orderNumber}.`, 'success');
  };

  const handleDeclineTransfer = (tr: PendingOrderTransfer) => {
    setTransfers(clearOrderTransfer(tr.orderId));
    onShowToast(`Predaja naročila preklicana.`, 'info');
  };

  const handleConfirmMoveTable = () => {
    if (!selectedOrder || targetTableNumber === '') return;
    const nextTableNum = Number(targetTableNumber);
    if (!Number.isFinite(nextTableNum) || nextTableNum === selectedOrder.tableNumber) return;
    const nextTable = tables.find((t) => t.number === nextTableNum);
    if (!nextTable || nextTable.status !== 'available' || nextTable.capacity < selectedOrder.guestCount) {
      onShowToast(
        `Miza ${nextTableNum} ni prosta ali ima premajhno kapaciteto. Najprej sprosti mizo.`,
        'error'
      );
      return;
    }

    const oldTableNum = selectedOrder.tableNumber;
    const nowIso = new Date().toISOString();
    const updatedOrder: Order = {
      ...selectedOrder,
      type: 'dine_in',
      tableNumber: nextTableNum,
      timeline: [
        ...selectedOrder.timeline,
        {
          timestamp: nowIso,
          description: `Zamenjava mize: ${oldTableNum ? `Miza ${oldTableNum}` : 'brez mize'} → Miza ${nextTableNum}`,
          operatorName: activeOperator.name,
        },
      ],
    };
    onUpdateOrder(updatedOrder);

    if (onUpdateTable) {
      if (oldTableNum !== null) {
        const oldTable = tables.find((t) => t.number === oldTableNum);
        const otherOnOld = orders.find(
          (o) =>
            o.id !== selectedOrder.id &&
            o.type === 'dine_in' &&
            o.tableNumber === oldTableNum &&
            o.serviceStatus !== 'closed' &&
            o.serviceStatus !== 'canceled'
        );
        if (oldTable) {
          onUpdateTable(
            otherOnOld
              ? { ...oldTable, currentOrderId: otherOnOld.id }
              : {
                  ...oldTable,
                  status: 'available',
                  currentOrderId: null,
                  currentGuestCount: null,
                  seatedAt: null,
                }
          );
        }
      }
      const nextTable = tables.find((t) => t.number === nextTableNum);
      if (nextTable) {
        onUpdateTable({
          ...nextTable,
          status: 'seated',
          currentOrderId: updatedOrder.id,
          currentGuestCount: updatedOrder.guestCount,
          seatedAt: nextTable.seatedAt || nowIso,
        });
      }
    }

    setSelectedOrder(updatedOrder);
    setMoveTableOpen(false);
    setTargetTableNumber('');
    onShowToast(`Naročilo ${updatedOrder.orderNumber} prestavljeno na Mizo ${nextTableNum}.`, 'success');
  };

  const handleConfirmMergeOrder = () => {
    if (!selectedOrder || !mergeSourceOrderId) return;
    const source = orders.find((o) => o.id === mergeSourceOrderId);
    if (!source || source.id === selectedOrder.id) return;

    const nowIso = new Date().toISOString();
    const movingLines = source.lines
      .filter((l) => !l.voided)
      .map((l) => ({
        ...l,
        id: `line-merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      }));

    const mergedTarget: Order = {
      ...selectedOrder,
      guestCount: selectedOrder.guestCount + (source.guestCount || 0),
      lines: [...selectedOrder.lines, ...movingLines],
      timeline: [
        ...selectedOrder.timeline,
        {
          timestamp: nowIso,
          description: `Združeno z naročilom ${source.orderNumber}${source.tableNumber ? ` (M${source.tableNumber})` : ''}`,
          operatorName: activeOperator.name,
        },
      ],
    };

    const closedSource: Order = {
      ...source,
      serviceStatus: 'canceled',
      closedAt: nowIso,
      lines: source.lines.map((l) =>
        l.voided ? l : { ...l, voided: true, voidReason: `Združeno v ${selectedOrder.orderNumber}` }
      ),
      timeline: [
        ...source.timeline,
        {
          timestamp: nowIso,
          description: `Postavke združene v naročilo ${selectedOrder.orderNumber}`,
          operatorName: activeOperator.name,
        },
      ],
    };

    onUpdateOrder(mergedTarget);
    onUpdateOrder(closedSource);

    if (onUpdateTable && source.type === 'dine_in' && source.tableNumber !== null) {
      const srcTable = tables.find((t) => t.number === source.tableNumber);
      if (srcTable && srcTable.currentOrderId === source.id) {
        onUpdateTable({
          ...srcTable,
          status: 'available',
          currentOrderId: null,
          currentGuestCount: null,
          seatedAt: null,
        });
      }
    }

    setSelectedOrder(mergedTarget);
    setMergeModalOpen(false);
    setMergeSourceOrderId('');
    onShowToast(
      `Naročilo ${source.orderNumber} združeno v ${mergedTarget.orderNumber}.`,
      'success'
    );
  };

  const handleConfirmHandoff = () => {
    if (!selectedOrder || !handoffTargetOpId) return;
    const toOp = operators.find((o) => o.id === handoffTargetOpId);
    if (!toOp || toOp.id === activeOperator.id) return;

    const next = requestOrderTransfer({
      orderId: selectedOrder.id,
      fromOperatorId: activeOperator.id,
      fromOperatorName: activeOperator.name,
      toOperatorId: toOp.id,
      toOperatorName: toOp.name,
    });
    setTransfers(next);
    setHandoffModalOpen(false);
    setHandoffTargetOpId('');
    onShowToast(
      `Zahteva za predajo naročila ${selectedOrder.orderNumber} poslana osebi ${toOp.name}.`,
      'success'
    );
  };

  const handleSettleReceivable = (order: Order, method: 'cash' | 'card_demo') => {
    const remaining = Math.max(0, order.totalDueCents - order.amountPaidCents);
    if (remaining <= 0) return;
    if (method === 'cash' && (!currentShift || currentShift.status !== 'open')) {
      onShowToast('Plačilo z gotovino ni mogoče: nobena izmena ni odprta.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const methodLabel = method === 'cash' ? 'Gotovina' : 'Kartica (demo)';
    const updated: Order = {
      ...order,
      payments: [
        ...order.payments,
        {
          id: `pay-${Date.now()}`,
          timestamp: nowIso,
          shiftId: currentShift?.id || order.shiftId || null,
          method,
          amountCents: remaining,
          operatorId: activeOperator.id,
          operatorName: activeOperator.name,
        },
      ],
      timeline: [
        ...order.timeline,
        {
          timestamp: nowIso,
          description: `Poravnana terjatev: ${methodLabel} ${formatCents(remaining)}`,
          operatorName: activeOperator.name,
        },
      ],
    };
    onUpdateOrder(updated);
    onShowToast(`Terjatev ${order.orderNumber} poravnana (${methodLabel}).`, 'success');
  };

  // Paginated slice
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / rowsPerPage));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredOrders.slice(start, start + rowsPerPage);
  }, [filteredOrders, currentPage, rowsPerPage]);

  // Prep List Orders (active non-closed orders with sent items)
  const prepOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.serviceStatus === 'sent' ||
          o.serviceStatus === 'preparing' ||
          o.serviceStatus === 'ready'
      )
      .sort((a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime());
  }, [orders]);

  // Advance Service State handler (for prep list)
  const handleAdvanceServiceState = (order: Order, nextState: ServiceStatus) => {
    const now = new Date().toISOString();
    const statusLabelMap: Record<ServiceStatus, string> = {
      draft: 'Osnutek / Zadržano',
      sent: 'Poslano',
      preparing: 'V pripravi',
      ready: 'Pripravljeno',
      served: 'Postreženo',
      closed: 'Zaprto',
      canceled: 'Preklicano',
    };
    const actionDesc =
      nextState === 'preparing'
        ? 'Kuhinja je začela pripravo'
        : nextState === 'ready'
        ? 'Kuhinja je označila naročilo kot pripravljeno'
        : nextState === 'served'
        ? 'Naročilo je označeno kot postreženo'
        : `Status naročila nastavljen na ${statusLabelMap[nextState]}`;

    const updated: Order = {
      ...order,
      serviceStatus: nextState,
      timeline: [
        ...order.timeline,
        {
          timestamp: now,
          description: actionDesc,
          operatorName: activeOperator.name,
        },
      ],
    };

    onUpdateOrder(updated);
    if (selectedOrder && selectedOrder.id === order.id) {
      setSelectedOrder(updated);
    }
    onShowToast(`Naročilo ${order.orderNumber}: ${statusLabelMap[nextState]}`, 'success');
  };

  // Record Refund
  const handleOpenRefundModal = (order: Order) => {
    const remainingRefundableCents = order.amountPaidCents - order.refundedAmountCents;
    setRefundAmountInput((remainingRefundableCents / 100).toFixed(2).replace('.', ','));
    setRefundReason('');
    setRefundMethod('card_demo');
    setIsRefundModalOpen(true);
  };

  const handleConfirmRefund = () => {
    if (!selectedOrder) return;
    const remainingRefundableCents = selectedOrder.amountPaidCents - selectedOrder.refundedAmountCents;
    const parsedAmountCents = parseEurToCents(refundAmountInput);

    if (!Number.isFinite(parsedAmountCents) || parsedAmountCents <= 0) {
      onShowToast('Vnesite veljaven pozitiven znesek vračila', 'error');
      return;
    }

    if (refundMethod === 'cash' && (!currentShift || currentShift.status !== 'open')) {
      onShowToast('Gotovinsko vračilo ni mogoče brez odprte izmene.', 'error');
      return;
    }

    if (parsedAmountCents > remainingRefundableCents) {
      onShowToast(`Vračilo ne sme preseči plačanega zneska (${formatCents(remainingRefundableCents)})`, 'error');
      return;
    }

    if (!refundReason.trim()) {
      onShowToast('Razlog za vračilo je obvezen', 'error');
      return;
    }

    const now = new Date().toISOString();
    const refundRec: RefundRecord = {
      id: `ref-${Date.now()}`,
      timestamp: now,
      shiftId: currentShift?.id || null,
      amountCents: parsedAmountCents,
      method: refundMethod,
      reason: refundReason.trim(),
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    const newRefundedTotal = selectedOrder.refundedAmountCents + parsedAmountCents;
    const nextPaymentStatus: PaymentStatus =
      newRefundedTotal >= selectedOrder.amountPaidCents
        ? 'refunded'
        : 'partially_refunded';

    const updated: Order = {
      ...selectedOrder,
      refundedAmountCents: newRefundedTotal,
      paymentStatus: nextPaymentStatus,
      refunds: [...selectedOrder.refunds, refundRec],
      timeline: [
        ...selectedOrder.timeline,
        {
          timestamp: now,
          description: `Zabeleženo vračilo (${refundMethod === 'cash' ? 'gotovina' : 'kartica demo'}) v znesku ${formatCents(parsedAmountCents)}: ${refundReason.trim()}`,
          operatorName: activeOperator.name,
        },
      ],
    };

    onUpdateOrder(updated);
    setSelectedOrder(updated);
    setIsRefundModalOpen(false);
    onShowToast(`Vračilo ${formatCents(parsedAmountCents)} je zabeleženo`, 'success');
  };

  // Cancel order (allowed only if unpaid and not closed)
  const handleCancelOrder = () => {
    if (!selectedOrder) return;
    if (selectedOrder.amountPaidCents > 0) {
      onShowToast('Plačanih naročil ni mogoče samo preklicati. Uporabite Zabeleži vračilo.', 'error');
      return;
    }

    const now = new Date().toISOString();
    const updated: Order = {
      ...selectedOrder,
      serviceStatus: 'canceled',
      closedAt: now,
      timeline: [
        ...selectedOrder.timeline,
        {
          timestamp: now,
          description: 'Operater je preklical naročilo',
          operatorName: activeOperator.name,
        },
      ],
    };

    onUpdateOrder(updated);
    setSelectedOrder(updated);
    setIsCancelConfirmOpen(false);
    onShowToast(`Naročilo ${selectedOrder.orderNumber} je preklicano`, 'warning');
  };

  const handleConfirmStorno = () => {
    if (!selectedOrder) return;
    if (!stornoReason.trim()) {
      onShowToast('Razlog za storno račun / dobropis je obvezen.', 'error');
      return;
    }
    const target = selectedOrder;
    const reason = stornoReason.trim();
    authorize('storno', `Storno računa ${target.orderNumber}`, (mgr) => {
      const creditNote = onIssueStorno(target, reason, mgr);
      setIsStornoModalOpen(false);
      setStornoReason('');
      setSelectedOrder(creditNote);
      onShowToast(
        `Izdan vezani storno račun ${creditNote.orderNumber}${
          mgr ? ` (odobril/a ${mgr})` : ''
        }`,
        'success'
      );
    });
  };

  const handleConfirmCorrect = () => {
    if (!selectedOrder) return;
    if (!correctReason.trim()) {
      onShowToast('Razlog za popravek računa je obvezen.', 'error');
      return;
    }
    const target = selectedOrder;
    const reason = correctReason.trim();
    authorize('storno', `Popravek računa ${target.orderNumber}`, (mgr) => {
      const res = onReopenInvoice(target, reason, mgr);
      setIsCorrectModalOpen(false);
      setCorrectReason('');
      setSelectedOrder(res.creditNote);
      onShowToast(
        `Račun ${target.orderNumber} storniran. Popravek je pripravljen kot osnutek ${res.draft.orderNumber} (Naročila → Zadržano).`,
        'success'
      );
    });
  };

  const handleConfirmChangePayment = () => {
    if (!selectedOrder) return;
    const target = selectedOrder;
    authorize('changePayment', `Sprememba načina plačila na računu ${target.orderNumber}`, (mgr) => {
      const methodLabel = changePaymentMethod === 'cash' ? 'Gotovina' : 'Kartica (demo)';
      const previousLabels = Array.from(
        new Set(target.payments.map((p) => (p.method === 'cash' ? 'Gotovina' : 'Kartica (demo)')))
      ).join(', ');
      const nowIso = new Date().toISOString();
      const nextPayments = target.payments.map((p) => ({
        ...p,
        method: changePaymentMethod,
        tenderedCents: changePaymentMethod === 'cash' ? p.tenderedCents : undefined,
        changeDueCents: changePaymentMethod === 'cash' ? p.changeDueCents : undefined,
        tipCents: changePaymentMethod === 'card_demo' ? p.tipCents : undefined,
      }));
      const updated: Order = {
        ...target,
        payments: nextPayments,
        timeline: [
          ...target.timeline,
          {
            timestamp: nowIso,
            description: `Sprememba načina plačila: ${previousLabels || '—'} → ${methodLabel}${
              mgr ? ` (odobril/a ${mgr})` : ''
            }`,
            operatorName: activeOperator.name,
          },
        ],
      };
      updated.paymentCode = resolveOrderPaymentCode(updated);
      onUpdateOrder(updated);
      setSelectedOrder(updated);
      setIsChangePaymentOpen(false);
      onShowToast(
        `Način plačila na računu ${target.orderNumber} spremenjen v ${methodLabel}.`,
        'success'
      );
    });
  };

  const handleConfirmSettlePurchaseOrder = () => {
    if (!selectedOrder) return;
    const target = selectedOrder;
    const remaining = Math.max(0, target.totalDueCents - target.amountPaidCents);
    if (remaining <= 0) {
      onShowToast('Ta račun je že plačan.', 'warning');
      setIsSettlePoOpen(false);
      return;
    }
    if (settlePoMethod === 'cash' && (!currentShift || currentShift.status !== 'open')) {
      onShowToast('Plačilo z gotovino ni mogoče: nobena izmena ni odprta.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const methodLabel = settlePoMethod === 'cash' ? 'Gotovina' : 'Kartica (demo)';
    const payment = {
      id: `pay-${Date.now()}`,
      timestamp: nowIso,
      shiftId: currentShift?.id || target.shiftId || null,
      method: settlePoMethod,
      amountCents: remaining,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };
    const updated: Order = {
      ...target,
      payments: [...target.payments, payment],
      timeline: [
        ...target.timeline,
        {
          timestamp: nowIso,
          description: `Plačilo naročilnice${
            target.purchaseOrderNumber ? ` ${target.purchaseOrderNumber}` : ''
          }: ${methodLabel} ${formatCents(remaining)}`,
          operatorName: activeOperator.name,
        },
      ],
    };
    onUpdateOrder(updated);
    setSelectedOrder(updated);
    setIsSettlePoOpen(false);
    onShowToast(
      `Plačilo naročilnice ${target.orderNumber} zabeleženo (${methodLabel} ${formatCents(remaining)}).`,
      'success'
    );
  };

  const handleOpenReceiptFromHistory = (order: Order) => {
    const isIssued = order.serviceStatus === 'closed' || order.documentType === 'credit_note';
    if (!isIssued) {
      onOpenReceipt(order);
      return;
    }
    authorize('reprint', `Ponovni izpis računa ${order.orderNumber}`, (mgr) => {
      const nowIso = new Date().toISOString();
      const withLog: Order = {
        ...order,
        timeline: [
          ...order.timeline,
          {
            timestamp: nowIso,
            description: `Ponovni izpis / kopija računa${mgr ? ` (odobril/a ${mgr})` : ''}`,
            operatorName: activeOperator.name,
          },
        ],
      };
      if (order.serviceStatus === 'closed') {
        onUpdateOrder(withLog);
        setSelectedOrder((prev) => (prev && prev.id === order.id ? withLog : prev));
      }
      onOpenReceipt(withLog);
    });
  };

  const handleSyncSingleOrder = async (order: Order) => {
    setIsSyncingFiscal(true);
    try {
      const res = await onSyncFiscalQueue([order.id]);
      if (res.synced > 0) {
        onShowToast(`Račun ${order.orderNumber} uspešno poslan v fiskalizacijo.`, 'success');
      } else {
        onShowToast(`Pošiljanje računa ${order.orderNumber} ni uspelo.`, 'error');
      }
    } finally {
      setIsSyncingFiscal(false);
    }
  };

  const handleSyncAllPending = async () => {
    setIsSyncingFiscal(true);
    try {
      const res = await onSyncFiscalQueue();
      if (res.synced > 0 && res.failed === 0) {
        onShowToast(`Uspešno sinhronizirano iz offline vrste (${res.synced} ${pluralInvoices(res.synced)}).`, 'success');
      } else if (res.synced > 0) {
        onShowToast(`Poslanih: ${res.synced}, neuspelih: ${res.failed}.`, 'warning');
      } else {
        onShowToast(`Sinhronizacija ni uspela (${res.failed} ${pluralInvoices(res.failed)} v vrsti).`, 'error');
      }
    } finally {
      setIsSyncingFiscal(false);
    }
  };

  const handleOpenXmlPreview = async (order: Order) => {
    setXmlTitlePrefix('SOAP XML');
    setXmlFileSuffix('.xml');
    setXmlOrderNumber(order.fiscalReceiptNumber || order.orderNumber);
    setXmlContent('');
    setXmlSchema('');
    setXmlError(null);
    setXmlLoading(true);
    setXmlModalOpen(true);
    try {
      const res = await requestFiscalXmlPreview(order, settings);
      if (res.ok) {
        setXmlContent(res.xml);
        setXmlSchema(res.schema);
      } else {
        setXmlError('Strežnik ni vrnil veljavnega XML predogleda.');
      }
    } catch (err) {
      setXmlError(
        err instanceof Error ? err.message : 'Napaka pri pripravi XML sporočila.'
      );
    } finally {
      setXmlLoading(false);
    }
  };

  const handleOpenUblExport = (order: Order) => {
    setXmlTitlePrefix('e-Račun (UBL 2.1)');
    setXmlFileSuffix('-eracun-ubl.xml');
    setXmlOrderNumber(order.fiscalReceiptNumber || order.orderNumber);
    setXmlLoading(false);
    setXmlError(null);
    setXmlSchema('OASIS UBL 2.1 / EN 16931 (SI e-SLOG / HR Fiskalizacija 2.0)');
    setXmlContent(buildUbl21InvoiceXml(order, settings));
    setXmlModalOpen(true);
  };

  const pendingFiscalOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.fiscalStatus === 'pending_sync' || o.fiscalStatus === 'failed'
      ),
    [orders]
  );
  const fiscalPreset = FISCAL_COUNTRY_PRESETS[getFiscalCountry(settings)];

  const alreadyStornoIds = useMemo(() => {
    return new Set(
      orders
        .filter((o) => o.documentType === 'credit_note' && o.originalOrderId)
        .map((o) => o.originalOrderId as string)
    );
  }, [orders]);

  const renderFiscalBadge = (order: Order) => {
    if (order.documentType === 'credit_note') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FDECEC] text-[#AD3030] border border-[#AD3030]/20 ml-1.5">
          Storno
        </span>
      );
    }
    if (order.fiscalStatus === 'pending_sync') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/20 ml-1.5">
          <CloudOff className="w-2.5 h-2.5" />
          Offline
        </span>
      );
    }
    if (order.fiscalStatus === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FDECEC] text-[#AD3030] border border-[#AD3030]/20 ml-1.5">
          Napaka sync
        </span>
      );
    }
    return null;
  };

  // Status Badge helper
  const renderStatusBadge = (status: ServiceStatus) => {
    switch (status) {
      case 'draft':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/20">
            Osnutek / Zadržano
          </span>
        );
      case 'sent':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#EDF3E4] text-[#3D580B] border border-[#3D580B]/20">
            Poslano
          </span>
        );
      case 'preparing':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/20">
            V pripravi
          </span>
        );
      case 'ready':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#EAF5EE] text-[#256044] border border-[#256044]/20">
            Pripravljeno
          </span>
        );
      case 'served':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#EAF5EE] text-[#256044] border border-[#256044]/20">
            Postreženo
          </span>
        );
      case 'closed':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#F7F6F3] text-[#63635D] border border-[#DEDFD8]">
            Zaprto
          </span>
        );
      case 'canceled':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FDECEC] text-[#AD3030] border border-[#AD3030]/20">
            Preklicano
          </span>
        );
    }
  };

  const renderPaymentBadge = (status: PaymentStatus) => {
    switch (status) {
      case 'unpaid':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FDECEC] text-[#AD3030] border border-[#AD3030]/20">
            Neplačano
          </span>
        );
      case 'partially_paid':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/20">
            Delno plačano
          </span>
        );
      case 'paid':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#EAF5EE] text-[#256044] border border-[#256044]/20">
            Plačano
          </span>
        );
      case 'partially_refunded':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/20">
            Delno povrnjeno
          </span>
        );
      case 'refunded':
        return (
          <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#FDECEC] text-[#AD3030] border border-[#AD3030]/20">
            Povrnjeno
          </span>
        );
    }
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Title & Primary Actions Row */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-[#DEDFD8]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#282824] leading-tight">
            Naročila
          </h1>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            Aktivna naročila izmene, naročila miz in zgodovina računov
          </p>
        </div>

        {/* View mode toggle: Moja naročila + Kitchen Preparation List */}
        <div className="flex flex-wrap items-center gap-2">
          {(activeTab === 'open' || activeTab === 'held') && (
            <div className="inline-flex rounded-md border border-[#DEDFD8] bg-white p-0.5">
              <button
                type="button"
                onClick={() => {
                  setScopeFilter('all');
                  setCurrentPage(1);
                }}
                className={`h-[34px] px-3 rounded text-[12px] font-semibold transition-colors ${
                  scopeFilter === 'all' ? 'bg-[#282824] text-white' : 'text-[#63635D] hover:text-[#282824]'
                }`}
              >
                Vsa naročila
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeFilter('mine');
                  setCurrentPage(1);
                }}
                className={`h-[34px] px-3 rounded text-[12px] font-semibold transition-colors ${
                  scopeFilter === 'mine' ? 'bg-[#3D580B] text-white' : 'text-[#63635D] hover:text-[#282824]'
                }`}
              >
                Moja ({activeOperator.name})
              </button>
            </div>
          )}

          {activeTab === 'open' && (
            <button
              onClick={() => setShowPrepList(!showPrepList)}
              className={`h-[40px] px-3.5 rounded-md border text-[13px] font-semibold flex items-center gap-2 transition-colors ${
                showPrepList
                  ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                  : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
              }`}
            >
              <ChefHat className="w-4 h-4" />
              {showPrepList ? 'Skrij seznam priprave' : 'Seznam priprave'}
            </button>
          )}
        </div>
      </div>

      {/* Incoming Waiter Handoffs Banner (Orderman 4.16–4.18) */}
      {incomingTransfers.length > 0 && (
        <div className="mt-4 p-3.5 rounded-lg bg-[#EDF3E4] border border-[#3D580B]/30 flex flex-col gap-2.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#3D580B]">
            <UserCheck className="w-4 h-4" />
            <span>Čakajoča predaja naročil za {activeOperator.name}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {incomingTransfers.map((tr) => {
              const ord = orders.find((o) => o.id === tr.orderId);
              if (!ord) return null;
              return (
                <div
                  key={tr.orderId}
                  className="bg-white border border-[#DEDFD8] rounded-md px-3 py-2 flex items-center gap-3 text-[12px]"
                >
                  <div>
                    <span className="font-bold text-[#282824]">{ord.orderNumber}</span>{' '}
                    <span className="text-[#63635D]">
                      ({ord.type === 'dine_in' ? `Miza ${ord.tableNumber}` : 'Za s seboj'}) · od{' '}
                      {tr.fromOperatorName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAcceptTransfer(tr)}
                      className="h-[30px] px-2.5 rounded bg-[#3D580B] text-white font-semibold hover:bg-[#314609]"
                    >
                      Prevzemi
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeclineTransfer(tr)}
                      className="h-[30px] px-2 rounded border border-[#DEDFD8] text-[#63635D] hover:bg-[#F7F6F3]"
                    >
                      Zavrni
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Offline Fiscalization Queue Banner */}
      {pendingFiscalOrders.length > 0 && (
        <div className="mt-4 p-3.5 rounded-lg bg-[#FFF2D1] border border-[#825400]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-[#825400]">
            <CloudOff className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-[13px] leading-snug">
              <strong className="font-semibold">
                {pendingFiscalOrders.length}{' '}
                {pendingFiscalOrders.length === 1
                  ? 'račun čaka na naknadno davčno potrditev'
                  : 'računov čaka na naknadno davčno potrditev'}
              </strong>
              <p className="text-[12px] opacity-90 mt-0.5">
                Zakonski rok za pošiljanje ({fiscalPreset.authority}): {fiscalPreset.offlineDeadlineLabel}.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSyncingFiscal}
            onClick={handleSyncAllPending}
            className="h-[38px] px-4 rounded-md bg-[#825400] text-white text-[13px] font-semibold hover:bg-[#6d4600] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shrink-0"
          >
            <Send className="w-4 h-4" />
            {isSyncingFiscal ? 'Pošiljam…' : 'Pošlji vse zdaj'}
          </button>
        </div>
      )}

      {/* Preparation List Panel (Optional toggle on Open orders) */}
      {showPrepList && activeTab === 'open' && (
        <div className="my-4 p-4 rounded-lg bg-[#FFFFFF] border border-[#DEDFD8] flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[#DEDFD8] pb-3">
            <div className="flex items-center gap-2">
              <ChefHat className="w-5 h-5 text-[#3D580B]" />
              <h2 className="font-semibold text-[17px] text-[#282824]">
                Aktivni listki za pripravo ({prepOrders.length})
              </h2>
            </div>
            <span className="text-[12px] text-[#63635D]">
              Razvrščeno od najstarejšega
            </span>
          </div>

          {prepOrders.length === 0 ? (
            <p className="text-[14px] text-[#63635D] py-4 text-center">
              Trenutno ni naročil v kuhinjski čakalni vrsti.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {prepOrders.map((order) => {
                const unvoidedLines = order.lines.filter((l) => !l.voided);
                return (
                  <div
                    key={order.id}
                    className="p-3.5 rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] flex flex-col justify-between gap-3 text-[13px]"
                  >
                    <div>
                      {/* Ticket header */}
                      <div className="flex items-center justify-between pb-2 border-b border-[#DEDFD8]">
                        <span className="font-bold text-[15px] text-[#282824]">
                          {order.orderNumber}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#63635D]">
                            {order.type === 'dine_in' ? `M${order.tableNumber}` : 'Za s seboj'}
                          </span>
                          {renderStatusBadge(order.serviceStatus)}
                        </div>
                      </div>

                      {/* Elapsed Age */}
                      <div className="text-[11px] text-[#63635D] flex items-center gap-1 mt-1 mb-2">
                        <Clock className="w-3 h-3" />
                        <span>Odprto: {formatTime(order.openedAt)}</span>
                      </div>

                      {/* Items & Modifiers (Never truncated) */}
                      <div className="flex flex-col gap-1.5 pt-1">
                        {unvoidedLines.map((line) => (
                          <div key={line.id} className="leading-tight">
                            <span className="font-bold text-[#282824]">
                              {line.quantity}× {line.nameSnapshot}
                            </span>
                            {line.selectedModifiers.map((m, idx) => (
                              <span key={idx} className="block text-[11px] text-[#63635D] pl-3">
                                • {m.optionName}
                              </span>
                            ))}
                            {line.lineNote && (
                              <span className="block text-[11px] text-[#3D580B] italic pl-3">
                                "{line.lineNote}"
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Kitchen Preparation Note */}
                      {order.prepNote && (
                        <div className="mt-2.5 p-2 rounded bg-[#FFF2D1] border border-[#825400]/20 text-[12px] text-[#825400] font-medium">
                          Opomba: {order.prepNote}
                        </div>
                      )}
                    </div>

                    {/* Quick State Transition Actions */}
                    <div className="pt-2 border-t border-[#DEDFD8] flex items-center justify-between gap-2">
                      <button
                        onClick={() => setSelectedOrder(order)}
                        className="text-[12px] font-semibold text-[#63635D] hover:underline"
                      >
                        Podrobnosti
                      </button>

                      {order.serviceStatus === 'sent' && (
                        <button
                          onClick={() => handleAdvanceServiceState(order, 'preparing')}
                          className="h-[34px] px-3 rounded bg-[#282824] text-white text-[12px] font-semibold hover:bg-black transition-colors"
                        >
                          Začni pripravo
                        </button>
                      )}

                      {order.serviceStatus === 'preparing' && (
                        <button
                          onClick={() => handleAdvanceServiceState(order, 'ready')}
                          className="h-[34px] px-3 rounded bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] transition-colors"
                        >
                          Označi pripravljeno
                        </button>
                      )}

                      {order.serviceStatus === 'ready' && (
                        <button
                          onClick={() => handleAdvanceServiceState(order, 'served')}
                          className="h-[34px] px-3 rounded bg-[#256044] text-white text-[12px] font-semibold hover:bg-[#1f5039] transition-colors"
                        >
                          Označi postreženo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tabs: Open / Held / Closed / Office Documents */}
      <div className="flex items-center gap-1.5 my-4 border-b border-[#DEDFD8] overflow-x-auto">
        <button
          onClick={() => {
            setActiveTab('open');
            setCurrentPage(1);
          }}
          className={`h-[40px] px-3.5 font-semibold text-[13px] border-b-2 transition-colors -mb-[1px] whitespace-nowrap shrink-0 ${
            activeTab === 'open'
              ? 'border-[#3D580B] text-[#3D580B]'
              : 'border-transparent text-[#63635D] hover:text-[#282824]'
          }`}
        >
          Odprta naročila (
          {allOrdersList.filter(
            (o) =>
              o.serviceStatus !== 'closed' &&
              o.serviceStatus !== 'canceled' &&
              o.serviceStatus !== 'draft'
          ).length}
          )
        </button>

        <button
          onClick={() => {
            setActiveTab('held');
            setCurrentPage(1);
          }}
          className={`h-[40px] px-3.5 font-semibold text-[13px] border-b-2 transition-colors -mb-[1px] whitespace-nowrap shrink-0 ${
            activeTab === 'held'
              ? 'border-[#3D580B] text-[#3D580B]'
              : 'border-transparent text-[#63635D] hover:text-[#282824]'
          }`}
        >
          Zadržani osnutki ({allOrdersList.filter((o) => o.serviceStatus === 'draft').length})
        </button>

        <button
          onClick={() => {
            setActiveTab('closed');
            setCurrentPage(1);
          }}
          className={`h-[40px] px-3.5 font-semibold text-[13px] border-b-2 transition-colors -mb-[1px] whitespace-nowrap shrink-0 ${
            activeTab === 'closed'
              ? 'border-[#3D580B] text-[#3D580B]'
              : 'border-transparent text-[#63635D] hover:text-[#282824]'
          }`}
        >
          Zaprta / Zgodovina (
          {allOrdersList.filter((o) => o.serviceStatus === 'closed' || o.serviceStatus === 'canceled').length}
          )
        </button>

        <button
          onClick={() => setActiveTab('receivables')}
          className={`h-[40px] px-3.5 font-semibold text-[13px] border-b-2 transition-colors -mb-[1px] whitespace-nowrap shrink-0 ${
            activeTab === 'receivables'
              ? 'border-[#3D580B] text-[#3D580B]'
              : 'border-transparent text-[#63635D] hover:text-[#282824]'
          }`}
        >
          Terjatve / Naročilnice (
          {allOrdersList.filter(
            (o) =>
              o.serviceStatus === 'closed' &&
              o.documentType !== 'credit_note' &&
              o.amountPaidCents < o.totalDueCents
          ).length}
          )
        </button>

        <button
          onClick={() => setActiveTab('consolidated')}
          className={`h-[40px] px-3.5 font-semibold text-[13px] border-b-2 transition-colors -mb-[1px] whitespace-nowrap shrink-0 ${
            activeTab === 'consolidated'
              ? 'border-[#3D580B] text-[#3D580B]'
              : 'border-transparent text-[#63635D] hover:text-[#282824]'
          }`}
        >
          Zbirni računi (
          {allOrdersList.filter(
            (o) =>
              o.settlementKind === 'delivery_note' &&
              o.serviceStatus !== 'canceled' &&
              o.documentType !== 'credit_note'
          ).length}
          )
        </button>

        <button
          onClick={() => setActiveTab('quotes')}
          className={`h-[40px] px-3.5 font-semibold text-[13px] border-b-2 transition-colors -mb-[1px] whitespace-nowrap shrink-0 ${
            activeTab === 'quotes'
              ? 'border-[#3D580B] text-[#3D580B]'
              : 'border-transparent text-[#63635D] hover:text-[#282824]'
          }`}
        >
          Ponudbe / Predračuni
        </button>
      </div>

      {activeTab === 'receivables' ? (
        <ReceivablesTab
          orders={allOrdersList}
          onSettleOrder={handleSettleReceivable}
          onOpenReceipt={handleOpenReceiptFromHistory}
        />
      ) : activeTab === 'consolidated' ? (
        <ConsolidatedBillingTab
          orders={allOrdersList}
          menuItems={menuItems}
          settings={settings}
          onShowToast={onShowToast}
        />
      ) : activeTab === 'quotes' ? (
        <QuotesTab settings={settings} onShowToast={onShowToast} />
      ) : (
        <>
      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 mb-4">
        {/* Search */}
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Išči št. naročila, mizo, stranko ali jed..."
            className="h-[44px] pl-9 pr-3 w-full rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
          />
        </div>

        {/* Type Filter */}
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as any);
            setCurrentPage(1);
          }}
          className="h-[44px] px-3 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[13px] text-[#282824]"
        >
          <option value="all">Vse vrste naročil</option>
          <option value="dine_in">Samo v lokalu</option>
          <option value="takeaway">Samo za s seboj</option>
        </select>

        {/* Service Status Filter */}
        <select
          value={serviceStatusFilter}
          onChange={(e) => {
            setServiceStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="h-[44px] px-3 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[13px] text-[#282824]"
        >
          <option value="all">Vsi statusi strežbe</option>
          <option value="draft">Osnutek / Zadržano</option>
          <option value="sent">Poslano</option>
          <option value="preparing">V pripravi</option>
          <option value="ready">Pripravljeno</option>
          <option value="served">Postreženo</option>
          <option value="closed">Zaprto</option>
          <option value="canceled">Preklicano</option>
        </select>

        {/* Payment Status Filter */}
        <select
          value={paymentStatusFilter}
          onChange={(e) => {
            setPaymentStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="h-[44px] px-3 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[13px] text-[#282824]"
        >
          <option value="all">Vsi statusi plačil</option>
          <option value="unpaid">Neplačano</option>
          <option value="partially_paid">Delno plačano</option>
          <option value="paid">Plačano</option>
          <option value="partially_refunded">Delno povrnjeno</option>
          <option value="refunded">Povrnjeno</option>
        </select>
      </div>

      {/* Orders Data Table */}
      <div className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[14px] border-collapse">
            <thead>
              <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[12px] font-semibold text-[#63635D] uppercase tracking-wider">
                <th className="p-3.5">Št. naročila</th>
                <th className="p-3.5">Odprto</th>
                <th className="p-3.5">Vrsta / Miza</th>
                <th className="p-3.5">Gost / Stranka</th>
                <th className="p-3.5 text-center">Postavke</th>
                <th className="p-3.5">Status strežbe</th>
                <th className="p-3.5">Status plačila</th>
                <th className="p-3.5 text-right">Za plačilo</th>
                <th className="p-3.5">Operater</th>
                <th className="p-3.5 text-right">Dejanja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-[#63635D]">
                    Ni naročil, ki bi ustrezala izbranim filtrom.
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order) => {
                  const itemCount = order.lines
                    .filter((l) => !l.voided)
                    .reduce((sum, l) => sum + l.quantity, 0);

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-[#F7F6F3]/80 transition-colors h-[56px]"
                    >
                      <td className="p-3.5 font-bold tabular-nums text-[#282824]">
                        {order.orderNumber}
                        {renderFiscalBadge(order)}
                      </td>
                      <td className="p-3.5 text-[13px] text-[#63635D] tabular-nums">
                        {formatDateTime(order.openedAt)}
                      </td>
                      <td className="p-3.5 font-medium text-[#282824]">
                        {order.type === 'dine_in'
                          ? `Miza ${order.tableNumber ?? '—'}`
                          : 'Za s seboj'}
                      </td>
                      <td className="p-3.5 text-[13px]">
                        {order.customerName ? (
                          <span className="font-medium text-[#282824]">
                            {order.customerName}
                          </span>
                        ) : (
                          <span className="text-[#63635D]">
                            {order.guestCount} {pluralGuests(order.guestCount)}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center tabular-nums font-semibold">
                        {itemCount}
                      </td>
                      <td className="p-3.5">{renderStatusBadge(order.serviceStatus)}</td>
                      <td className="p-3.5">{renderPaymentBadge(order.paymentStatus)}</td>
                      <td className="p-3.5 text-right font-bold tabular-nums text-[#282824]">
                        {formatCents(order.totalDueCents)}
                      </td>
                      <td className="p-3.5 text-[13px] text-[#63635D]">
                        {order.operatorName}
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Open in Register (for active orders) */}
                          {order.serviceStatus !== 'closed' &&
                            order.serviceStatus !== 'canceled' && (
                              <button
                                onClick={() => onSelectOrderForRegister(order)}
                                className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-[#FFFFFF] text-[12px] font-semibold text-[#3D580B] hover:bg-[#EDF3E4] transition-colors"
                                title="Odpri naročilo v blagajni"
                              >
                                Odpri naročilo
                              </button>
                            )}

                          {/* Detail View */}
                          <button
                            onClick={() => setSelectedOrder(order)}
                            className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-[#FFFFFF] text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3]"
                            title="Prikaži podrobnosti računa in zgodovino"
                          >
                            Podrobnosti
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="p-3 border-t border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between text-[13px] text-[#63635D]">
          <span>
            Prikazano {filteredOrders.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1}–
            {Math.min(currentPage * rowsPerPage, filteredOrders.length)} od{' '}
            {filteredOrders.length} {Math.abs(filteredOrders.length) % 100 === 1 ? 'naročila' : 'naročil'}
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded border border-[#DEDFD8] bg-white disabled:opacity-40 hover:bg-[#F7F6F3]"
              aria-label="Prejšnja stran"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold tabular-nums text-[#282824]">
              Stran {currentPage} od {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded border border-[#DEDFD8] bg-white disabled:opacity-40 hover:bg-[#F7F6F3]"
              aria-label="Naslednja stran"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Order Detail Modal / Side Panel */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pinRequest && !xmlModalOpen && !stationTicketOrder && !eInvoiceOrder) {
              setSelectedOrder(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3]">
              <div className="flex items-center gap-3">
                <span id="order-detail-title" className="text-[20px] font-bold text-[#282824] tabular-nums">
                  {selectedOrder.documentType === 'credit_note' ? 'Storno ' : 'Naročilo '}
                  {selectedOrder.orderNumber}
                </span>
                {renderStatusBadge(selectedOrder.serviceStatus)}
                {renderPaymentBadge(selectedOrder.paymentStatus)}
                {renderFiscalBadge(selectedOrder)}
              </div>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setSelectedOrder(null)}
                className="text-[#63635D] hover:text-[#282824] text-[18px] p-1"
              >
                ✕
              </button>
            </div>

            {/* Split Content: Receipt-Style Items Area (Left) + 320px Side Panel (Right) */}
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* Left: Wide receipt-style item area */}
              <div className="flex-1 p-6 overflow-y-auto flex flex-col gap-5 border-b md:border-b-0 md:border-r border-[#DEDFD8]">
                {/* Meta details */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] text-[13px]">
                  <div>
                    <span className="text-[11px] text-[#63635D] block uppercase">Vrsta</span>
                    <span className="font-semibold text-[#282824]">
                      {selectedOrder.type === 'dine_in'
                        ? `Miza ${selectedOrder.tableNumber ?? '—'}`
                        : 'Za s seboj'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#63635D] block uppercase">Gosti</span>
                    <span className="font-semibold text-[#282824]">
                      {selectedOrder.guestCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#63635D] block uppercase">Odprto</span>
                    <span className="font-semibold text-[#282824] tabular-nums">
                      {formatTime(selectedOrder.openedAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#63635D] block uppercase">Operater</span>
                    <span className="font-semibold text-[#282824]">
                      {selectedOrder.operatorName}
                    </span>
                  </div>
                </div>

                {selectedOrder.purchaseOrderNumber && (
                  <div className="p-3 rounded-lg bg-[#FFF2D1] border border-[#825400]/25 text-[13px] text-[#825400]">
                    Račun je izdan na naročilnico{' '}
                    <strong>{selectedOrder.purchaseOrderNumber}</strong> — kasnejše plačilo.
                    {selectedOrder.amountPaidCents < selectedOrder.totalDueCents && (
                      <span className="block text-[12px] mt-0.5">
                        Odprto za plačilo: {formatCents(selectedOrder.totalDueCents - selectedOrder.amountPaidCents)}
                      </span>
                    )}
                  </div>
                )}

                {/* Items list */}
                <div className="flex flex-col gap-2">
                  <h3 className="font-semibold text-[15px] text-[#282824]">Postavke naročila</h3>
                  <div className="border border-[#DEDFD8] rounded-lg divide-y divide-[#DEDFD8]">
                    {selectedOrder.lines.map((line) => (
                      <div
                        key={line.id}
                        className={`p-3 text-[13px] flex items-start justify-between gap-3 ${
                          line.voided ? 'bg-[#FDECEC]/30 opacity-60 line-through' : 'bg-white'
                        }`}
                      >
                        <div>
                          <span className="font-semibold text-[#282824]">
                            {line.quantity}× {line.nameSnapshot}
                          </span>
                          {line.selectedModifiers.map((mod, i) => (
                            <span key={i} className="block text-[12px] text-[#63635D] pl-3">
                              + {mod.optionName}{' '}
                              {mod.priceDeltaCents > 0 &&
                                `(${formatCents(mod.priceDeltaCents * line.quantity)})`}
                            </span>
                          ))}
                          {line.lineNote && (
                            <span className="block text-[11px] text-[#3D580B] italic pl-3">
                              "{line.lineNote}"
                            </span>
                          )}
                          {line.lineDiscountCents > 0 && (
                            <span className="block text-[11px] text-[#AD3030] font-medium pl-3">
                              {line.lineDiscountLabel || 'Popust'} (−{formatCents(line.lineDiscountCents)})
                            </span>
                          )}
                          {line.voided && (
                            <span className="block text-[11px] text-[#AD3030] font-bold pl-3">
                              Stornirano: {line.voidReason}
                            </span>
                          )}
                        </div>
                        <span className="font-bold tabular-nums text-[#282824]">
                          {formatCents(line.lineTotalCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preparation Note & Internal Note */}
                {(selectedOrder.prepNote || selectedOrder.internalNote) && (
                  <div className="flex flex-col gap-2">
                    {selectedOrder.prepNote && (
                      <div className="p-3 rounded-lg bg-[#FFF2D1] border border-[#825400]/20 text-[13px] text-[#825400]">
                        <span className="font-bold block">Opomba za pripravo:</span>
                        <span>{selectedOrder.prepNote}</span>
                      </div>
                    )}
                    {selectedOrder.internalNote && (
                      <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] text-[13px] text-[#63635D]">
                        <span className="font-bold block">Interna opomba:</span>
                        <span>{selectedOrder.internalNote}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Totals Breakdown */}
                <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex flex-col gap-1.5 text-[13px]">
                  <OrderTotals order={selectedOrder} settings={settings} showPaymentRows />

                  {selectedOrder.refundedAmountCents > 0 && (
                    <div className="flex justify-between text-[13px] text-[#AD3030] font-semibold">
                      <span>Skupaj povrnjeno:</span>
                      <span className="tabular-nums">
                        −{formatCents(selectedOrder.refundedAmountCents)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: 320px Side Panel (Audit Log, Payments & Actions) */}
              <div className="w-full md:w-[320px] p-5 overflow-y-auto bg-[#F7F6F3] flex flex-col justify-between gap-5 shrink-0">
                <div className="flex flex-col gap-4">
                  {/* Action Buttons */}
                  <div className="flex flex-col gap-2">
                    {/* Resume in Register */}
                    {selectedOrder.serviceStatus !== 'closed' &&
                      selectedOrder.serviceStatus !== 'canceled' && (
                        <button
                          onClick={() => {
                            onSelectOrderForRegister(selectedOrder);
                            setSelectedOrder(null);
                          }}
                          className="h-[44px] rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Nadaljuj v blagajni
                        </button>
                      )}

                    {/* Close Paid Order directly */}
                    {selectedOrder.paymentStatus === 'paid' &&
                      selectedOrder.serviceStatus !== 'closed' &&
                      selectedOrder.serviceStatus !== 'canceled' && (
                        <button
                          onClick={() => {
                            onCloseOrder(selectedOrder);
                            setSelectedOrder(null);
                          }}
                          className="h-[44px] rounded-md bg-[#256044] text-white text-[14px] font-semibold hover:bg-[#1f5039] transition-colors flex items-center justify-center gap-2"
                        >
                          <CheckCircle className="w-4 h-4" />
                          Zaključi naročilo
                        </button>
                      )}

                    {/* Fiscal lock banner */}
                    {isOrderFiscalLocked(selectedOrder) && (
                      <div className="p-2.5 rounded-md bg-[#FFFFFF] border border-[#DEDFD8] text-[11px] text-[#63635D] flex items-start gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#3D580B]" />
                        <span>
                          Potrjen račun je zaklenjen pred brisanjem in spreminjanjem. Popravek se izvede z vezanim storno računom.
                        </span>
                      </div>
                    )}

                    {/* Sync pending offline fiscalization */}
                    {(selectedOrder.fiscalStatus === 'pending_sync' ||
                      selectedOrder.fiscalStatus === 'failed') && (
                      <button
                        disabled={isSyncingFiscal}
                        onClick={() => handleSyncSingleOrder(selectedOrder)}
                        className="h-[40px] rounded-md bg-[#825400] text-white text-[13px] font-semibold hover:bg-[#6d4600] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                      >
                        <Send className="w-4 h-4" />
                        {isSyncingFiscal ? 'Pošiljam…' : 'Pošlji v fiskalizacijo'}
                      </button>
                    )}

                    {/* Issue Storno / Credit Note on locked paid invoices */}
                    {selectedOrder.documentType !== 'credit_note' &&
                      selectedOrder.serviceStatus === 'closed' &&
                      selectedOrder.amountPaidCents > 0 &&
                      !alreadyStornoIds.has(selectedOrder.id) && (
                        <button
                          onClick={() => {
                            setStornoReason('');
                            setIsStornoModalOpen(true);
                          }}
                          className="h-[40px] rounded-md border border-[#AD3030] text-[#AD3030] bg-[#FFFFFF] text-[13px] font-semibold hover:bg-[#FDECEC] transition-colors flex items-center justify-center gap-2"
                        >
                          <FileMinus2 className="w-4 h-4" />
                          Izdaj storno / dobropis
                        </button>
                      )}

                    {/* Correct invoice (storno + reopen draft) */}
                    {selectedOrder.documentType !== 'credit_note' &&
                      selectedOrder.serviceStatus === 'closed' &&
                      selectedOrder.amountPaidCents > 0 &&
                      !alreadyStornoIds.has(selectedOrder.id) && (
                        <button
                          onClick={() => {
                            setCorrectReason('');
                            setIsCorrectModalOpen(true);
                          }}
                          className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                        >
                          <PencilLine className="w-4 h-4 text-[#3D580B]" />
                          Popravi račun
                        </button>
                      )}

                    {/* Change payment method on issued receipt */}
                    {selectedOrder.documentType !== 'credit_note' &&
                      selectedOrder.serviceStatus === 'closed' &&
                      selectedOrder.amountPaidCents > 0 && (
                        <button
                          onClick={() => {
                            const first = selectedOrder.payments[0];
                            setChangePaymentMethod(first?.method || 'cash');
                            setIsChangePaymentOpen(true);
                          }}
                          className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                        >
                          <Wallet className="w-4 h-4 text-[#3D580B]" />
                          Spremeni način plačila
                        </button>
                      )}

                    {/* Settle purchase-order invoice later */}
                    {selectedOrder.documentType !== 'credit_note' &&
                      selectedOrder.serviceStatus === 'closed' &&
                      selectedOrder.purchaseOrderNumber &&
                      selectedOrder.amountPaidCents < selectedOrder.totalDueCents && (
                        <button
                          onClick={() => {
                            setSettlePoMethod('card_demo');
                            setIsSettlePoOpen(true);
                          }}
                          className="h-[40px] rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                        >
                          <Wallet className="w-4 h-4" />
                          Zabeleži plačilo naročilnice
                        </button>
                      )}

                    {/* Orderman Waiter Tools on Active Orders */}
                    {selectedOrder.serviceStatus !== 'closed' &&
                      selectedOrder.serviceStatus !== 'canceled' && (
                        <>
                          {tables.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setTargetTableNumber('');
                                setMoveTableOpen(true);
                              }}
                              className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                            >
                              <ArrowRightLeft className="w-4 h-4 text-[#3D580B]" />
                              Zamenjava mize
                            </button>
                          )}

                          {orders.some(
                            (o) =>
                              o.id !== selectedOrder.id &&
                              o.serviceStatus !== 'closed' &&
                              o.serviceStatus !== 'canceled'
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                                              withPermission(
                                                                'mergeOrders',
                                                                `Združevanje naročil (${selectedOrder.orderNumber})`,
                                                                () => {
                                                                  setMergeSourceOrderId('');
                                                                  setMergeModalOpen(true);
                                                                }
                                                              )
                                                            }
                              className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                            >
                              <GitMerge className="w-4 h-4 text-[#3D580B]" />
                              Združi naročili
                            </button>
                          )}

                          {operators.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                                              withPermission(
                                                                'transferOrders',
                                                                `Predaja naročila (${selectedOrder.orderNumber})`,
                                                                () => {
                                                                  setHandoffTargetOpId('');
                                                                  setHandoffModalOpen(true);
                                                                }
                                                              )
                                                            }
                              className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                            >
                              <UserCheck className="w-4 h-4 text-[#3D580B]" />
                              {transfers[selectedOrder.id]
                                ? `Predaja v teku → ${transfers[selectedOrder.id].toOperatorName}`
                                : 'Predaj naročilo natakarju'}
                            </button>
                          )}
                        </>
                      )}

                    {/* Print Receipt */}
                    <button
                      onClick={() => handleOpenReceiptFromHistory(selectedOrder)}
                      className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                    >
                      <Printer className="w-4 h-4" />
                      Natisni račun
                    </button>

                    {/* Station Chit (Šank / Kuhinja) */}
                    <button
                      onClick={() => setStationTicketOrder(selectedOrder)}
                      className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                    >
                      <Utensils className="w-4 h-4 text-[#3D580B]" />
                      Listek šank / kuhinja
                    </button>

                    {/* SOAP XML Preview */}
                    <button
                      onClick={() => handleOpenXmlPreview(selectedOrder)}
                      className="h-[40px] rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium text-[#282824] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                    >
                      <FileCode2 className="w-4 h-4 text-[#3D580B]" />
                      Predogled XML ({fiscalPreset.shortLabel})
                    </button>

                    {/* Pripravi eRačun paket (Advantik v3.1 + Proračunski uporabnik) */}
                    {(() => {
                      const cMeta = getCustomerEInvoiceMeta(selectedOrder.customerId);
                      const isBudget = Boolean(cMeta?.isBudgetUser);
                      const isEInvoicePreferred = Boolean(
                        isBudget || cMeta?.receivesEInvoice || selectedOrder.isB2bInvoice
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => setEInvoiceOrder(selectedOrder)}
                          className={`h-[40px] rounded-md text-[13px] font-semibold transition-colors flex items-center justify-center gap-2 ${
                            isEInvoicePreferred
                              ? 'bg-[#EDF3E4] border border-[#3D580B] text-[#3D580B] hover:bg-[#e1ecd1]'
                              : 'border border-[#DEDFD8] bg-white text-[#282824] hover:bg-[#ecebe6]'
                          }`}
                        >
                          <FileSpreadsheet className="w-4 h-4 text-[#3D580B]" />
                          {isBudget ? 'Pripravi eRačun (Proračunski)' : 'Pripravi eRačun'}
                        </button>
                      );
                    })()}

                    {/* Quick UBL 2.1 XML preview */}
                    <button
                      onClick={() => handleOpenUblExport(selectedOrder)}
                      className="h-[36px] rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#63635D] hover:bg-[#ecebe6] transition-colors flex items-center justify-center gap-2"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      Hitri predogled UBL 2.1 XML
                    </button>

                    {/* Record Refund */}
                    {selectedOrder.documentType !== 'credit_note' &&
                      selectedOrder.amountPaidCents > selectedOrder.refundedAmountCents && (
                        <button
                          onClick={() => handleOpenRefundModal(selectedOrder)}
                          className="h-[40px] rounded-md border border-[#AD3030]/30 text-[#AD3030] bg-[#FFFFFF] text-[13px] font-medium hover:bg-[#FDECEC] transition-colors flex items-center justify-center gap-2"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Zabeleži vračilo
                        </button>
                      )}

                    {/* Cancel Order (eligible only if unpaid & not closed) */}
                    {selectedOrder.amountPaidCents === 0 &&
                      selectedOrder.serviceStatus !== 'closed' &&
                      selectedOrder.serviceStatus !== 'canceled' && (
                        <button
                          onClick={() => setIsCancelConfirmOpen(true)}
                          className="h-[40px] rounded-md border border-[#AD3030] bg-[#FFFFFF] text-[#AD3030] text-[13px] font-medium hover:bg-[#FDECEC] transition-colors flex items-center justify-center gap-2"
                        >
                          <XCircle className="w-4 h-4" />
                          Prekliči naročilo
                        </button>
                      )}
                  </div>

                  {/* Payments Recorded */}
                  {selectedOrder.payments.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-bold text-[#63635D] uppercase tracking-wider">
                        Plačila
                      </span>
                      {selectedOrder.payments.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] flex flex-col gap-0.5"
                        >
                          <div className="flex justify-between font-semibold">
                            <span>{p.method === 'cash' ? 'Gotovina' : 'Kartica (demo)'}</span>
                            <span className="tabular-nums">{formatCents(p.amountCents)}</span>
                          </div>
                          <span className="text-[11px] text-[#63635D]">
                            {formatTime(p.timestamp)} • {p.operatorName}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Refunds Recorded */}
                  {selectedOrder.refunds.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-bold text-[#AD3030] uppercase tracking-wider">
                        Vračila
                      </span>
                      {selectedOrder.refunds.map((r) => (
                        <div
                          key={r.id}
                          className="p-2.5 rounded border border-[#AD3030]/20 bg-[#FDECEC] text-[12px] flex flex-col gap-0.5"
                        >
                          <div className="flex justify-between font-semibold text-[#AD3030]">
                            <span>{r.method === 'cash' ? 'Gotovina' : 'Kartica (demo)'}</span>
                            <span className="tabular-nums">−{formatCents(r.amountCents)}</span>
                          </div>
                          <p className="text-[11px] text-[#63635D] italic">"{r.reason}"</p>
                          <span className="text-[11px] text-[#63635D]">
                            {formatTime(r.timestamp)} • {r.operatorName}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Audit Event Timeline */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-bold text-[#63635D] uppercase tracking-wider">
                      Revizijska sled
                    </span>
                    <div className="flex flex-col gap-2 border-l-2 border-[#DEDFD8] pl-3">
                      {selectedOrder.timeline.map((event, idx) => (
                        <div key={idx} className="text-[12px] leading-tight">
                          <span className="text-[#63635D] text-[11px] block tabular-nums">
                            {formatTime(event.timestamp)} • {event.operatorName}
                          </span>
                          <span className="text-[#282824] font-medium">
                            {event.description}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Refund Modal */}
      {isRefundModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsRefundModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-refund-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-refund-title" className="font-semibold text-[17px] text-[#282824]">
                Vračilo za naročilo {selectedOrder.orderNumber}
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setIsRefundModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-md bg-[#F7F6F3] border border-[#DEDFD8] text-[13px] flex justify-between">
              <span className="text-[#63635D]">Največji znesek vračila:</span>
              <span className="font-bold tabular-nums text-[#282824]">
                {formatCents(selectedOrder.amountPaidCents - selectedOrder.refundedAmountCents)}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Znesek vračila (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={refundAmountInput}
                onChange={(e) => setRefundAmountInput(e.target.value)}
                placeholder="0,00"
                className="h-[44px] px-3 rounded-md border border-[#DEDFD8] text-[15px] font-bold tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Način vračila
              </label>
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as any)}
                className="h-[44px] px-3 rounded-md border border-[#DEDFD8] text-[13px]"
              >
                <option value="card_demo">Simulirano vračilo na kartico</option>
                <option value="cash">Gotovinsko vračilo</option>
              </select>
              <span className="text-[11px] text-[#63635D]">
                Vračila na kartico so simulirana lokalno brez povezave s POS terminalom.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Obvezen razlog za vračilo
              </label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="npr. reklamacija gosta, vrnjena jed, popravek računa"
                className="h-[44px] px-3 rounded-md border border-[#DEDFD8] text-[13px]"
              />
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsRefundModalOpen(false)}
                className="h-[40px] px-4 rounded-md border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmRefund}
                className="h-[40px] px-5 rounded-md bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Potrdi vračilo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Confirmation Modal */}
      {isCancelConfirmOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCancelConfirmOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-cancel-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center gap-2 text-[#AD3030]">
              <AlertTriangle className="w-5 h-5" />
              <h3 id="order-cancel-title" className="font-semibold text-[17px] text-[#282824]">
                Prekliči naročilo {selectedOrder.orderNumber}?
              </h3>
            </div>
            <p className="text-[14px] text-[#63635D]">
              Ali ste prepričani, da želite preklicati to neplačano naročilo? Naročilo bo označeno kot preklicano v revizijski sledi.
            </p>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsCancelConfirmOpen(false)}
                className="h-[40px] px-4 rounded-md border border-[#DEDFD8] text-[14px]"
              >
                Nazaj
              </button>
              <button
                onClick={handleCancelOrder}
                className="h-[40px] px-5 rounded-md bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Prekliči naročilo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Storno / Credit Note Modal */}
      {isStornoModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsStornoModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-storno-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-storno-title" className="font-semibold text-[17px] text-[#282824]">
                Izdaj storno / dobropis
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setIsStornoModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Izvorni račun <strong className="text-[#282824]">{selectedOrder.orderNumber}</strong> ostane trajno shranjen in nespremenjen. Ustvarjen bo nov vezani storno račun z negativnim zneskom{' '}
              <strong className="text-[#AD3030]">−{formatCents(selectedOrder.totalDueCents)}</strong>.
            </p>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Obvezen razlog za storno *
              </label>
              <input
                type="text"
                value={stornoReason}
                onChange={(e) => setStornoReason(e.target.value)}
                placeholder="npr. napačen način plačila, reklamacija, napačna postavka"
                className="h-[44px] px-3 rounded-md border border-[#DEDFD8] text-[13px]"
              />
            </div>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsStornoModalOpen(false)}
                className="h-[40px] px-4 rounded-md border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmStorno}
                className="h-[40px] px-5 rounded-md bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Potrdi storno račun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Correct Invoice Modal */}
      {isCorrectModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCorrectModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-correct-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-correct-title" className="font-semibold text-[17px] text-[#282824]">Popravi račun</h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setIsCorrectModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Račun <strong className="text-[#282824]">{selectedOrder.orderNumber}</strong> bo storniran z
              dobropisom. Postavke se prenesejo v nov osnutek, ki ga lahko uredite in znova izdate.
            </p>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#282824]">
                Obvezen razlog za popravek *
              </label>
              <input
                type="text"
                value={correctReason}
                onChange={(e) => setCorrectReason(e.target.value)}
                placeholder="npr. napačna postavka, napačen znesek"
                className="h-[44px] px-3 rounded-md border border-[#DEDFD8] text-[13px]"
              />
            </div>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsCorrectModalOpen(false)}
                className="h-[40px] px-4 rounded-md border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmCorrect}
                className="h-[40px] px-5 rounded-md bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Storniraj in odpri osnutek
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Payment Method Modal */}
      {isChangePaymentOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsChangePaymentOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-change-payment-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-change-payment-title" className="font-semibold text-[17px] text-[#282824]">
                Sprememba načina plačila
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setIsChangePaymentOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Račun <strong className="text-[#282824]">{selectedOrder.orderNumber}</strong> · plačano{' '}
              {formatCents(selectedOrder.amountPaidCents)}. Sprememba se zabeleži v zgodovino računa.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChangePaymentMethod('cash')}
                className={`h-[44px] rounded-md border text-[13px] font-semibold ${
                  changePaymentMethod === 'cash'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-white border-[#DEDFD8] text-[#282824]'
                }`}
              >
                Gotovina
              </button>
              <button
                type="button"
                onClick={() => setChangePaymentMethod('card_demo')}
                className={`h-[44px] rounded-md border text-[13px] font-semibold ${
                  changePaymentMethod === 'card_demo'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-white border-[#DEDFD8] text-[#282824]'
                }`}
              >
                Kartica (demo)
              </button>
            </div>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsChangePaymentOpen(false)}
                className="h-[40px] px-4 rounded-md border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmChangePayment}
                className="h-[40px] px-5 rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Shrani način plačila
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settle Purchase Order Modal */}
      {isSettlePoOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSettlePoOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-settle-po-title"
            className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-settle-po-title" className="font-semibold text-[17px] text-[#282824]">
                Plačilo naročilnice
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setIsSettlePoOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <div className="p-3 rounded-md bg-[#F7F6F3] border border-[#DEDFD8] text-[13px] flex justify-between">
              <span className="text-[#63635D]">Za plačilo:</span>
              <span className="font-bold tabular-nums text-[#282824]">
                {formatCents(Math.max(0, selectedOrder.totalDueCents - selectedOrder.amountPaidCents))}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettlePoMethod('card_demo')}
                className={`h-[44px] rounded-md border text-[13px] font-semibold ${
                  settlePoMethod === 'card_demo'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-white border-[#DEDFD8] text-[#282824]'
                }`}
              >
                Kartica (demo)
              </button>
              <button
                type="button"
                onClick={() => setSettlePoMethod('cash')}
                className={`h-[44px] rounded-md border text-[13px] font-semibold ${
                  settlePoMethod === 'cash'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-white border-[#DEDFD8] text-[#282824]'
                }`}
              >
                Gotovina
              </button>
            </div>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsSettlePoOpen(false)}
                className="h-[40px] px-4 rounded-md border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleConfirmSettlePurchaseOrder}
                className="h-[40px] px-5 rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Potrdi plačilo
              </button>
            </div>
          </div>
        </div>
      )}

      <ManagerPinDialog
        open={Boolean(pinRequest)}
        actionSummary={pinRequest?.summary || ''}
        operators={operators}
        onApprove={(mgr) => pinRequest?.onApprove(mgr)}
        onCancel={() => setPinRequest(null)}
      />

      <FiscalXmlModal
        isOpen={xmlModalOpen}
        onClose={() => setXmlModalOpen(false)}
        title={`${xmlTitlePrefix} · ${xmlOrderNumber}`}
        schema={xmlSchema}
        xml={xmlContent}
        loading={xmlLoading}
        error={xmlError}
        fileName={`${xmlOrderNumber || 'racun'}${xmlFileSuffix}`}
      />

      <StationTicketModal
        isOpen={stationTicketOrder !== null}
        order={stationTicketOrder}
        settings={settings}
        onClose={() => setStationTicketOrder(null)}
      />

      <EInvoicePackageModal
        isOpen={eInvoiceOrder !== null}
        order={eInvoiceOrder}
        settings={settings}
        menuItems={menuItems}
        onClose={() => setEInvoiceOrder(null)}
        onShowToast={onShowToast}
      />

      {/* Move Table Modal (Orderman 4.17) */}
      {moveTableOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoveTableOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-move-table-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-move-table-title" className="font-semibold text-[17px] text-[#282824]">
                Zamenjava mize ({selectedOrder.orderNumber})
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setMoveTableOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Trenutno:{' '}
              <strong className="text-[#282824]">
                {selectedOrder.tableNumber ? `Miza ${selectedOrder.tableNumber}` : 'Za s seboj'}
              </strong>
              . Izberite ciljno prosto mizo:
            </p>
            <select
              value={targetTableNumber}
              onChange={(e) => setTargetTableNumber(e.target.value ? Number(e.target.value) : '')}
              className="h-[42px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
            >
              <option value="">Izberite mizo…</option>
              {tables
                .filter(
                  (t) =>
                    t.number !== selectedOrder.tableNumber &&
                    t.status === 'available' &&
                    t.capacity >= selectedOrder.guestCount
                )
                .map((t) => (
                  <option key={t.id} value={t.number}>
                    Miza {t.number} (prosta · {t.capacity} sed.)
                  </option>
                ))}
            </select>
            {!tables.some(
              (t) =>
                t.number !== selectedOrder.tableNumber &&
                t.status === 'available' &&
                t.capacity >= selectedOrder.guestCount
            ) && (
              <p className="text-[13px] text-[#AD3030]">
                Nobena prosta miza nima dovolj mest za {selectedOrder.guestCount}{' '}
                {selectedOrder.guestCount === 1 ? 'osebo' : pluralPeople(selectedOrder.guestCount)}. Najprej sprostite mizo.
              </p>
            )}
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveTableOpen(false)}
                className="h-[38px] px-4 rounded-md border border-[#DEDFD8] text-[13px]"
              >
                Prekliči
              </button>
              <button
                type="button"
                disabled={targetTableNumber === ''}
                onClick={handleConfirmMoveTable}
                className="h-[38px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-40"
              >
                Prestavi na mizo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merge Orders Modal (Orderman 4.18) */}
      {mergeModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMergeModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-merge-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-merge-title" className="font-semibold text-[17px] text-[#282824]">
                Združi naročili v {selectedOrder.orderNumber}
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setMergeModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Izberite odprto naročilo, katerega postavke želite priključiti k temu naročilu:
            </p>
            <select
              value={mergeSourceOrderId}
              onChange={(e) => setMergeSourceOrderId(e.target.value)}
              className="h-[42px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
            >
              <option value="">Izberite naročilo…</option>
              {orders
                .filter(
                  (o) =>
                    o.id !== selectedOrder.id &&
                    o.serviceStatus !== 'closed' &&
                    o.serviceStatus !== 'canceled'
                )
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} · {o.type === 'dine_in' ? `Miza ${o.tableNumber}` : 'Za s seboj'} ·{' '}
                    {formatCents(o.totalDueCents)}
                  </option>
                ))}
            </select>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeModalOpen(false)}
                className="h-[38px] px-4 rounded-md border border-[#DEDFD8] text-[13px]"
              >
                Prekliči
              </button>
              <button
                type="button"
                disabled={!mergeSourceOrderId}
                onClick={handleConfirmMergeOrder}
                className="h-[38px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-40"
              >
                Združi postavke
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Waiter Handoff Modal (Orderman 4.16) */}
      {handoffModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHandoffModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-handoff-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="order-handoff-title" className="font-semibold text-[17px] text-[#282824]">
                Predaj naročilo {selectedOrder.orderNumber}
              </h3>
              <button
                type="button"
                aria-label="Zapri okno"
                onClick={() => setHandoffModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-[#63635D]">
              Izberite natakarja, ki naj prevzame to naročilo:
            </p>
            <select
              value={handoffTargetOpId}
              onChange={(e) => setHandoffTargetOpId(e.target.value)}
              className="h-[42px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
            >
              <option value="">Izberite operaterja…</option>
              {operators
                .filter((op) => op.id !== activeOperator.id)
                .map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name} ({op.role === 'manager' ? 'Vodja' : op.role === 'cashier' ? 'Blagajnik' : 'Natakar'})
                  </option>
                ))}
            </select>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              {transfers[selectedOrder.id] && (
                <button
                  type="button"
                  onClick={() => {
                    setTransfers(clearOrderTransfer(selectedOrder.id));
                    setHandoffModalOpen(false);
                    onShowToast('Predaja preklicana.', 'info');
                  }}
                  className="h-[38px] px-3 rounded-md border border-[#AD3030]/40 text-[#AD3030] text-[13px] mr-auto"
                >
                  Prekliči predajo
                </button>
              )}
              <button
                type="button"
                onClick={() => setHandoffModalOpen(false)}
                className="h-[38px] px-4 rounded-md border border-[#DEDFD8] text-[13px]"
              >
                Zapri
              </button>
              <button
                type="button"
                disabled={!handoffTargetOpId}
                onClick={handleConfirmHandoff}
                className="h-[38px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-40"
              >
                Pošlji predajo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
