import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  MenuItem,
  Category,
  ModifierGroup,
  RestaurantTable,
  Customer,
  Order,
  OrderLine,
  OrderDiscount,
  Operator,
  RestaurantSettings,
    Shift,
    PaymentRecord,
    DiscountRule,
    CourseNumber,
    SettlementKind,
    OperatorPermissions,
  } from '../types';
import { formatCents, recalculateOrderTotals, foldSearchText } from '../storage';
import { formatDiscountCents } from '../lib/totals';
import { useNow } from '../hooks/useNow';
import {
  activeScheduledRules,
  needsManagerForItemDiscount,
  scheduledRuleBadgeText,
  scheduledRuleDiscountCents,
  scheduledRuleForItem,
  scheduledRuleLabel,
} from '../lib/discounts';
import { removeStaleHappyHour } from '../lib/happyHourCleanup';
import { getOperatorPermissions } from '../lib/permissions';
import { availableToAdd, canSend, stockStatus } from '../lib/stock';
import { canCloseOrder, type CloseOrderGuard } from '../lib/orderClose';
import { formatHHMM } from '../lib/time';
import { parseEurToCents } from '../lib/totals';
import { pluralArticles } from '../lib/plural';
import {
  formatQtySl,
  loadArticleMetaMap,
  loadCategoryMetaMap,
  loadPriceLists,
  loadQuickShortcuts,
  resolveActivePriceList,
  resolveEffectiveItemPrice,
} from '../lib/articleMetaStore';
import { getCustomerEInvoiceMeta } from '../lib/eInvoiceStore';
import { getOrderPartyNote, setOrderPartyNote } from '../lib/waiterToolsStore';
import { DishImage } from './DishImage';
import { Modal } from './Modal';
import { ManagerPinDialog } from './ManagerPinDialog';
import { OrderTotals } from './OrderTotals';
import { DiscountSheet } from './discounts/DiscountSheet';
import { ModifierDialog } from './ModifierDialog';
import { VoidDialog } from './VoidDialog';
import { PaymentDialog } from './PaymentDialog';
import { SplitCheckModal } from './SplitCheckModal';
import { StationTicketModal } from './StationTicketModal';
import { QuickCalculatorModal } from './QuickCalculatorModal';
import {
  BadgePercent,
  BellRing,
  Calculator,
  Check,
  CheckCircle,
  LayoutGrid,
  MoreHorizontal,
  PauseCircle,
  Printer,
  Rows3,
  Search,
  Send,
  Split,
  Tag,
  Timer,
  User,
  Users as GuestsIcon,
  Utensils,
  X,
} from 'lucide-react';

interface RegisterViewProps {
  currentOrder: Order;
  menuItems: MenuItem[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  tables: RestaurantTable[];
  customers: Customer[];
  operators: Operator[];
  activeOperator: Operator;
  settings: RestaurantSettings;
  currentShift: Shift | undefined;
  discountRules: DiscountRule[];
  salesBlocked?: boolean;
  onSaveSettings: (s: RestaurantSettings) => void;
  onUpdateOrder: (updated: Order) => Order;
  onHoldOrder: (order: Order) => void;
  onSendOrder: (order: Order, newlySentLines: OrderLine[]) => boolean;
  onSplitOrder: (sourceOrder: Order, moveQtyByLineId: Record<string, number>) => Order;
  onCloseOrder: (order: Order) => void;
  onIssuePurchaseOrder: (
    order: Order,
    buyerDetails: {
      isB2bInvoice: boolean;
      buyerCompanyName: string | null;
      buyerTaxId: string | null;
      buyerAddress: string | null;
    },
    purchaseOrderNumber: string
  ) => Order;
  onOpenReceipt: (order: Order) => void;
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}

import { validateOpenPrice } from '../lib/openPrice';

export function RegisterView({
  currentOrder,
  menuItems,
  categories,
  modifierGroups,
  tables,
  customers,
  operators,
  activeOperator,
  settings,
  currentShift,
  discountRules,
  salesBlocked = false,
  onSaveSettings,
  onUpdateOrder,
  onHoldOrder,
  onSendOrder,
  onSplitOrder,
  onCloseOrder,
  onIssuePurchaseOrder,
  onOpenReceipt,
  onShowToast,
}: RegisterViewProps) {
  const now = useNow(30000);
    const operatorPerms: OperatorPermissions = getOperatorPermissions(activeOperator);
    const [mobileView, setMobileView] = useState<'menu' | 'ticket'>('menu');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [hhBannerDismissed, setHhBannerDismissed] = useState(false);
  const articleMetaMap = useMemo(() => loadArticleMetaMap(), [menuItems]);
  const categoryMetaMap = useMemo(() => loadCategoryMetaMap(), [categories]);
  const quickShortcuts = useMemo(() => loadQuickShortcuts(), [menuItems, categories]);
  const priceLists = useMemo(() => loadPriceLists(), [menuItems]);
  const activePriceList = useMemo(
    () => resolveActivePriceList(priceLists, now),
    [priceLists, now]
  );
  const [openPriceItem, setOpenPriceItem] = useState<MenuItem | null>(null);
  const [openPriceInput, setOpenPriceInput] = useState('');
  const [decimalQtyLine, setDecimalQtyLine] = useState<OrderLine | null>(null);
  const [decimalQtyInput, setDecimalQtyInput] = useState('');
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [isStationTicketOpen, setIsStationTicketOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [partyNoteTick, setPartyNoteTick] = useState(0);
  const [activeCourse, setActiveCourse] = useState<CourseNumber>(1);

  // Modals state
  const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(null);
  const [editingLine, setEditingLine] = useState<OrderLine | null>(null);
  const [voidingLine, setVoidingLine] = useState<OrderLine | null>(null);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isCustomerPickerOpen, setIsCustomerPickerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [isDiscountSheetOpen, setIsDiscountSheetOpen] = useState(false);
  const [openLineMenuId, setOpenLineMenuId] = useState<string | null>(null);

  // Item Discount Modal state
  const [discountingLine, setDiscountingLine] = useState<OrderLine | null>(null);
  const [itemDiscKind, setItemDiscKind] = useState<'percent' | 'amount'>('percent');
  const [itemDiscVal, setItemDiscVal] = useState('10');
  const [itemDiscReason, setItemDiscReason] = useState('');
  const [itemDiscError, setItemDiscError] = useState('');

  // Comp Item Modal state
  const [compingLine, setCompingLine] = useState<OrderLine | null>(null);
  const [compReasonChoice, setCompReasonChoice] = useState(
    settings.compReasons[0] || 'Napaka kuhinje'
  );
  const [compOtherText, setCompOtherText] = useState('');
  const [compError, setCompError] = useState('');

  // Manager PIN Dialog state
  const [pinRequest, setPinRequest] = useState<{
    summary: string;
    onApprove: (managerName: string) => void;
  } | null>(null);

  const menuItemsMap = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );
  const discountRulesMap = useMemo(
    () => new Map(discountRules.map((r) => [r.id, r])),
    [discountRules]
  );

  const liveScheduledRules = useMemo(
    () => activeScheduledRules(discountRules, now),
    [discountRules, now]
  );

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
  );

  // O6: 86'd & Low stock items
  const eightySixedItems = useMemo(
    () => menuItems.filter((m) => !m.archived && !m.available && m.category !== 'stock_raw'),
    [menuItems]
  );
  const lowStockItems = useMemo(
    () => menuItems.filter((m) => !m.archived && stockStatus(m) === 'low'),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (item.archived) return false;
      if (item.category === 'stock_raw') return false;
      if (categoryMetaMap[item.category]?.tempRemoved) return false;
      if (selectedCategoryId === 'all' && visibleCategoryIds.size > 0 && !visibleCategoryIds.has(item.category)) {
        return false;
      }
      const matchesCat =
        selectedCategoryId === 'all' || item.category === selectedCategoryId;
      const q = foldSearchText(searchQuery);
      const shortLabel = foldSearchText(articleMetaMap[item.id]?.shortButtonLabel || '');
      const matchesSearch =
        !q ||
        foldSearchText(item.name).includes(q) ||
        shortLabel.includes(q) ||
        foldSearchText(item.code).includes(q) ||
        foldSearchText(item.description).includes(q);
      return matchesCat && matchesSearch;
    });
  }, [menuItems, selectedCategoryId, searchQuery, visibleCategoryIds, categoryMetaMap, articleMetaMap]);

  const activeLines = currentOrder.lines.filter((l) => !l.voided);
  const unsentLines = activeLines.filter((l) => !l.sent);
  const unsentCount = unsentLines.length;
  const remainingBalanceCents = Math.max(
    0,
    currentOrder.totalDueCents - currentOrder.amountPaidCents
  );

  const recalcAndUpdate = (draft: Order): Order => {
      const recalculated = recalculateOrderTotals(
        draft,
        settings,
        menuItemsMap,
        discountRulesMap
      );
      return onUpdateOrder(recalculated);
    };

    const happyHourCleanupRef = useRef<string>('');
      useEffect(() => {
        const { lines: nextLines, removed } = removeStaleHappyHour(
          currentOrder.lines,
          discountRules,
          now
        );
        if (removed === 0) return;
        const key = currentOrder.lines
          .filter((line) => line.lineDiscountType === 'happy_hour')
          .map((line) => line.id)
          .join('|');
        if (happyHourCleanupRef.current === key) return;
        happyHourCleanupRef.current = key;
        onUpdateOrder(
          recalculateOrderTotals(
            { ...currentOrder, lines: nextLines },
            settings,
            menuItemsMap,
            discountRulesMap
          )
        );
        onShowToast(`Zastarel popust vesele ure je odstranjen (${removed} ${pluralArticles(removed)}).`, 'info');
      }, [currentOrder, discountRules, now, menuItemsMap, discountRulesMap, onUpdateOrder, onShowToast]);

  const buildNewLine = (
    item: MenuItem,
    quantity: number,
    selectedModifiers: OrderLine['selectedModifiers'],
    unitPriceCents: number,
    lineNote: string
  ): OrderLine => {
    const hhRule = scheduledRuleForItem(discountRules, item, now);
    const nowIso = new Date().toISOString();
    return {
      id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      menuItemId: item.id,
      nameSnapshot: item.name,
      basePriceCentsSnapshot: item.priceCents,
      quantity,
      selectedModifiers,
      unitPriceCentsSnapshot: unitPriceCents,
      lineTotalCents: Math.round(unitPriceCents * quantity),
      station: item.station,
      addedAt: nowIso,
      sent: false,
      sentAt: null,
      bumpedAt: null,
      voided: false,
      voidReason: null,
      voidedAt: null,
      lineNote,
      lineDiscountType: hhRule ? 'happy_hour' : 'none',
      lineDiscountKind: hhRule ? hhRule.kind : null,
      lineDiscountValue: hhRule ? hhRule.value : 0,
      lineDiscountLabel: hhRule ? scheduledRuleLabel(hhRule) : null,
      lineDiscountRuleId: hhRule ? hhRule.id : null,
      lineDiscountCents: 0,
      compReason: null,
      approvedBy: null,
      course: activeCourse,
    };
  };

  const handleItemTileClick = (item: MenuItem) => {
    if (!item.available || (item.trackStock && item.stockOnHand <= 0)) {
      onShowToast(`${item.name} je trenutno razprodano`, 'warning');
      return;
    }

    const avail = availableToAdd(item, currentOrder);
    if (avail <= 0) {
      onShowToast(
        `Na zalogi je samo še ${item.stockOnHand}× ${item.name} in je že na tem naročilu.`,
        'warning'
      );
      return;
    }

    if (categoryMetaMap[item.category]?.tempRemoved) {
      onShowToast(`Skupina tega artikla je začasno umaknjena iz prodaje.`, 'warning');
      return;
    }

    const meta = articleMetaMap[item.id];
    const resolvedPrice = resolveEffectiveItemPrice(
      item.id,
      item.priceCents,
      activePriceList
    );
    if (meta?.priceAtSale) {
          const openPrice = () => {
            setOpenPriceInput((resolvedPrice.priceCents / 100).toFixed(2).replace('.', ','));
            setOpenPriceItem(item);
          };
          if (operatorPerms.priceOverride || activeOperator.role === 'manager') {
            openPrice();
          } else {
            setPinRequest({
              summary: `Vnos cene za ${item.name}`,
              onApprove: (mgr) => {
                setPinRequest(null);
                openPrice();
              },
            });
          }
          return;
        }

    const effectivePriceCents = meta?.freeHiddenOnReceipt ? 0 : resolvedPrice.priceCents;

    if (item.modifierGroupIds.length > 0) {
      setEditingLine(null);
      setSelectedMenuItem(
        effectivePriceCents === item.priceCents
          ? item
          : { ...item, priceCents: effectivePriceCents }
      );
      return;
    }

    const existingIndex = currentOrder.lines.findIndex(
      (l) =>
        !l.sent &&
        !l.voided &&
        l.menuItemId === item.id &&
        (l.course ?? 1) === activeCourse &&
        l.selectedModifiers.length === 0 &&
        !l.lineNote
    );

    let nextLines: OrderLine[];
    if (existingIndex >= 0) {
      const hhRule = scheduledRuleForItem(discountRules, item, now);
      nextLines = currentOrder.lines.map((l, idx) => {
        if (idx !== existingIndex) return l;
        const nextQty = l.quantity + 1;
        const shouldApplyHh =
          hhRule && (l.lineDiscountType === 'none' || l.lineDiscountType === 'happy_hour');
        return {
          ...l,
          quantity: nextQty,
          lineTotalCents: l.unitPriceCentsSnapshot * nextQty,
          ...(shouldApplyHh
            ? {
                lineDiscountType: 'happy_hour' as const,
                lineDiscountKind: hhRule.kind,
                lineDiscountValue: hhRule.value,
                lineDiscountLabel: scheduledRuleLabel(hhRule),
                lineDiscountRuleId: hhRule.id,
              }
            : {}),
        };
      });
    } else {
      nextLines = [
        ...currentOrder.lines,
        buildNewLine(item, 1, [], effectivePriceCents, ''),
      ];
    }

    recalcAndUpdate({
      ...currentOrder,
      lines: nextLines,
    });
  };

  const handleConfirmModifierDialog = (
    quantity: number,
    selectedModifiers: OrderLine['selectedModifiers'],
    unitPriceCents: number,
    lineNote: string
  ) => {
    if (!selectedMenuItem) return;

    let nextLines: OrderLine[];
    if (editingLine) {
      nextLines = currentOrder.lines.map((l) =>
        l.id === editingLine.id
          ? {
              ...l,
              quantity,
              selectedModifiers,
              unitPriceCentsSnapshot: unitPriceCents,
              lineTotalCents: unitPriceCents * quantity,
              lineNote,
            }
          : l
      );
    } else {
      nextLines = [
        ...currentOrder.lines,
        buildNewLine(selectedMenuItem, quantity, selectedModifiers, unitPriceCents, lineNote),
      ];
    }

    recalcAndUpdate({
      ...currentOrder,
      lines: nextLines,
    });

    setSelectedMenuItem(null);
    setEditingLine(null);
  };

  const handleUpdateLineQuantity = (lineId: string, delta: number) => {
    const line = currentOrder.lines.find((l) => l.id === lineId);
    if (!line || line.sent) return;

    if (delta > 0) {
      const item = menuItemsMap.get(line.menuItemId);
      if (item && availableToAdd(item, currentOrder) <= 0) {
        onShowToast(
          `Na zalogi je samo še ${item.stockOnHand}× ${item.name} in je že na tem naročilu.`,
          'warning'
        );
        return;
      }
    }

    const nextQty = line.quantity + delta;
    const lineItem = menuItemsMap.get(line.menuItemId);
    const activeHh = lineItem ? scheduledRuleForItem(discountRules, lineItem, now) : null;
    const nextLines =
      nextQty <= 0
        ? currentOrder.lines.filter((l) => l.id !== lineId)
        : currentOrder.lines.map((l) =>
            l.id === lineId
              ? {
                  ...l,
                  quantity: nextQty,
                  lineTotalCents: l.unitPriceCentsSnapshot * nextQty,
                  ...(activeHh && (l.lineDiscountType === 'none' || l.lineDiscountType === 'happy_hour')
                    ? {
                        lineDiscountType: 'happy_hour' as const,
                        lineDiscountKind: activeHh.kind,
                        lineDiscountValue: activeHh.value,
                        lineDiscountLabel: scheduledRuleLabel(activeHh),
                        lineDiscountRuleId: activeHh.id,
                      }
                    : {}),
                }
              : l
          );

    recalcAndUpdate({
      ...currentOrder,
      lines: nextLines,
    });
  };

  const handleVoidLineConfirm = (reason: string) => {
    if (!voidingLine) return;
    const nowIso = new Date().toISOString();
    const nextLines = currentOrder.lines.map((l) =>
      l.id === voidingLine.id
        ? { ...l, voided: true, voidReason: reason, voidedAt: nowIso }
        : l
    );

    recalcAndUpdate({
      ...currentOrder,
      lines: nextLines,
      timeline: [
        ...currentOrder.timeline,
        {
          timestamp: nowIso,
          description: `Stornirano ${voidingLine.quantity}× ${voidingLine.nameSnapshot} (${reason})`,
          operatorName: activeOperator.name,
        },
      ],
    });
    setVoidingLine(null);
    onShowToast(`Stornirano: ${voidingLine.nameSnapshot}`, 'info');
  };

  const handleRemoveLineDiscount = (line: OrderLine) => {
    const doRemove = () => {
      const nextLines = currentOrder.lines.map((l) =>
        l.id === line.id
          ? {
              ...l,
              lineDiscountType: 'none' as const,
              lineDiscountKind: null,
              lineDiscountValue: 0,
              lineDiscountLabel: null,
              lineDiscountRuleId: null,
              lineDiscountCents: 0,
              compReason: null,
              approvedBy: null,
            }
          : l
      );
      recalcAndUpdate({ ...currentOrder, lines: nextLines });
    };

    if (line.lineDiscountType === 'comp' && activeOperator.role !== 'manager') {
      setPinRequest({
        summary: `Odstrani gratis na ${line.nameSnapshot}`,
        onApprove: () => {
          setPinRequest(null);
          doRemove();
        },
      });
    } else {
      doRemove();
    }
  };

  const handleSaveItemDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!discountingLine) return;
    setItemDiscError('');
    const num = Number(itemDiscVal);
    if (!Number.isFinite(num) || num <= 0) {
      setItemDiscError('Vnesite veljavno vrednost popusta.');
      return;
    }
    if (itemDiscKind === 'percent' && num > 100) {
      setItemDiscError('Odstotek ne sme preseči 100 %.');
      return;
    }
    if (!itemDiscReason.trim()) {
      setItemDiscError('Vnesite razlog.');
      return;
    }

    const valueInt = itemDiscKind === 'percent' ? Math.round(num) : Math.round(num * 100);
    const maxDiscPct = articleMetaMap[discountingLine.menuItemId]?.maxDiscountPercent;
    if (maxDiscPct !== undefined && maxDiscPct !== null) {
      const effectivePct =
        itemDiscKind === 'percent'
          ? valueInt
          : discountingLine.lineTotalCents > 0
          ? (valueInt * 100) / discountingLine.lineTotalCents
          : 100;
      if (effectivePct > maxDiscPct + 0.01) {
        setItemDiscError(
          maxDiscPct === 0
            ? 'Za ta artikel popust ni dovoljen (maks. 0 %, npr. tobačni izdelki / omejitev).'
            : `Največji dovoljeni popust za ta artikel je ${maxDiscPct} %.`
        );
        return;
      }
    }
    const needsPin =
      needsManagerForItemDiscount(itemDiscKind, valueInt) || !operatorPerms.discounts;
    const labelSuffix =
      itemDiscKind === 'percent' ? `${valueInt} %` : `−${formatCents(valueInt)}`;

    const apply = (approvedBy: string | null) => {
      const nextLines = currentOrder.lines.map((l) =>
        l.id === discountingLine.id
          ? {
              ...l,
              lineDiscountType: 'item' as const,
              lineDiscountKind: itemDiscKind,
              lineDiscountValue: valueInt,
              lineDiscountLabel: `${itemDiscReason.trim()} ${labelSuffix}`,
              lineDiscountRuleId: null,
              compReason: null,
              approvedBy,
            }
          : l
      );
      recalcAndUpdate({ ...currentOrder, lines: nextLines });
      setDiscountingLine(null);
    };

    if (needsPin && activeOperator.role !== 'manager') {
      setPinRequest({
        summary: `Popust ${discountingLine.nameSnapshot} · ${labelSuffix}`,
        onApprove: (mgr) => {
          setPinRequest(null);
          apply(mgr);
        },
      });
    } else {
      apply(needsPin ? activeOperator.name : null);
    }
  };

  const handleSaveComp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compingLine) return;
    const reason =
      compReasonChoice === 'Drugo' ? compOtherText.trim() : compReasonChoice;
    if (!reason) {
      setCompError('Vnesite razlog za gratis postavko.');
      return;
    }
    setCompError('');

    const apply = (managerName: string) => {
      const nowIso = new Date().toISOString();
      const nextLines = currentOrder.lines.map((l) =>
        l.id === compingLine.id
          ? {
              ...l,
              lineDiscountType: 'comp' as const,
              lineDiscountKind: null,
              lineDiscountValue: 0,
              lineDiscountLabel: `Gratis: ${reason}`,
              lineDiscountRuleId: null,
              compReason: reason,
              approvedBy: managerName,
            }
          : l
      );
      recalcAndUpdate({
        ...currentOrder,
        lines: nextLines,
        timeline: [
          ...currentOrder.timeline,
          {
            timestamp: nowIso,
            description: `Gratis ${compingLine.quantity}× ${compingLine.nameSnapshot} (${reason}), odobril/a ${managerName}`,
            operatorName: activeOperator.name,
          },
        ],
      });
      setCompingLine(null);
      onShowToast(`Gratis ${compingLine.nameSnapshot}: ${reason}.`, 'info');
    };

    if (activeOperator.role === 'manager' || operatorPerms.comps) {
          apply(activeOperator.name);
        } else {
      setPinRequest({
        summary: `Gratis ${compingLine.nameSnapshot} · −${formatCents(compingLine.lineTotalCents)}`,
        onApprove: (mgr) => {
          setPinRequest(null);
          apply(mgr);
        },
      });
    }
  };

  const ensureSalesAllowed = () => {
    if (!salesBlocked) return true;
    onShowToast('Za prodajo v blagajni morate najprej registrirati prihod na delo.', 'error');
    return false;
  };

  const handleSendToKitchen = () => {
    if (!ensureSalesAllowed()) return;
    if (currentOrder.type === 'dine_in' && currentOrder.tableNumber === null) {
      onShowToast('Izberite mizo', 'error');
      return;
    }
    if (unsentCount === 0) {
      onShowToast('Vse postavke tega naročila so že poslane v kuhinjo.', 'info');
      return;
    }
    const stockCheck = canSend(unsentLines, menuItems);
    if (stockCheck.ok === false) {
      onShowToast(
        `Premalo zaloge: ${stockCheck.itemName} (preostalo: ${stockCheck.remaining}).`,
        'error'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const newlySentLines = unsentLines;
    const nextLines = currentOrder.lines.map((l) =>
      !l.sent && !l.voided ? { ...l, sent: true, sentAt: nowIso } : l
    );

    const updatedOrder = recalculateOrderTotals(
      {
        ...currentOrder,
        lines: nextLines,
        sentAt: currentOrder.sentAt || nowIso,
        serviceStatus:
          currentOrder.serviceStatus === 'draft' ? 'sent' : currentOrder.serviceStatus,
        timeline: [
          ...currentOrder.timeline,
          {
            timestamp: nowIso,
            description: `Poslano ${unsentCount} postavk v kuhinjo`,
            operatorName: activeOperator.name,
          },
        ],
      },
      settings,
      menuItemsMap,
      discountRulesMap
    );

    const sentOk = onSendOrder(updatedOrder, newlySentLines);
    if (sentOk) {
      onShowToast(`Poslano v kuhinjo (${unsentCount})`, 'success');
    }
  };

  const handleRecordPayment = (
    newPayments: PaymentRecord[],
    buyerDetails?: {
      isB2bInvoice: boolean;
      buyerCompanyName: string | null;
      buyerTaxId: string | null;
      buyerAddress: string | null;
    }
  ): Order => {
    const nowIso = new Date().toISOString();
    const updatedPayments = [...currentOrder.payments, ...newPayments];
    const desc = newPayments
      .map(
        (p) =>
          `${p.method === 'cash' ? 'Gotovina' : 'Kartica (demo)'} ${formatCents(p.amountCents)}`
      )
      .join(', ');
    const b2bSuffix =
      buyerDetails?.isB2bInvoice && buyerDetails.buyerCompanyName
        ? ` · R1: ${buyerDetails.buyerCompanyName}${buyerDetails.buyerTaxId ? ` (${buyerDetails.buyerTaxId})` : ''}`
        : '';

    const saved = recalcAndUpdate({
      ...currentOrder,
      ...(buyerDetails
        ? {
            isB2bInvoice: buyerDetails.isB2bInvoice,
            buyerCompanyName: buyerDetails.buyerCompanyName,
            buyerTaxId: buyerDetails.buyerTaxId,
            buyerAddress: buyerDetails.buyerAddress,
          }
        : {}),
      payments: updatedPayments,
      timeline: [
        ...currentOrder.timeline,
        {
          timestamp: nowIso,
          description: `Zabeleženo plačilo: ${desc}${b2bSuffix}`,
          operatorName: activeOperator.name,
        },
      ],
    });
    onShowToast('Plačilo je uspešno zabeleženo', 'success');
    return saved;
  };

  const handleIssueNonFiscal = (
    kind: Exclude<SettlementKind, 'sale'>,
    recipientNote: string,
    buyerDetails?: {
      isB2bInvoice: boolean;
      buyerCompanyName: string | null;
      buyerTaxId: string | null;
      buyerAddress: string | null;
    },
    approvedBy?: string | null
  ): Order | null => {
    if (currentOrder.customerId) {
      const buyerMeta = getCustomerEInvoiceMeta(currentOrder.customerId);
      if (kind === 'delivery_note' && buyerMeta && !buyerMeta.allowDeliveryNotes) {
        onShowToast(
          'Tej stranki ni dovoljeno izdajati dobavnic (Stranke → B2B / eRačun).',
          'error'
        );
        return null;
      }
      if (kind === 'representation' && buyerMeta && !buyerMeta.allowRepresentation) {
        onShowToast(
          'Ta stranka nima dovoljenja za reprezentanco (Stranke → B2B / eRačun).',
          'error'
        );
        return null;
      }
    }
    const nowIso = new Date().toISOString();
    const kindLabels: Record<string, string> = {
      internal_consumption: 'Interna poraba (osebje)',
      representation: 'Reprezentanca',
      delivery_note: 'Dobavnica kupcu',
    };
    const label = kindLabels[kind] || 'Negotovinski dokument';
    const approvalSuffix = approvedBy ? ` · Odobril: ${approvedBy}` : '';
    const noteSuffix = recipientNote ? ` · Opomba: ${recipientNote}` : '';
    const b2bSuffix =
      buyerDetails?.isB2bInvoice && buyerDetails.buyerCompanyName
        ? ` · Kupec: ${buyerDetails.buyerCompanyName}`
        : '';

    const saved = recalcAndUpdate({
      ...currentOrder,
      settlementKind: kind,
      recipientNote: recipientNote || null,
      serviceStatus: 'closed',
      paymentStatus: 'paid',
      closedAt: nowIso,
      immutableLocked: true,
      ...(buyerDetails
        ? {
            isB2bInvoice: buyerDetails.isB2bInvoice,
            buyerCompanyName: buyerDetails.buyerCompanyName,
            buyerTaxId: buyerDetails.buyerTaxId,
            buyerAddress: buyerDetails.buyerAddress,
          }
        : {}),
      timeline: [
        ...currentOrder.timeline,
        {
          timestamp: nowIso,
          description: `Izdan negotovinski dokument: ${label}${noteSuffix}${b2bSuffix}${approvalSuffix}`,
          operatorName: activeOperator.name,
        },
      ],
    });
    onShowToast(`Dokument (${label}) je uspešno izdan`, 'success');
    return saved;
  };

  const handleTypeChange = (type: 'dine_in' | 'takeaway') => {
    if (type === currentOrder.type) return;
    onUpdateOrder({
      ...currentOrder,
      type,
      tableNumber:
        type === 'takeaway'
          ? null
          : currentOrder.tableNumber || tables.find((t) => t.status === 'available')?.number || 1,
    });
  };

  const handleCycleLineCourse = (lineId: string) => {
    const nextLines = currentOrder.lines.map((l) => {
      if (l.id !== lineId || l.voided) return l;
      const cur = l.course ?? 1;
      const next: CourseNumber = cur === 1 ? 2 : cur === 2 ? 3 : 1;
      return { ...l, course: next };
    });
    recalcAndUpdate({ ...currentOrder, lines: nextLines });
  };

  const nextCourseToCall: CourseNumber | null = useMemo(() => {
    const coursesPresent = Array.from(
      new Set(activeLines.map((l) => (l.course ?? 1) as CourseNumber))
    ).sort((a, b) => a - b);
    const higherCourses = coursesPresent.filter((c) => c >= 2);
    if (higherCourses.length === 0) return null;
    const alreadyCalled = currentOrder.courseCalled ?? 1;
    const uncalled = higherCourses.find((c) => c > alreadyCalled);
    return uncalled || higherCourses[higherCourses.length - 1];
  }, [activeLines, currentOrder.courseCalled]);

  const handleCallCourse = (course: CourseNumber) => {
    const nowIso = new Date().toISOString();
    const tableStr =
      currentOrder.type === 'dine_in' && currentOrder.tableNumber !== null
        ? `Mizo ${currentOrder.tableNumber}`
        : 'Za s seboj';
    onUpdateOrder({
      ...currentOrder,
      courseCalled: course,
      timeline: [
        ...currentOrder.timeline,
        {
          timestamp: nowIso,
          description: `Poklican Hod ${course} (${tableStr})`,
          operatorName: activeOperator.name,
        },
      ],
    });
    onShowToast(`Poklican Hod ${course} za ${tableStr}.`, 'success');
  };

  const tileStyle = settings.registerTileStyle ?? 'photo';
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden bg-[#F7F6F3]">
      {/* Mobile View Switcher */}
      <div className="md:hidden flex border-b border-[#DEDFD8] bg-[#FFFFFF] p-1.5 gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setMobileView('menu')}
          className={`flex-1 h-11 rounded-md text-[13px] font-semibold transition-colors ${
            mobileView === 'menu'
              ? 'bg-[#EDF3E4] text-[#3D580B] border border-[#3D580B]/30'
              : 'text-[#63635D] hover:bg-[#F7F6F3]'
          }`}
        >
          Menu
        </button>
        <button
          type="button"
          onClick={() => setMobileView('ticket')}
          className={`flex-1 h-11 rounded-md text-[13px] font-semibold transition-colors flex items-center justify-center gap-1.5 ${
            mobileView === 'ticket'
              ? 'bg-[#EDF3E4] text-[#3D580B] border border-[#3D580B]/30'
              : 'text-[#63635D] hover:bg-[#F7F6F3]'
          }`}
        >
          <span>Račun ({activeLines.reduce((s, l) => s + l.quantity, 0)})</span>
          <span className="tabular-nums font-bold">
            · {formatCents(currentOrder.totalDueCents)}
          </span>
        </button>
      </div>

      {/* LEFT: MENU GRID */}
      <div
        className={`flex-1 flex-col min-w-0 p-3 sm:p-4 overflow-hidden ${
          mobileView === 'menu' ? 'flex' : 'hidden md:flex'
        }`}
      >
        {/* Happy Hour Banner */}
        {liveScheduledRules.length > 0 && !hhBannerDismissed && (
          <div className="mb-2.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#EDF3E4] border border-[#3D580B]/30 flex items-center justify-between gap-2 text-[13px] font-semibold text-[#3D580B]">
            <div className="flex items-center gap-2 min-w-0">
              <Timer className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Akcijska ura do {formatHHMM(liveScheduledRules[0].endTime!)}:{' '}
                {liveScheduledRules.map((r) => r.name).join(', ')}
              </span>
            </div>
            <button
              type="button"
              aria-label="Skrij obvestilo o akcijski uri"
              onClick={() => setHhBannerDismissed(true)}
              className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#3D580B] hover:bg-white/60 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Search + Tile Style Toggle */}
        <div className="flex items-center gap-2 mb-3 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#63635D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Išči jed ali šifro (npr. PRD-01)..."
              className="w-full h-[44px] pl-10 pr-10 rounded-lg border border-[#DEDFD8] bg-[#FFFFFF] text-[14px] text-[#282824] placeholder:text-[#63635D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="w-11 h-11 absolute right-0 top-0 text-[#63635D] hover:text-[#282824] flex items-center justify-center"
                aria-label="Počisti iskanje"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-[#DEDFD8] bg-white p-0.5 shrink-0">
            <button
              type="button"
              aria-label="Kartice s fotografijo"
              aria-pressed={tileStyle === 'photo'}
              onClick={() =>
                onSaveSettings({ ...settings, registerTileStyle: 'photo' })
              }
              className={`w-11 h-10 rounded-md flex items-center justify-center ${
                tileStyle === 'photo'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#282824] hover:bg-[#F7F6F3]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Kompaktne kartice"
              aria-pressed={tileStyle === 'compact'}
              onClick={() =>
                onSaveSettings({ ...settings, registerTileStyle: 'compact' })
              }
              className={`w-11 h-10 rounded-md flex items-center justify-center ${
                tileStyle === 'compact'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#282824] hover:bg-[#F7F6F3]'
              }`}
            >
              <Rows3 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Shortcuts Strip (Advantik 1.3.8) */}
        {quickShortcuts.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 shrink-0">
            {quickShortcuts.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  if (sc.kind === 'category') {
                    setSelectedCategoryId(sc.targetId);
                  } else if (sc.kind === 'course') {
                    const c = (Number(sc.targetId) === 2 ? 2 : Number(sc.targetId) === 3 ? 3 : 1) as CourseNumber;
                    setActiveCourse(c);
                    onShowToast(`Aktivni hod: Hod ${c}`, 'info');
                  } else {
                    const it = menuItemsMap.get(sc.targetId);
                    if (it) handleItemTileClick(it);
                  }
                }}
                className="h-9 px-3 rounded-md text-white text-[12px] font-semibold whitespace-nowrap shrink-0 hover:opacity-90 active:scale-[0.98] transition-all"
                style={{ backgroundColor: sc.color || '#3D580B' }}
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}

        {/* Active Price List Strip (Advantik 1.3.7) */}
        {activePriceList && (
          <div className="mb-2 px-3 py-1.5 rounded-lg border border-[#3D580B]/30 bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold flex items-center gap-2 shrink-0">
            <Tag className="w-3.5 h-3.5 shrink-0" />
            <span>Aktivni cenik: {activePriceList.name}</span>
            {(activePriceList.startTime || activePriceList.endTime) && (
              <span className="text-[#3D580B]/80 font-normal">
                ({activePriceList.startTime || '00:00'}–{activePriceList.endTime || '23:59'})
              </span>
            )}
          </div>
        )}

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`h-[44px] px-4 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors border ${
              selectedCategoryId === 'all'
                ? 'bg-[#282824] text-white border-[#282824]'
                : 'bg-[#FFFFFF] text-[#282824] border-[#DEDFD8] hover:bg-[#ecebe6]'
            }`}
          >
            Vse jedi
          </button>
          {categories
            .filter((c) => c.visible)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((cat) => {
              const cMeta = categoryMetaMap[cat.id];
              const isTempRemoved = Boolean(cMeta?.tempRemoved);
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={isTempRemoved}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`h-[44px] px-4 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors border flex items-center gap-1.5 ${
                    isTempRemoved
                      ? 'bg-[#F7F6F3] text-[#63635D] border-[#DEDFD8] line-through opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[#282824] text-white border-[#282824]'
                      : 'bg-[#FFFFFF] text-[#282824] border-[#DEDFD8] hover:bg-[#ecebe6]'
                  }`}
                >
                  {cMeta?.color && !isTempRemoved && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cMeta.color }}
                    />
                  )}
                  {cat.name}
                </button>
              );
            })}
        </div>

        {/* O6: 86 Board Strip */}
        {(eightySixedItems.length > 0 || lowStockItems.length > 0) && (
          <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-white border border-[#DEDFD8] flex items-center justify-between gap-2 text-[12px]">
            <div className="truncate text-[#63635D]">
              {eightySixedItems.length > 0 && (
                <span>
                  <strong className="text-[#AD3030]">Razprodano:</strong>{' '}
                  {eightySixedItems.map((m) => m.name).join(', ')}
                </span>
              )}
              {eightySixedItems.length > 0 && lowStockItems.length > 0 && (
                <span> · </span>
              )}
              {lowStockItems.length > 0 && (
                <span>
                  <strong className="text-[#825400]">Nizka zaloga:</strong>{' '}
                  {lowStockItems
                    .map((m) => `${m.name} (${m.stockOnHand})`)
                    .join(', ')}
                </span>
              )}
            </div>
            <a
              href="#/inventory"
              className="text-[#3D580B] font-semibold hover:underline shrink-0"
            >
              Zaloga
            </a>
          </div>
        )}

        {/* Item Tile Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          <div
            className="grid gap-3 pb-6"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))' }}
          >
            {filteredItems.map((item, idx) => {
              const st = stockStatus(item);
              const isUnavailable = !item.available || st === 'out';
              const hhRule = scheduledRuleForItem(discountRules, item, now);
              const hasMods = item.modifierGroupIds.length > 0;

              let badgeNode: React.ReactNode = null;
              let badgeAria = '';
              if (isUnavailable) {
                badgeNode = (
                  <span className="px-1.5 py-0.5 rounded bg-[#FDECEC] text-[#AD3030] text-[11px] font-semibold">
                    Razprodano
                  </span>
                );
                badgeAria = ', razprodano';
              } else if (st === 'low') {
                badgeNode = (
                  <span className="px-1.5 py-0.5 rounded bg-[#FFF2D1] text-[#825400] text-[11px] font-semibold tabular-nums">
                    Še {item.stockOnHand}
                  </span>
                );
                badgeAria = `, na voljo še ${item.stockOnHand}`;
              } else if (hhRule) {
                badgeNode = (
                  <span className="px-1.5 py-0.5 rounded bg-[#EDF3E4] text-[#3D580B] text-[11px] font-semibold tabular-nums">
                    {scheduledRuleBadgeText(hhRule)}
                  </span>
                );
                badgeAria = ', akcijska cena';
              } else if (hasMods) {
                badgeNode = (
                  <span className="text-[11px] text-[#63635D] font-medium">
                    Možnosti
                  </span>
                );
              }

              const itemMeta = articleMetaMap[item.id];
              const tileLabel = itemMeta?.shortButtonLabel || item.name;
              const tileColor = itemMeta?.buttonColor;
              const resolvedTilePrice = resolveEffectiveItemPrice(
                item.id,
                item.priceCents,
                activePriceList
              );
              const hhDiscountCents =
                hhRule && !itemMeta?.priceAtSale && !itemMeta?.freeHiddenOnReceipt
                  ? scheduledRuleDiscountCents(hhRule, resolvedTilePrice.priceCents)
                  : 0;
              const displayUnitCents = Math.max(0, resolvedTilePrice.priceCents - hhDiscountCents);
              const hasHhPrice = hhDiscountCents > 0;
              const priceLabel = itemMeta?.priceAtSale
                ? 'Po vnosu'
                : itemMeta?.freeHiddenOnReceipt
                ? '0,00 €'
                : formatCents(displayUnitCents);
              const grossPriceLabel = formatCents(resolvedTilePrice.priceCents);
              const isFromPriceList =
                !itemMeta?.priceAtSale &&
                !itemMeta?.freeHiddenOnReceipt &&
                resolvedTilePrice.fromPriceList;
              const ariaName = `${item.name}, ${priceLabel}${hasHhPrice ? ` (redna cena ${grossPriceLabel})` : ''}${isFromPriceList ? ` (cenik ${activePriceList?.name})` : ''}${badgeAria}`;

              if (tileStyle === 'compact') {
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isUnavailable}
                    aria-disabled={isUnavailable}
                    aria-label={ariaName}
                    onClick={() => handleItemTileClick(item)}
                    className={`h-[104px] p-3 rounded-[10px] border text-left flex flex-col justify-between transition-all ${
                      isUnavailable
                        ? 'bg-[#F7F6F3] border-[#DEDFD8] cursor-not-allowed'
                        : 'bg-[#FFFFFF] border-[#DEDFD8] hover:border-[#3D580B] active:bg-[#EDF3E4] active:scale-[0.98]'
                    } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]`}
                    style={tileColor && !isUnavailable ? { borderTopWidth: 4, borderTopColor: tileColor } : undefined}
                  >
                    <div>
                      <span className="font-serif font-semibold text-[15px] leading-[19px] text-[#282824] line-clamp-2 block">
                        {tileLabel}
                      </span>
                      <span className="text-[11px] text-[#63635D] block mt-0.5">
                        {item.code}
                      </span>
                    </div>
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="flex items-baseline gap-1.5 tabular-nums">
                        <span
                          className={`font-bold text-[15px] ${
                            hasHhPrice || isFromPriceList ? 'text-[#3D580B]' : 'text-[#282824]'
                          }`}
                        >
                          {priceLabel}
                        </span>
                        {hasHhPrice && (
                          <span className="text-[11px] text-[#63635D] line-through">
                            {grossPriceLabel}
                          </span>
                        )}
                      </span>
                      {badgeNode}
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isUnavailable}
                  aria-disabled={isUnavailable}
                  aria-label={ariaName}
                  onClick={() => handleItemTileClick(item)}
                  className={`rounded-[10px] border text-left flex flex-col overflow-hidden transition-all ${
                    isUnavailable
                      ? 'bg-[#FFFFFF] border-[#DEDFD8] cursor-not-allowed'
                      : 'bg-[#FFFFFF] border-[#DEDFD8] hover:border-[#3D580B] active:bg-[#EDF3E4] active:scale-[0.98]'
                  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]`}
                  style={tileColor && !isUnavailable ? { borderBottomWidth: 4, borderBottomColor: tileColor } : undefined}
                >
                  <div
                    className={`w-full aspect-[3/2] ${
                      isUnavailable ? 'opacity-45 grayscale-[60%]' : ''
                    }`}
                  >
                    <DishImage
                      item={item}
                      variant="tile"
                      priority={idx < 8 ? 'high' : 'auto'}
                      sizes="(min-width: 1280px) 180px, (min-width: 768px) 200px, 48vw"
                      className="w-full h-full"
                    />
                  </div>
                  <div className="p-[10px_12px_12px] flex-1 flex flex-col justify-between w-full">
                    <span className="font-serif font-semibold text-[15px] leading-[19px] text-[#282824] line-clamp-2 min-h-[38px] block">
                      {tileLabel}
                    </span>
                    <div className="mt-1.5 flex items-center justify-between w-full gap-1">
                      <span className="flex items-baseline gap-1.5 tabular-nums">
                        <span
                          className={`font-bold text-[15px] leading-none ${
                            hasHhPrice || isFromPriceList ? 'text-[#3D580B]' : 'text-[#282824]'
                          }`}
                        >
                          {priceLabel}
                        </span>
                        {hasHhPrice && (
                          <span className="text-[11px] leading-none text-[#63635D] line-through">
                            {grossPriceLabel}
                          </span>
                        )}
                      </span>
                      {badgeNode}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT: ORDER TICKET PANEL */}
      <div
        className={`w-full md:w-[360px] lg:w-[400px] bg-[#FFFFFF] border-l border-[#DEDFD8] flex-col h-full shrink-0 ${
          mobileView === 'ticket' ? 'flex' : 'hidden md:flex'
        }`}
      >
        {/* Ticket Header */}
        <div className="p-3.5 border-b border-[#DEDFD8] flex flex-col gap-2.5 bg-[#FFFFFF] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[16px] text-[#282824] tracking-tight">
              {currentOrder.orderNumber}
            </span>

            <div className="inline-flex rounded-md border border-[#DEDFD8] p-0.5 bg-[#F7F6F3]">
              <button
                type="button"
                onClick={() => handleTypeChange('dine_in')}
                className={`h-11 px-3 rounded text-[12px] font-semibold transition-colors ${
                  currentOrder.type === 'dine_in'
                    ? 'bg-[#3D580B] text-white'
                    : 'text-[#63635D] hover:text-[#282824]'
                }`}
              >
                V lokalu
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('takeaway')}
                className={`h-11 px-3 rounded text-[12px] font-semibold transition-colors ${
                  currentOrder.type === 'takeaway'
                    ? 'bg-[#3D580B] text-white'
                    : 'text-[#63635D] hover:text-[#282824]'
                }`}
              >
                Za s seboj
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {currentOrder.type === 'dine_in' && (
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <select
                  aria-label="Izberi mizo"
                  value={currentOrder.tableNumber || ''}
                  onChange={(e) =>
                    onUpdateOrder({
                      ...currentOrder,
                      tableNumber: Number(e.target.value) || null,
                    })
                  }
                  className="h-11 min-w-0 flex-1 px-2 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[#282824] font-medium truncate"
                >
                  <option value="">Brez mize</option>
                  {tables.map((t) => {
                    const occupiedByOther =
                      t.status === 'seated' &&
                      t.currentOrderId !== currentOrder.id;
                    return (
                      <option key={t.id} value={t.number} disabled={occupiedByOther}>
                        M{t.number} · {t.capacity} os. · {t.area}
                        {occupiedByOther ? ' (zasedeno)' : ''}
                      </option>
                    );
                  })}
                </select>

                <div className="flex items-center border border-[#DEDFD8] rounded bg-[#F7F6F3] h-11 px-2 gap-1">
                  <GuestsIcon className="w-3.5 h-3.5 text-[#63635D]" />
                  <input
                    type="number"
                    aria-label="Število gostov"
                    min={1}
                    max={20}
                    value={currentOrder.guestCount}
                    onChange={(e) =>
                      onUpdateOrder({
                        ...currentOrder,
                        guestCount: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="w-10 text-center bg-transparent font-medium tabular-nums focus:outline-none"
                  />
                </div>
              </div>
            )}

            {currentOrder.type === 'dine_in' && currentOrder.guestCount > 20 && (
              <p aria-live="polite" className="text-[12px] font-medium text-[#B4462F]">
                Največ 20 gostov na naročilu.
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setCustomerSearch('');
                setIsCustomerPickerOpen(true);
              }}
              className="h-11 px-3 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[#282824] font-medium hover:bg-[#ecebe6] flex items-center gap-1.5 truncate max-w-[180px]"
            >
              <User className="w-3.5 h-3.5 text-[#63635D] shrink-0" />
              <span className="truncate">
                {currentOrder.customerName || 'Gost'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsCalculatorOpen(true)}
              title="Odpri vgrajeni kalkulator (Orderman 4.19)"
              aria-label="Kalkulator"
              className="h-11 px-3 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[#282824] font-semibold hover:bg-[#ecebe6] flex items-center gap-1.5 shrink-0"
            >
              <Calculator className="w-4 h-4 text-[#3D580B]" />
              <span className="text-[12px]">C</span>
            </button>
          </div>

          {/* Order Party Note / Sub-table description (Orderman 4.10) */}
          <div className="pt-0.5" data-party-tick={partyNoteTick}>
            <input
              type="text"
              value={getOrderPartyNote(currentOrder.id)}
              onChange={(e) => {
                setOrderPartyNote(currentOrder.id, e.target.value);
                setPartyNoteTick((t) => t + 1);
              }}
              placeholder={
                currentOrder.tableNumber
                  ? `Opomba družbe (npr. Miza ${currentOrder.tableNumber} – Mlada družina)`
                  : 'Opomba naročila / družbe (npr. Rdeča majica)'
              }
              className="w-full h-9 px-2.5 rounded border border-[#DEDFD8] bg-[#F7F6F3]/60 text-[12px] text-[#282824] placeholder:text-[#63635D]/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#3D580B]"
            />
          </div>

          {/* Course selector & Call Course bar */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="inline-flex rounded-md border border-[#DEDFD8] bg-[#F7F6F3] p-0.5" role="group" aria-label="Aktivni hod">
              {([1, 2, 3] as CourseNumber[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={activeCourse === c}
                  onClick={() => setActiveCourse(c)}
                  className={`h-8 px-2.5 rounded text-[12px] font-semibold transition-colors ${
                    activeCourse === c
                      ? 'bg-[#282824] text-white'
                      : 'text-[#63635D] hover:text-[#282824]'
                  }`}
                >
                  Hod {c}
                </button>
              ))}
            </div>

            {nextCourseToCall && (
              <button
                type="button"
                onClick={() => handleCallCourse(nextCourseToCall)}
                className="h-8 px-2.5 rounded-md border border-[#3D580B]/40 bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold hover:bg-[#dfebd0] flex items-center gap-1.5 shrink-0"
                title="Pošlji poziv kuhinji za pripravo naslednjega hoda"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Pokliči hod {nextCourseToCall}</span>
              </button>
            )}
          </div>
        </div>

        {/* Ticket Lines */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-2">
          {currentOrder.lines.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[#63635D]">
              <p className="font-medium text-[15px] text-[#282824]">Račun je prazen</p>
              <p className="text-[13px] mt-1">Dotaknite se jedi za dodajanje na račun.</p>
            </div>
          ) : (
            currentOrder.lines.map((line) => {
              const item = menuItemsMap.get(line.menuItemId);
              return (
                <div
                  key={line.id}
                  className={`p-3 rounded-lg border transition-colors ${
                    line.voided
                      ? 'bg-[#FDECEC]/40 border-[#AD3030]/20 opacity-75'
                      : line.sent
                      ? 'bg-[#F7F6F3] border-[#DEDFD8]'
                      : 'bg-[#FFFFFF] border-[#3D580B]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    {/* O4: 36x36 DishImage thumb */}
                    {item && (
                      <DishImage
                        item={item}
                        variant="thumb"
                        sizes="36px"
                        rounded="rounded-[6px]"
                        className="w-9 h-9 shrink-0"
                      />
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-bold text-[14px] text-[#282824] tabular-nums">
                          {line.quantity}x
                        </span>
                        <span
                          className={`font-semibold text-[14px] text-[#282824] leading-snug ${
                            line.voided ? 'line-through' : ''
                          }`}
                        >
                          {line.nameSnapshot}
                        </span>
                      </div>

                      {line.selectedModifiers.map((mod, i) => (
                        <span key={i} className="block text-[12px] text-[#63635D] pl-3">
                          + {mod.optionName}{' '}
                          {mod.priceDeltaCents > 0 &&
                            `(${formatCents(mod.priceDeltaCents * line.quantity)})`}
                        </span>
                      ))}

                      {line.lineNote && (
                        <span className="block text-[12px] text-[#3D580B] italic pl-3 mt-0.5">
                          "{line.lineNote}"
                        </span>
                      )}

                      {line.lineDiscountCents > 0 && !line.voided && (
                        <div className="mt-1 flex items-center justify-between gap-2 text-[12px]">
                          <span
                            className={`font-medium ${
                              line.lineDiscountType === 'comp'
                                ? 'text-[#AD3030]'
                                : 'text-[#3D580B]'
                            }`}
                          >
                            {line.lineDiscountLabel || 'Popust'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold tabular-nums ${
                                line.lineDiscountType === 'comp'
                                  ? 'text-[#AD3030]'
                                  : 'text-[#3D580B]'
                              }`}
                            >
                              {formatDiscountCents(line.lineDiscountCents)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLineDiscount(line)}
                              className="min-h-[44px] px-1 text-[11px] font-semibold text-[#63635D] hover:text-[#AD3030]"
                            >
                              Odstrani
                            </button>
                          </div>
                        </div>
                      )}

                      {line.voided && (
                        <span className="block text-[11px] text-[#AD3030] font-semibold mt-1">
                          STORNIRANO ({line.voidReason})
                        </span>
                      )}
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <span className="font-bold text-[14px] text-[#282824] block">
                        {formatCents(Math.max(0, line.lineTotalCents - line.lineDiscountCents))}
                      </span>
                      {line.lineDiscountCents > 0 && (
                        <span className="text-[11px] text-[#63635D] line-through block">
                          {formatCents(line.lineTotalCents)}
                        </span>
                      )}
                    </div>
                  </div>

                  {!line.voided && (
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#DEDFD8]/60 relative">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              line.sent ? 'bg-[#63635D]' : 'bg-[#3D580B]'
                            }`}
                          />
                          <span className={line.sent ? 'text-[#63635D]' : 'text-[#3D580B]'}>
                            {line.sent ? 'POSLANO' : 'NEPOSLANO'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCycleLineCourse(line.id)}
                          title="Tapni za menjavo hoda (1 → 2 → 3)"
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors ${
                            (line.course ?? 1) === 1
                              ? 'border-[#DEDFD8] bg-white text-[#63635D] hover:text-[#282824]'
                              : (line.course ?? 1) === 2
                              ? 'border-[#3D580B]/30 bg-[#EDF3E4] text-[#3D580B]'
                              : 'border-[#825400]/30 bg-[#FFF2D1] text-[#825400]'
                          }`}
                        >
                          Hod {line.course ?? 1}
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {!line.sent && (
                          <div className="flex items-center border border-[#DEDFD8] rounded bg-[#FFFFFF] mr-1">
                            <button
                              type="button"
                              aria-label="Zmanjšaj količino"
                              onClick={() => handleUpdateLineQuantity(line.id, -1)}
                              className="w-11 h-11 flex items-center justify-center text-[#282824] hover:bg-[#F7F6F3] font-bold"
                            >
                              -
                            </button>
                            {articleMetaMap[line.menuItemId]?.allowDecimalQty ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setDecimalQtyInput(formatQtySl(line.quantity));
                                  setDecimalQtyLine(line);
                                }}
                                title="Vnesi decimalno količino (npr. 0,5 ali 1,25)"
                                className="px-2 h-11 text-[12px] font-bold tabular-nums text-[#3D580B] underline decoration-dotted hover:bg-[#EDF3E4]"
                              >
                                {formatQtySl(line.quantity)}
                              </button>
                            ) : (
                              <span className="px-1 text-[12px] font-bold tabular-nums">
                                {formatQtySl(line.quantity)}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="Povečaj količino"
                              onClick={() => handleUpdateLineQuantity(line.id, 1)}
                              className="w-11 h-11 flex items-center justify-center text-[#282824] hover:bg-[#F7F6F3] font-bold"
                            >
                              +
                            </button>
                          </div>
                        )}

                        {!line.sent && item && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLine(line);
                              setSelectedMenuItem(item);
                            }}
                            className="h-11 px-2.5 rounded text-[12px] font-semibold text-[#63635D] hover:text-[#282824] hover:bg-[#F7F6F3]"
                          >
                            Uredi
                          </button>
                        )}

                        <button
                          type="button"
                          aria-label={`Več dejanj za ${line.nameSnapshot}`}
                          aria-expanded={openLineMenuId === line.id}
                          onClick={() =>
                            setOpenLineMenuId(openLineMenuId === line.id ? null : line.id)
                          }
                          className="w-11 h-11 rounded flex items-center justify-center text-[#63635D] hover:text-[#282824] hover:bg-[#F7F6F3]"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {openLineMenuId === line.id && (
                          <div
                            role="menu"
                            className="absolute right-0 bottom-12 z-20 w-44 rounded-lg border border-[#DEDFD8] bg-white py-1"
                            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
                          >
                            {!line.sent && item && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenLineMenuId(null);
                                  setEditingLine(line);
                                  setSelectedMenuItem(item);
                                }}
                                className="w-full h-11 px-3 text-left text-[13px] font-medium hover:bg-[#F7F6F3]"
                              >
                                Uredi
                              </button>
                            )}
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenLineMenuId(null);
                                setItemDiscKind('percent');
                                setItemDiscVal('10');
                                setItemDiscReason('');
                                setItemDiscError('');
                                setDiscountingLine(line);
                              }}
                              className="w-full h-11 px-3 text-left text-[13px] font-medium hover:bg-[#F7F6F3]"
                            >
                              Popust na postavko…
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenLineMenuId(null);
                                setCompReasonChoice(settings.compReasons[0] || 'Napaka kuhinje');
                                setCompOtherText('');
                                setCompError('');
                                setCompingLine(line);
                              }}
                              className="w-full h-11 px-3 text-left text-[13px] font-medium hover:bg-[#F7F6F3]"
                            >
                              Gratis postavka…
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenLineMenuId(null);
                                if (line.sent) {
                                  setVoidingLine(line);
                                } else {
                                  handleUpdateLineQuantity(line.id, -line.quantity);
                                }
                              }}
                              className="w-full h-11 px-3 text-left text-[13px] font-medium text-[#AD3030] hover:bg-[#FDECEC]"
                            >
                              {line.sent ? 'Storniraj…' : 'Odstrani'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Totals & Actions */}
        <div className="p-3.5 border-t border-[#DEDFD8] bg-[#F7F6F3] flex flex-col gap-3 shrink-0">
          <div>
            <label className="text-[11px] font-semibold text-[#63635D] uppercase tracking-wider block mb-1">
              Opomba za kuhinjo / alergeni
            </label>
            <input
              type="text"
              value={currentOrder.prepNote}
              onChange={(e) =>
                onUpdateOrder({ ...currentOrder, prepNote: e.target.value })
              }
              placeholder="npr. alergija na oreščke, omaka ločeno..."
              className="w-full h-11 px-2.5 rounded border border-[#DEDFD8] bg-[#FFFFFF] text-[13px]"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setIsDiscountSheetOpen(true)}
              className="h-10 px-2 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center justify-center gap-1"
            >
              <BadgePercent className="w-3.5 h-3.5 text-[#3D580B] shrink-0" />
              <span className="truncate">Popusti</span>
            </button>
            <button
              type="button"
              disabled={
                currentOrder.amountPaidCents > 0 ||
                (activeLines.length <= 1 && !activeLines.some((l) => l.quantity > 1))
              }
              onClick={() => setIsSplitModalOpen(true)}
              className="h-10 px-2 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center justify-center gap-1 disabled:opacity-40"
              title="Razdeli račun po posameznih artiklih"
            >
              <Split className="w-3.5 h-3.5 text-[#3D580B] shrink-0" />
              <span className="truncate">Razdeli</span>
            </button>
            <button
              type="button"
              disabled={activeLines.length === 0}
              onClick={() => setIsStationTicketOpen(true)}
              className="h-10 px-2 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center justify-center gap-1 disabled:opacity-40"
              title="Natisni listek za šank ali kuhinjo"
            >
              <Utensils className="w-3.5 h-3.5 text-[#3D580B] shrink-0" />
              <span className="truncate">Listek</span>
            </button>
          </div>

          <OrderTotals order={currentOrder} settings={settings} showPaymentRows />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onHoldOrder(currentOrder)}
              disabled={activeLines.length === 0}
              className="h-11 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[#282824] text-[13px] font-semibold hover:bg-[#ecebe6] flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <PauseCircle className="w-4 h-4 text-[#63635D]" />
              Zadrži osnutek
            </button>

            <button
              type="button"
              onClick={() => {
                if (currentOrder.type === 'dine_in' && currentOrder.tableNumber === null) {
                  onShowToast('Izberite mizo', 'error');
                  return;
                }
                if (!ensureSalesAllowed()) return;
                handleSendToKitchen();
              }}
              disabled={unsentCount === 0}
              title={currentOrder.type === 'dine_in' && currentOrder.tableNumber === null ? 'Izberite mizo' : ''}
              className="h-12 rounded-md bg-[#282824] text-white text-[13px] font-semibold hover:bg-black flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
              {currentOrder.type === 'dine_in' && currentOrder.tableNumber === null
                ? 'Izberite mizo'
                : unsentCount > 0
                ? `Pošlji naročilo (${unsentCount})`
                : 'Poslano'}
            </button>
          </div>

          {remainingBalanceCents === 0 && currentOrder.amountPaidCents > 0 ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onOpenReceipt(currentOrder)}
                className="h-[48px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[14px] font-semibold hover:bg-[#F7F6F3] flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Račun
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!ensureSalesAllowed()) return;
                  onCloseOrder(currentOrder);
                }}
                className="flex-1 h-[48px] rounded-md bg-[#256044] text-white text-[15px] font-semibold hover:bg-[#1f5039] flex items-center justify-center gap-2"
              >
                <CheckCircle className="w-5 h-5" />
                Zaključi in počisti
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                              if (!ensureSalesAllowed()) return;
                              const payGuard = canCloseOrder(currentOrder);
                              if (!payGuard.ok) {
                                const message = (payGuard as Extract<CloseOrderGuard, { ok: false }>).message;
                                onShowToast(message, 'error');
                                return;
                              }
                              setIsPaymentOpen(true);
                            }}
              disabled={activeLines.length === 0}
              className="h-[48px] rounded-md bg-[#3D580B] text-white text-[15px] font-semibold hover:bg-[#314609] flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>Sprejmi plačilo</span>
              <span className="tabular-nums font-bold">
                ({formatCents(remainingBalanceCents)})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Modals */}
      <ModifierDialog
        isOpen={Boolean(selectedMenuItem)}
        item={selectedMenuItem}
        editingLine={editingLine}
        hhRule={
          selectedMenuItem && !editingLine
            ? scheduledRuleForItem(discountRules, selectedMenuItem, now)
            : null
        }
        maxQuantity={
          selectedMenuItem
            ? availableToAdd(selectedMenuItem, currentOrder) +
              (editingLine ? editingLine.quantity : 0)
            : Infinity
        }
        modifierGroups={modifierGroups}
        onClose={() => {
          setSelectedMenuItem(null);
          setEditingLine(null);
        }}
        onConfirm={handleConfirmModifierDialog}
      />

      <VoidDialog
        isOpen={Boolean(voidingLine)}
        line={voidingLine}
        onClose={() => setVoidingLine(null)}
        onConfirmVoid={(_lineId, reason) => handleVoidLineConfirm(reason)}
      />

      <PaymentDialog
        isOpen={isPaymentOpen}
        order={currentOrder}
        currentShift={currentShift}
        operators={operators}
        activeOperator={activeOperator}
        settings={settings}
        onClose={() => setIsPaymentOpen(false)}
        onRecordPayment={handleRecordPayment}
        onIssueNonFiscalDocument={handleIssueNonFiscal}
        onIssuePurchaseOrder={(buyerDetails, poNumber) =>
          onIssuePurchaseOrder(currentOrder, buyerDetails, poNumber)
        }
        onOpenReceipt={onOpenReceipt}
      />

      <DiscountSheet
        open={isDiscountSheetOpen}
        order={currentOrder}
        discountRules={discountRules}
        operators={operators}
        activeOperator={activeOperator}
        onAddOrderDiscount={(od: OrderDiscount) => {
          const subtotal = currentOrder.subtotalCents;
          const existingDiscountCents = currentOrder.orderDiscounts.reduce(
            (sum, d) => sum + d.amountCents,
            0
          );
          const effectivePct =
            od.kind === 'percent' && currentOrder.orderDiscounts.length === 0
              ? od.value
              : subtotal > 0
              ? ((existingDiscountCents + od.amountCents) * 100) / subtotal
              : 100;
          const violatedLine = currentOrder.lines.find((l) => {
            if (l.voided) return false;
            const meta = articleMetaMap[l.menuItemId];
            if (meta?.freeHiddenOnReceipt) return false;
            const cap = meta?.maxDiscountPercent;
            return cap !== null && cap !== undefined && effectivePct > cap + 0.001;
          });
          if (violatedLine) {
            const cap = articleMetaMap[violatedLine.menuItemId]?.maxDiscountPercent ?? 0;
            onShowToast(
              `Popusta ni mogoče dodati: artikel »${violatedLine.nameSnapshot}« dovoljuje največ ${cap} % popusta.`,
              'error'
            );
            return;
          }
          const nowIso = new Date().toISOString();
          const prelim = recalculateOrderTotals(
            {
              ...currentOrder,
              orderDiscounts: [...currentOrder.orderDiscounts, od],
            },
            settings,
            menuItemsMap,
            discountRulesMap
          );
          const resolvedAmt =
            prelim.orderDiscounts.find((d) => d.id === od.id)?.amountCents ?? od.amountCents;
          onUpdateOrder({
            ...prelim,
            timeline: [
              ...prelim.timeline,
              {
                timestamp: nowIso,
                description: `Uporabljen ${od.name} (−${formatCents(resolvedAmt)}), razlog: ${od.reason}${od.approvedBy ? `, odobril/a ${od.approvedBy}` : ''}`,
                operatorName: activeOperator.name,
              },
            ],
          });
        }}
        onRemoveOrderDiscount={(id) => {
          recalcAndUpdate({
            ...currentOrder,
            orderDiscounts: currentOrder.orderDiscounts.filter((d) => d.id !== id),
          });
        }}
        onShowToast={onShowToast}
        onClose={() => setIsDiscountSheetOpen(false)}
      />

      {/* Customer Picker Modal */}
      <Modal
        open={isCustomerPickerOpen}
        onClose={() => setIsCustomerPickerOpen(false)}
        titleId="cust-picker-title"
        maxWidthClass="max-w-[440px]"
      >
        <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
          <h2 id="cust-picker-title" className="font-serif font-semibold text-[18px]">
            Izberi gosta
          </h2>
          <button
            type="button"
            onClick={() => setIsCustomerPickerOpen(false)}
            aria-label="Zapri izbiro gosta"
            className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-3 overflow-y-auto">
          <input
            type="text"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="Išči po imenu ali telefonu..."
            className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] text-[14px]"
          />
          <div className="divide-y divide-[#DEDFD8] border border-[#DEDFD8] rounded-lg max-h-72 overflow-y-auto">
            {currentOrder.customerId && (
              <button
                type="button"
                onClick={() => {
                  const cleanedDiscounts = currentOrder.orderDiscounts.filter(
                    (d) => !(d.ruleId || '').startsWith('customer-default-')
                  );
                  recalcAndUpdate({
                    ...currentOrder,
                    customerId: null,
                    customerName: null,
                    orderDiscounts: cleanedDiscounts,
                  });
                  setIsCustomerPickerOpen(false);
                }}
                className="w-full h-11 px-3 text-left text-[13px] font-semibold text-[#AD3030] hover:bg-[#FDECEC]"
              >
                Odstrani povezavo z gostom
              </button>
            )}
            {filteredCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  const buyerMeta = getCustomerEInvoiceMeta(c.id);
                  const baseDiscounts = currentOrder.orderDiscounts.filter(
                    (d) => !(d.ruleId || '').startsWith('customer-default-')
                  );
                  const pct = buyerMeta?.defaultDiscountPercent || 0;
                  let nextDiscounts = baseDiscounts;
                  let appliedNote = '';

                  if (pct > 0) {
                    const violated = currentOrder.lines.find((l) => {
                      if (l.voided) return false;
                      const m = articleMetaMap[l.menuItemId];
                      if (m?.freeHiddenOnReceipt) return false;
                      const cap = m?.maxDiscountPercent;
                      return cap !== null && cap !== undefined && pct > cap + 0.001;
                    });
                    if (violated) {
                      const cap = articleMetaMap[violated.menuItemId]?.maxDiscountPercent ?? 0;
                      onShowToast(
                        `Kupec ima privzeti popust ${pct} %, vendar artikel »${violated.nameSnapshot}« dovoljuje največ ${cap} %. Popust ni uporabljen.`,
                        'warning'
                      );
                    } else {
                      const amountCents = Math.round((currentOrder.subtotalCents * pct) / 100);
                      const nowIso = new Date().toISOString();
                      nextDiscounts = [
                        ...baseDiscounts,
                        {
                          id: `cust-disc-${Date.now()}`,
                          ruleId: `customer-default-${c.id}`,
                          name: `Popust kupca (${pct} %)`,
                          kind: 'percent',
                          value: pct,
                          source: 'manual',
                          couponCode: null,
                          reason: `Privzeti popust kupca ${c.name}`,
                          approvedBy: null,
                          appliedAt: nowIso,
                          amountCents,
                          note: null,
                        },
                      ];
                      appliedNote = `Uporabljen privzeti popust kupca (${pct} %).`;
                    }
                  }

                  recalcAndUpdate({
                    ...currentOrder,
                    customerId: c.id,
                    customerName: c.name,
                    orderDiscounts: nextDiscounts,
                    ...(appliedNote
                      ? {
                          timeline: [
                            ...currentOrder.timeline,
                            {
                              timestamp: new Date().toISOString(),
                              description: appliedNote,
                              operatorName: activeOperator.name,
                            },
                          ],
                        }
                      : {}),
                  });
                  if (appliedNote) {
                    onShowToast(appliedNote, 'success');
                  }
                  setIsCustomerPickerOpen(false);
                }}
                className="w-full min-h-[48px] px-3 py-2 text-left hover:bg-[#F7F6F3] flex items-center justify-between"
              >
                <div>
                  <div className="text-[14px] font-semibold text-[#282824]">{c.name}</div>
                  <div className="text-[12px] text-[#63635D]">{c.phone}</div>
                </div>
                {currentOrder.customerId === c.id && <Check className="w-4 h-4 text-[#3D580B]" />}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Item Discount Modal */}
      <Modal
        open={Boolean(discountingLine)}
        onClose={() => setDiscountingLine(null)}
        titleId="item-disc-title"
        maxWidthClass="max-w-[420px]"
      >
        <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
          <h2 id="item-disc-title" className="font-serif font-semibold text-[18px]">
            Popust: {discountingLine?.nameSnapshot}
          </h2>
          <button
            type="button"
            onClick={() => setDiscountingLine(null)}
            aria-label="Zapri popust na postavko"
            className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSaveItemDiscount} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={itemDiscKind === 'percent'}
              onClick={() => setItemDiscKind('percent')}
              className={`h-11 rounded-lg border text-[13px] font-semibold ${
                itemDiscKind === 'percent' ? 'bg-[#282824] text-white' : 'border-[#DEDFD8]'
              }`}
            >
              Odstotek (%)
            </button>
            <button
              type="button"
              aria-pressed={itemDiscKind === 'amount'}
              onClick={() => setItemDiscKind('amount')}
              className={`h-11 rounded-lg border text-[13px] font-semibold ${
                itemDiscKind === 'amount' ? 'bg-[#282824] text-white' : 'border-[#DEDFD8]'
              }`}
            >
              Fiksni € na kos
            </button>
          </div>
          {itemDiscKind === 'percent' && (
            <div className="grid grid-cols-3 gap-2">
              {['10', '20', '50'].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setItemDiscVal(pct)}
                  className="h-11 rounded-lg border border-[#DEDFD8] text-[13px] font-semibold hover:bg-[#F7F6F3]"
                >
                  {pct} %
                </button>
              ))}
            </div>
          )}
          <input
            type="number"
            step={itemDiscKind === 'percent' ? '1' : '0.50'}
            value={itemDiscVal}
            onChange={(e) => setItemDiscVal(e.target.value)}
            className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
          />
          <input
            type="text"
            maxLength={60}
            value={itemDiscReason}
            onChange={(e) => setItemDiscReason(e.target.value)}
            placeholder="npr. manjša porcija"
            className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] text-[14px]"
          />
          {itemDiscError && <p className="text-[12px] text-[#AD3030]">{itemDiscError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDiscountingLine(null)}
              className="h-11 px-4 rounded-lg border border-[#DEDFD8] text-[14px] font-semibold"
            >
              Prekliči
            </button>
            <button
              type="submit"
              className="h-11 px-5 rounded-lg bg-[#3D580B] text-white text-[14px] font-semibold"
            >
              Uporabi
            </button>
          </div>
        </form>
      </Modal>

      {/* Comp Item Modal */}
      <Modal
        open={Boolean(compingLine)}
        onClose={() => setCompingLine(null)}
        titleId="comp-item-title"
        maxWidthClass="max-w-[420px]"
      >
        <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
          <h2 id="comp-item-title" className="font-serif font-semibold text-[18px]">
            Gratis: {compingLine?.nameSnapshot}
          </h2>
          <button
            type="button"
            onClick={() => setCompingLine(null)}
            aria-label="Zapri gratis postavko"
            className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSaveComp} className="p-5 space-y-3 overflow-y-auto">
          <div className="divide-y divide-[#DEDFD8] border border-[#DEDFD8] rounded-lg">
            {[...settings.compReasons, 'Drugo'].map((r) => (
              <label
                key={r}
                className="min-h-[44px] px-3 flex items-center gap-2.5 text-[14px] cursor-pointer hover:bg-[#F7F6F3]"
              >
                <input
                  type="radio"
                  name="comp-reason"
                  checked={compReasonChoice === r}
                  onChange={() => setCompReasonChoice(r)}
                  className="accent-[#3D580B]"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>
          {compReasonChoice === 'Drugo' && (
            <input
              type="text"
              value={compOtherText}
              onChange={(e) => setCompOtherText(e.target.value)}
              placeholder="Vnesite razlog za gratis..."
              className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] text-[14px]"
            />
          )}
          <p className="text-[12px] text-[#63635D]">
            Gratis postavka odstrani celotno ceno vrstice in zahteva PIN vodje.
            {activeOperator.role === 'manager' && ` Odobreno kot ${activeOperator.name}.`}
          </p>
          {compError && <p className="text-[12px] text-[#AD3030]">{compError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCompingLine(null)}
              className="h-11 px-4 rounded-lg border border-[#DEDFD8] text-[14px] font-semibold"
            >
              Prekliči
            </button>
            <button
              type="submit"
              className="h-11 px-5 rounded-lg bg-[#AD3030] text-white text-[14px] font-semibold"
            >
              Označi kot gratis
            </button>
          </div>
        </form>
      </Modal>

      <ManagerPinDialog
        open={Boolean(pinRequest)}
        actionSummary={pinRequest?.summary || ''}
        operators={operators}
        onApprove={(mgr) => pinRequest?.onApprove(mgr)}
        onCancel={() => setPinRequest(null)}
      />

      <SplitCheckModal
        isOpen={isSplitModalOpen}
        order={currentOrder}
        onClose={() => setIsSplitModalOpen(false)}
        onConfirmSplit={(moveMap) => {
          setIsSplitModalOpen(false);
          onSplitOrder(currentOrder, moveMap);
        }}
      />

      <StationTicketModal
        isOpen={isStationTicketOpen}
        order={currentOrder}
        settings={settings}
        onClose={() => setIsStationTicketOpen(false)}
      />

      {/* Open Price Modal (priceAtSale - e.g. Gift Voucher custom amount) */}
      <Modal
        open={Boolean(openPriceItem)}
        onClose={() => setOpenPriceItem(null)}
        titleId="open-price-title"
        maxWidthClass="max-w-[360px]"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!openPriceItem) return;
            const priceCheck = validateOpenPrice(openPriceInput);
                        if (!priceCheck.ok) {
                          onShowToast(priceCheck.error ?? 'Neveljavna cena.', 'error');
                          return;
                        }
                        const cents = priceCheck.cents;
            const nextLines = [
              ...currentOrder.lines,
              buildNewLine(openPriceItem, 1, [], cents, ''),
            ];
            recalcAndUpdate({ ...currentOrder, lines: nextLines });
            setOpenPriceItem(null);
            onShowToast(`Dodano: ${openPriceItem.name} (${formatCents(cents)})`, 'success');
          }}
          className="p-5 space-y-4 text-[13px]"
        >
          <h3 id="open-price-title" className="font-semibold text-[16px] text-[#282824]">
            Vnesite ceno: {openPriceItem?.name}
          </h3>
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={openPriceInput}
            onChange={(e) => setOpenPriceInput(e.target.value)}
            placeholder="npr. 25,00"
            className="h-12 px-3 w-full rounded-lg border border-[#DEDFD8] text-[20px] font-bold tabular-nums text-right"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenPriceItem(null)}
              className="h-10 px-4 rounded-lg border border-[#DEDFD8]"
            >
              Prekliči
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-lg bg-[#3D580B] text-white font-semibold"
            >
              Dodaj na račun
            </button>
          </div>
        </form>
      </Modal>

      {/* Decimal Quantity Modal (allowDecimalQty - e.g. fish by kg, 0.5 portion) */}
      <Modal
        open={Boolean(decimalQtyLine)}
        onClose={() => setDecimalQtyLine(null)}
        titleId="decimal-qty-title"
        maxWidthClass="max-w-[360px]"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!decimalQtyLine) return;
            const val = Number.parseFloat(decimalQtyInput.replace(',', '.'));
            if (!Number.isFinite(val) || val <= 0) {
              onShowToast('Vnesite veljavno količino večjo od 0.', 'error');
              return;
            }
            const rounded = Math.round(val * 1000) / 1000;
            const nextLines = currentOrder.lines.map((l) =>
              l.id === decimalQtyLine.id
                ? {
                    ...l,
                    quantity: rounded,
                    lineTotalCents: Math.round(l.unitPriceCentsSnapshot * rounded),
                  }
                : l
            );
            recalcAndUpdate({ ...currentOrder, lines: nextLines });
            setDecimalQtyLine(null);
          }}
          className="p-5 space-y-4 text-[13px]"
        >
          <h3 id="decimal-qty-title" className="font-semibold text-[16px] text-[#282824]">
            Decimalna količina: {decimalQtyLine?.nameSnapshot}
          </h3>
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={decimalQtyInput}
            onChange={(e) => setDecimalQtyInput(e.target.value)}
            placeholder="npr. 0,5 ali 1,25"
            className="h-12 px-3 w-full rounded-lg border border-[#DEDFD8] text-[20px] font-bold tabular-nums text-right"
          />
          <div className="flex flex-wrap gap-1.5">
            {['0,25', '0,5', '0,75', '1,5'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDecimalQtyInput(preset)}
                className="h-8 px-3 rounded border border-[#DEDFD8] bg-[#F7F6F3] font-semibold tabular-nums hover:bg-[#EAE9E3]"
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDecimalQtyLine(null)}
              className="h-10 px-4 rounded-lg border border-[#DEDFD8]"
            >
              Prekliči
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-lg bg-[#3D580B] text-white font-semibold"
            >
              Shrani količino
            </button>
          </div>
        </form>
      </Modal>

      <QuickCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        orderTotalCents={currentOrder.totalDueCents}
      />
    </div>
  );
}
