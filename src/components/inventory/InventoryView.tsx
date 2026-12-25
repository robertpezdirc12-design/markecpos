import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  ClipboardCopy,
  ClipboardList,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  MoreHorizontal,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import {
  Category,
  DeliveryNote,
  DeliveryNoteDraftInput,
  MenuItem,
  StockChange,
  StockLogEntry,
  StockReason,
} from '../../types';
import { initialMenuItems } from '../../demoData';
import {
  StockScope,
  formatStockQty,
  isDrinkMenuItem,
  roundStockQty,
  stockStatus,
} from '../../lib/stock';
import { stationMeta } from '../../lib/stations';
import { formatCents } from '../../lib/totals';
import { pluralArticles } from '../../lib/plural';
import { dateKey, formatClock } from '../../lib/time';
import {
  exportDeliveryNotesCSV,
  exportStockLogCSV,
  exportStockSnapshotCSV,
} from '../../storage';
import { DishImage } from '../DishImage';
import { Modal } from '../Modal';
import { DeliveryNoteDialog } from './DeliveryNoteDialog';
import { DeliveryNotePreviewModal } from './DeliveryNotePreviewModal';
import { NormativesSection } from './NormativesSection';
import { OfficeStockSection } from './OfficeStockSection';
import { StockDialog, StockDialogMode } from './StockDialog';

type InventoryTab = 'stock' | 'deliveries' | 'orders' | 'norms' | 'office' | 'ledger';

interface InventoryViewProps {
  menuItems: MenuItem[];
  categories?: Category[];
  stockLog: StockLogEntry[];
  deliveryNotes: DeliveryNote[];
  cloudStatus: 'local' | 'syncing' | 'synced' | 'error';
  onApplyStockChanges: (changes: StockChange[]) => void;
  onReceiveDeliveryNote: (draft: DeliveryNoteDraftInput) => DeliveryNote | null;
  onSaveMenuItem: (item: MenuItem) => void;
  onImportCatalogDefaults?: () => {
    addedCategories: number;
    addedGroups: number;
    addedItems: number;
  };
  onShowToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const REASON_LABELS: Record<StockReason, string> = {
  sale: 'Prodaja',
  restock: 'Dobava / Dopolnitev',
  count: 'Inventura',
  waste: 'Odpadek / Kalo',
  opening: 'Začetno stanje',
  auto_86: 'Samodejno razprodano',
  back_in_stock: 'Ponovno na zalogi',
};

const SCOPE_META: Record<StockScope, { label: string; bulkLabel: string; fillLabel: string }> = {
  drinks: {
    label: 'Pijača (Šank)',
    bulkLabel: 'Inventura pijače',
    fillLabel: 'Dopolni pijačo do cilja',
  },
  food: {
    label: 'Hrana (Kuhinja)',
    bulkLabel: 'Inventura hrane',
    fillLabel: 'Dopolni hrano do cilja',
  },
  all: {
    label: 'Vse skupaj',
    bulkLabel: 'Inventura zaloge',
    fillLabel: 'Dopolni vse do cilja',
  },
};

export function InventoryView({
  menuItems,
  categories,
  stockLog,
  deliveryNotes,
  cloudStatus,
  onApplyStockChanges,
  onReceiveDeliveryNote,
  onSaveMenuItem,
  onImportCatalogDefaults,
  onShowToast,
}: InventoryViewProps) {
  const [activeTab, setActiveTab] = useState<InventoryTab>('stock');
  const [scope, setScope] = useState<StockScope>('drinks');
  const [filter, setFilter] = useState<'all' | 'low' | 'out' | 'below_par' | 'untracked'>('all');
  const [search, setSearch] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [dialogState, setDialogState] = useState<{
    open: boolean;
    mode: StockDialogMode;
    item: MenuItem | null;
  }>({ open: false, mode: 'restock', item: null });
  const [fillParOpen, setFillParOpen] = useState(false);

  const [deliveryNoteOpen, setDeliveryNoteOpen] = useState(false);
  const [prefillDnLines, setPrefillDnLines] = useState<Array<{ menuItemId: string; qty: number }> | null>(null);
  const [prefillDnSupplier, setPrefillDnSupplier] = useState('');
  const [previewNote, setPreviewNote] = useState<DeliveryNote | null>(null);
  const [dnSearch, setDnSearch] = useState('');

  const [poSupplier, setPoSupplier] = useState('');
  const [poQtys, setPoQtys] = useState<Record<string, number>>({});

  const [ledgerReasonFilter, setLedgerReasonFilter] = useState<'all' | StockReason>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [logLimit, setLogLimit] = useState(60);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 50;

  const todayKey = dateKey(new Date());

  const categoryNameMap = useMemo(
    () => new Map((categories || []).map((c) => [c.id, c.name])),
    [categories]
  );

  const menuItemMap = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );

  const activeItems = useMemo(
    () => menuItems.filter((m) => !m.archived),
    [menuItems]
  );

  const missingCatalogItemsCount = useMemo(() => {
    const existingIds = new Set(menuItems.map((m) => m.id));
    const existingNames = new Set(menuItems.map((m) => m.name.trim().toLowerCase()));
    return initialMenuItems.filter(
      (m) => !existingIds.has(m.id) && !existingNames.has(m.name.trim().toLowerCase())
    ).length;
  }, [menuItems]);

  const lastCostByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of deliveryNotes) {
      for (const l of note.lines) {
        if (l.unitCostCents !== null && l.unitCostCents > 0 && !map.has(l.menuItemId)) {
          map.set(l.menuItemId, l.unitCostCents);
        }
      }
    }
    return map;
  }, [deliveryNotes]);

  const scopeCounts = useMemo(() => {
    let drinksTracked = 0;
    let drinksLowOut = 0;
    let foodTracked = 0;
    let foodLowOut = 0;

    for (const m of activeItems) {
      if (!m.trackStock) continue;
      const st = stockStatus(m);
      const isDrink = isDrinkMenuItem(m, categories);
      if (isDrink) {
        drinksTracked++;
        if (st === 'low' || st === 'out') drinksLowOut++;
      } else {
        foodTracked++;
        if (st === 'low' || st === 'out') foodLowOut++;
      }
    }

    return {
      drinksTracked,
      drinksLowOut,
      foodTracked,
      foodLowOut,
      allTracked: drinksTracked + foodTracked,
    };
  }, [activeItems, categories]);

  const scopedItems = useMemo(() => {
    if (scope === 'all') return activeItems;
    return activeItems.filter((m) => {
      const isDrink = isDrinkMenuItem(m, categories);
      return scope === 'drinks' ? isDrink : !isDrink;
    });
  }, [activeItems, scope, categories]);

  const scopedTrackedItems = useMemo(
    () => scopedItems.filter((m) => m.trackStock),
    [scopedItems]
  );

  const scopedStockLog = useMemo(() => {
    if (scope === 'all') return stockLog;
    return stockLog.filter((entry) => {
      const item = menuItemMap.get(entry.menuItemId);
      if (!item) return true;
      const isDrink = isDrinkMenuItem(item, categories);
      return scope === 'drinks' ? isDrink : !isDrink;
    });
  }, [stockLog, scope, menuItemMap, categories]);

  const scopedDeliveryNotes = useMemo(() => {
    const q = dnSearch.trim().toLowerCase();
    return deliveryNotes.filter((note) => {
      if (scope !== 'all' && note.scope !== 'all' && note.scope !== scope) {
        return false;
      }
      if (q) {
        const lineMatch = note.lines.some(
          (l) => l.itemName.toLowerCase().includes(q) || l.itemCode.toLowerCase().includes(q)
        );
        if (
          !note.docNumber.toLowerCase().includes(q) &&
          !note.supplier.toLowerCase().includes(q) &&
          !lineMatch
        ) {
          return false;
        }
      }
      return true;
    });
  }, [deliveryNotes, scope, dnSearch]);

  const deliverySummary = useMemo(() => {
    let totalCostCents = 0;
    let totalLines = 0;
    for (const n of scopedDeliveryNotes) {
      totalCostCents += n.totalCostCents || 0;
      totalLines += n.lineCount || n.lines.length;
    }
    const latest = scopedDeliveryNotes[0];
    return {
      count: scopedDeliveryNotes.length,
      totalCostCents,
      totalLines,
      latestSupplier: latest ? latest.supplier : '—',
      latestDate: latest ? latest.docDate : '',
    };
  }, [scopedDeliveryNotes]);

  const summary = useMemo(() => {
    let low = 0;
    let out = 0;
    let belowPar = 0;
    let estimatedValueCents = 0;
    for (const it of scopedTrackedItems) {
      const st = stockStatus(it);
      if (st === 'low') low++;
      if (st === 'out') out++;
      if (it.stockOnHand < it.parLevel) belowPar++;
      const cost = lastCostByItemId.get(it.id);
      if (cost !== undefined && it.stockOnHand > 0) {
        estimatedValueCents += Math.round(cost * it.stockOnHand);
      }
    }
    const unitsSoldToday = roundStockQty(
      scopedStockLog
        .filter((l) => l.reason === 'sale' && dateKey(new Date(l.timestamp)) === todayKey)
        .reduce((s, l) => s + Math.abs(l.change), 0)
    );
    return {
      tracked: scopedTrackedItems.length,
      low,
      out,
      unitsSoldToday,
      belowPar,
      estimatedValueCents,
    };
  }, [scopedTrackedItems, scopedStockLog, todayKey, lastCostByItemId]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedItems.filter((m) => {
      if (q && !m.name.toLowerCase().includes(q) && !m.code.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'untracked') return !m.trackStock;
      if (!m.trackStock) return false;
      const st = stockStatus(m);
      if (filter === 'low') return st === 'low';
      if (filter === 'out') return st === 'out';
      if (filter === 'below_par') return m.stockOnHand < m.parLevel;
      return true;
    });

    const rank = (m: MenuItem) => {
      const st = stockStatus(m);
      if (st === 'out') return 0;
      if (st === 'low') return 1;
      if (m.stockOnHand < m.parLevel) return 2;
      return 3;
    };

    return list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
      }, [scopedItems, filter, search]);

      const stockTotalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
      const stockPagedItems = useMemo(
        () => filteredItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
        [filteredItems, currentPage]
      );
      const stockStart = filteredItems.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
      const stockEnd = Math.min(currentPage * PAGE_SIZE, filteredItems.length);

      useEffect(() => {
        setCurrentPage(1);
      }, [search, filter, scope]);

      useEffect(() => {
        if (currentPage > stockTotalPages) setCurrentPage(stockTotalPages);
      }, [currentPage, stockTotalPages]);

  const itemsToFill = useMemo(
    () =>
      scopedTrackedItems
        .filter((it) => it.stockOnHand < it.parLevel)
        .map((it) => ({ item: it, add: roundStockQty(it.parLevel - it.stockOnHand) })),
    [scopedTrackedItems]
  );

  const poActiveLines = useMemo(
    () =>
      itemsToFill
        .map(({ item, add }) => ({
          item,
          qty: roundStockQty(poQtys[item.id] ?? add),
        }))
        .filter((line) => line.qty > 0),
    [itemsToFill, poQtys]
  );

  const recipeLinkedCount = useMemo(
    () =>
      scopedItems.filter(
        (m) => Array.isArray(m.recipeIngredients) && m.recipeIngredients.length > 0
      ).length,
    [scopedItems]
  );

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return scopedStockLog.filter((entry) => {
      if (ledgerReasonFilter !== 'all' && entry.reason !== ledgerReasonFilter) return false;
      if (q) {
        if (
          !entry.itemName.toLowerCase().includes(q) &&
          !entry.note.toLowerCase().includes(q) &&
          !entry.operatorName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [scopedStockLog, ledgerReasonFilter, ledgerSearch]);

  const handleFillToPar = () => {
    const changes: StockChange[] = itemsToFill.map(({ item, add }) => ({
      menuItemId: item.id,
      change: add,
      reason: 'restock',
      note:
        scope === 'all'
          ? 'Dopolnjeno do ciljne zaloge'
          : `Dopolnjeno do cilja (${SCOPE_META[scope].label})`,
    }));
    onApplyStockChanges(changes);
    setFillParOpen(false);
    onShowToast(`Dopolnjeno ${changes.length} ${pluralArticles(changes.length)} do ciljne zaloge.`, 'success');
  };

  const handleCopyPoText = async () => {
    if (poActiveLines.length === 0) return;
    const todayStr = new Date().toLocaleDateString('sl-SI');
    const header = `NAROČILNICA (${SCOPE_META[scope].label}) · ${todayStr}${
      poSupplier.trim() ? `\nDobavitelj: ${poSupplier.trim()}` : ''
    }`;
    const body = poActiveLines
      .map(
        ({ item, qty }) =>
          `- ${item.name} (${item.code}): ${formatStockQty(qty, item.stockUnit || 'kos')}`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n\n${body}`);
      onShowToast(`Naročilnica (${poActiveLines.length} postavk) kopirana v odložišče.`, 'success');
    } catch {
      onShowToast('Kopiranje ni uspelo — uporabite izvoz CSV.', 'warning');
    }
  };

  const handleExportPoCsv = () => {
    if (poActiveLines.length === 0) return;
    const rows = [
      ['Šifra', 'Artikel', 'Trenutna zaloga', 'Cilj', 'Za naročilo', 'Enota'].join(';'),
      ...poActiveLines.map(({ item, qty }) =>
        [
          item.code,
          `"${item.name.replace(/"/g, '""')}"`,
          String(item.stockOnHand).replace('.', ','),
          String(item.parLevel).replace('.', ','),
          String(qty).replace('.', ','),
          item.stockUnit || 'kos',
        ].join(';')
      ),
    ];
    const blob = new Blob([`\uFEFF${rows.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `narocilnica-${scope}-${dateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast('Naročilnica izvožena v CSV datoteko.', 'success');
  };

  const formatLogTime = (iso: string) => {
    const d = new Date(iso);
    if (dateKey(d) === todayKey) return formatClock(d);
    return `${d.toLocaleDateString('sl-SI', { month: 'short', day: 'numeric' })}, ${formatClock(d)}`;
  };

  const currentScopeMeta = SCOPE_META[scope];

  const openBlankDeliveryNote = () => {
    setPrefillDnLines(null);
    setPrefillDnSupplier('');
    setDeliveryNoteOpen(true);
  };

  const openPoAsDeliveryNote = () => {
    setPrefillDnLines(
      poActiveLines.map(({ item, qty }) => ({
        menuItemId: item.id,
        qty,
      }))
    );
    setPrefillDnSupplier(poSupplier);
    setDeliveryNoteOpen(true);
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="pb-4 border-b border-[#DEDFD8] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1
            id="view-title"
            tabIndex={-1}
            className="font-serif font-semibold text-[24px] leading-tight text-[#282824] focus:outline-none"
          >
            Zaloga, dobavnice in nabava
          </h1>
          <p className="mt-1 text-[13px] text-[#63635D]">
            Prevzem dobavnic → Šank &amp; kuhinja → Samodejni normativi → Inventura → Izvoz za računovodstvo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openBlankDeliveryNote}
            className="h-11 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            + Vnos dobavnice
          </button>
          <button
            type="button"
            onClick={() => setDialogState({ open: true, mode: 'bulk_count', item: null })}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] whitespace-nowrap shrink-0"
          >
            {currentScopeMeta.bulkLabel}
          </button>
          <button
            type="button"
            disabled={itemsToFill.length === 0}
            onClick={() => setFillParOpen(true)}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {currentScopeMeta.fillLabel}
          </button>
        </div>
      </div>

      {onImportCatalogDefaults && missingCatalogItemsCount > 0 && (
        <div className="mt-4 rounded-lg border border-[#3D580B]/30 bg-[#EDF3E4] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-[13px] text-[#282824]">
            <strong className="font-semibold text-[#3D580B]">
              Na voljo je {missingCatalogItemsCount} {pluralArticles(missingCatalogItemsCount)} in surovin:
            </strong>{' '}
            celoten slovenski in hrvaški katalog pijač, hrane ter normativov še ni uvožen v ta oblačni delovni prostor.
          </div>
          <button
            type="button"
            onClick={() => {
              const res = onImportCatalogDefaults();
              onShowToast(
                `Dodanih ${res.addedItems} ${pluralArticles(res.addedItems)} in surovin brez prepisovanja obstoječih.`,
                'success'
              );
            }}
            className="h-10 px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            Uvozi vseh {missingCatalogItemsCount} {pluralArticles(missingCatalogItemsCount)}
          </button>
        </div>
      )}

      {/* Primary Inventory Cockpit Tabs */}
      <div className="mt-4 flex items-center gap-1.5 p-1 bg-[#EAE9E3] rounded-lg overflow-x-auto">
        {(
          [
            { id: 'stock', label: 'Stanje zaloge', count: scopeCounts.allTracked, icon: Package },
            { id: 'deliveries', label: 'Dobavnice & Nabava', count: deliveryNotes.length, icon: FileText },
            { id: 'orders', label: 'Naročilnice', count: itemsToFill.length, icon: ShoppingBag },
            { id: 'norms', label: 'Normativi & Surovine', count: recipeLinkedCount, icon: BookOpen },
            { id: 'office', label: 'Odpisi & inventura', count: scopedTrackedItems.length, icon: ClipboardCheck },
            { id: 'ledger', label: 'Dnevnik & Izvoz', count: stockLog.length, icon: ClipboardList },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setOpenMenuId(null);
              }}
              className={`h-10 px-3.5 rounded-md text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-[#282824]'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              <span className="text-[11px] font-medium text-[#63635D] tabular-nums">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Scope Switcher: Pijača / Hrana / Vse */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={scope === 'drinks'}
          onClick={() => {
            setScope('drinks');
            setOpenMenuId(null);
          }}
          className={`h-10 px-3.5 rounded-lg border text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            scope === 'drinks'
              ? 'bg-[#3D580B] border-[#3D580B] text-white'
              : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
          }`}
        >
          <Wine className="w-4 h-4" />
          <span>Pijača (Šank)</span>
          <span className={`text-[12px] tabular-nums ${scope === 'drinks' ? 'text-white/85' : 'text-[#63635D]'}`}>
            · {scopeCounts.drinksTracked}
            {scopeCounts.drinksLowOut > 0 ? ` · ${scopeCounts.drinksLowOut} opoz.` : ''}
          </span>
        </button>

        <button
          type="button"
          aria-pressed={scope === 'food'}
          onClick={() => {
            setScope('food');
            setOpenMenuId(null);
          }}
          className={`h-10 px-3.5 rounded-lg border text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            scope === 'food'
              ? 'bg-[#3D580B] border-[#3D580B] text-white'
              : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
          }`}
        >
          <UtensilsCrossed className="w-4 h-4" />
          <span>Hrana (Kuhinja)</span>
          <span className={`text-[12px] tabular-nums ${scope === 'food' ? 'text-white/85' : 'text-[#63635D]'}`}>
            · {scopeCounts.foodTracked}
            {scopeCounts.foodLowOut > 0 ? ` · ${scopeCounts.foodLowOut} opoz.` : ''}
          </span>
        </button>

        <button
          type="button"
          aria-pressed={scope === 'all'}
          onClick={() => {
            setScope('all');
            setOpenMenuId(null);
          }}
          className={`h-10 px-3.5 rounded-lg border text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            scope === 'all'
              ? 'bg-[#282824] border-[#282824] text-white'
              : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Vse skupaj</span>
          <span className={`text-[12px] tabular-nums ${scope === 'all' ? 'text-white/85' : 'text-[#63635D]'}`}>
            · {scopeCounts.allTracked}
          </span>
        </button>
      </div>

      {/* ================= TAB 1: STANJE ZALOGE ================= */}
      {activeTab === 'stock' && (
        <>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">
                Sledeni ({scope === 'drinks' ? 'Šank' : scope === 'food' ? 'Kuhinja' : 'Skupaj'})
              </div>
              <div className="mt-1 font-bold text-[22px] text-[#282824] tabular-nums">{summary.tracked}</div>
            </div>
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Nizka zaloga</div>
              <div className="mt-1 font-bold text-[22px] text-[#825400] tabular-nums">{summary.low}</div>
            </div>
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Razprodano</div>
              <div className="mt-1 font-bold text-[22px] text-[#AD3030] tabular-nums">{summary.out}</div>
            </div>
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Prodano danes</div>
              <div className="mt-1 font-bold text-[22px] text-[#282824] tabular-nums">{summary.unitsSoldToday}</div>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Pod ciljem</div>
              <div className="mt-1 font-bold text-[22px] text-[#282824] tabular-nums">{summary.belowPar}</div>
            </div>
          </div>

          <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: 'Vsi sledeni' },
                  { id: 'low', label: 'Nizka zaloga' },
                  { id: 'out', label: 'Razprodano' },
                  { id: 'below_par', label: 'Pod ciljem' },
                  { id: 'untracked', label: 'Brez sledenja' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={filter === chip.id}
                  onClick={() => setFilter(chip.id)}
                  className={`h-10 px-3.5 rounded-lg border text-[13px] font-semibold shrink-0 whitespace-nowrap ${
                    filter === chip.id
                      ? 'bg-[#282824] border-[#282824] text-white'
                      : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  aria-label="Išči artikle na zalogi"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    scope === 'drinks'
                      ? 'Išči pijače...'
                      : scope === 'food'
                      ? 'Išči hrano...'
                      : 'Išči artikle...'
                  }
                  className="w-full h-10 pl-9 pr-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[14px]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  exportStockSnapshotCSV(scopedItems, categories || [], lastCostByItemId);
                  onShowToast('Stanje zaloge izvoženo v CSV.', 'success');
                }}
                className="h-10 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                CSV
              </button>
            </div>
          </div>

          <div className="mt-3 bg-white border border-[#DEDFD8] rounded-[10px] overflow-hidden shrink-0">
                      {filteredItems.length === 0 ? (
                        <p className="p-8 text-center text-[14px] text-[#63635D]">
                          Noben artikel v sklopu &ldquo;{currentScopeMeta.label}&rdquo; ne ustreza temu filtru.
                        </p>
                      ) : (
                        <>
                          <div className="md:hidden p-2 space-y-2">
                            {stockPagedItems.map((it) => {
                              const st = stockStatus(it);
                              const sMeta = stationMeta(it.station);
                              const isDrink = isDrinkMenuItem(it, categories);
                              const catName = categoryNameMap.get(it.category);
                              const statusLabel = !it.trackStock
                                ? 'Brez sledenja'
                                : st === 'out'
                                  ? 'Razprodano'
                                  : !it.available
                                    ? 'Ročno razprodano'
                                    : st === 'low'
                                      ? 'Nizka zaloga'
                                      : st === 'below_par'
                                        ? 'Pod ciljem'
                                        : 'Na zalogi';
                              return (
                                <article key={it.id} className="rounded-lg border border-[#DEDFD8] bg-white p-3">
                                  <div className="flex items-start gap-3">
                                    <DishImage
                                      item={it}
                                      variant="thumb"
                                      sizes="60px"
                                      rounded="rounded-[4px]"
                                      className="w-12 h-9 shrink-0"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="font-serif font-semibold text-[14px] leading-tight text-[#282824] truncate">
                                        {it.name}
                                      </div>
                                      <div className="text-[11px] text-[#63635D] truncate">
                                        {it.code} · {sMeta.label}
                                        {catName ? ` · ${catName}` : ''}
                                        {isDrink ? ' · Pijača' : ' · Hrana'}
                                      </div>
                                    </div>
                                    <div className="shrink-0 text-right">
                                      <div
                                        className={`font-bold tabular-nums ${
                                          st === 'out'
                                            ? 'text-[#AD3030]'
                                            : st === 'low'
                                              ? 'text-[#825400]'
                                              : 'text-[#282824]'
                                        }`}
                                      >
                                        {it.trackStock ? formatStockQty(it.stockOnHand, it.stockUnit) : '—'}
                                      </div>
                                      <div className="text-[11px] text-[#63635D]">
                                        cilj{' '}
                                        {it.trackStock ? formatStockQty(it.parLevel, it.stockUnit) : '—'}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="mt-2 flex items-center justify-between gap-2">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                        st === 'out'
                                          ? 'bg-[#FDECEC] text-[#AD3030]'
                                          : st === 'low'
                                            ? 'bg-[#FFF2D1] text-[#825400]'
                                            : 'bg-[#F7F6F3] text-[#282824]'
                                      }`}
                                    >
                                      {statusLabel}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setDialogState({ open: true, mode: 'restock', item: it })}
                                      className="h-9 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824]"
                                    >
                                      Dopolni
                                    </button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                          <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[780px]">
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                  <tr>
                    <th className="sticky left-0 z-10 bg-[#F7F6F3] py-3 px-4">Artikel</th>
                    <th className="py-3 px-3">Skladišče / Postaja</th>
                    <th className="py-3 px-3 text-right">Na zalogi</th>
                    <th className="py-3 px-3 text-right">Cilj</th>
                    <th className="py-3 px-3">Raven</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Dejanja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8] text-[14px]">
                  {stockPagedItems.map((it) => {
                    const st = stockStatus(it);
                    const sMeta = stationMeta(it.station);
                    const isDrink = isDrinkMenuItem(it, categories);
                    const catName = categoryNameMap.get(it.category);
                    const ratio = it.parLevel > 0 ? Math.min(1, it.stockOnHand / it.parLevel) : 0;
                    const barColor =
                                          st === 'out'
                                            ? 'bg-[#AD3030]'
                                            : st === 'low'
                                            ? 'bg-[#825400]'
                                            : st === 'below_par'
                                            ? 'bg-[#B45309]'
                                            : 'bg-[#3D580B]';

                    return (
                      <tr key={it.id} className="hover:bg-[#F7F6F3]/70">
                        <td className="sticky left-0 bg-white py-3 px-4">
                          <div className="flex items-center gap-3">
                            <DishImage
                              item={it}
                              variant="thumb"
                              sizes="60px"
                              rounded="rounded-[4px]"
                              className="w-[60px] h-[40px] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-serif font-semibold text-[15px] text-[#282824]">
                                {it.name}
                              </div>
                              <div className="text-[12px] text-[#63635D]">
                                {it.code}
                                {catName ? ` · ${catName}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-[13px] text-[#63635D]">
                          <span>{isDrink ? 'Pijača' : 'Hrana'}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{sMeta.label}</span>
                          {it.category === 'stock_raw' && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-medium text-[#282824]">Surovina</span>
                            </>
                          )}
                        </td>

                        <td
                          className={`py-3 px-3 text-right font-bold text-[19px] tabular-nums ${
                            st === 'out'
                              ? 'text-[#AD3030]'
                              : st === 'low'
                              ? 'text-[#825400]'
                              : 'text-[#282824]'
                          }`}
                        >
                          {it.trackStock ? formatStockQty(it.stockOnHand, it.stockUnit) : '—'}
                        </td>

                        <td className="py-3 px-3 text-right text-[14px] text-[#63635D] tabular-nums">
                          {it.trackStock ? formatStockQty(it.parLevel, it.stockUnit) : '—'}
                        </td>

                        <td className="py-3 px-3">
                          {it.trackStock ? (
                            <div className="w-[120px] h-2 rounded-[4px] bg-[#DEDFD8] overflow-hidden">
                              <div
                                className={`h-full rounded-[4px] ${barColor}`}
                                style={{ width: `${Math.round(ratio * 100)}%` }}
                              />
                              <span className="sr-only">
                                {it.stockOnHand} od {it.parLevel}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[12px] text-[#63635D]">Brez sledenja</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-[13px] font-semibold">
                          {!it.trackStock ? (
                            <span className="text-[#63635D] font-normal">Brez sledenja</span>
                          ) : st === 'out' ? (
                            <span className="text-[#AD3030]">
                              Razprodano{it.autoEightySixed ? ' · sam.' : ''}
                            </span>
                          ) : !it.available ? (
                            <span className="text-[#AD3030]">Ročno razprodano</span>
                          ) : st === 'low' ? (
                                                      <span className="text-[#825400]">Nizka zaloga</span>
                                                    ) : st === 'below_par' ? (
                                                      <span className="text-[#B45309]">Pod ciljem</span>
                                                    ) : (
                                                      <span className="text-[#256044]">Na zalogi</span>
                                                    )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {!it.trackStock ? (
                            <button
                              type="button"
                              onClick={() => {
                                const defaultUnit = it.stockUnit || (isDrink ? 'stekl.' : 'kos');
                                onSaveMenuItem({
                                  ...it,
                                  trackStock: true,
                                  stockOnHand: isDrink ? 24 : 12,
                                  parLevel: isDrink ? 48 : 16,
                                  lowStockAt: isDrink ? 6 : 4,
                                  stockUnit: defaultUnit,
                                  autoEightySixed: false,
                                });
                                onShowToast(`Začeto sledenje za ${it.name}.`, 'info');
                              }}
                              className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] whitespace-nowrap"
                            >
                              Začni sledenje
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setDialogState({ open: true, mode: 'restock', item: it })
                                }
                                className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
                              >
                                Dopolni
                              </button>
                              <button
                                type="button"
                                aria-label={`Več dejanj za ${it.name}`}
                                aria-expanded={openMenuId === it.id}
                                onClick={() =>
                                  setOpenMenuId(openMenuId === it.id ? null : it.id)
                                }
                                className="w-10 h-10 rounded-lg border border-[#DEDFD8] bg-white flex items-center justify-center text-[#282824] hover:bg-[#F7F6F3]"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {openMenuId === it.id && (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-11 z-20 w-44 rounded-lg border border-[#DEDFD8] bg-white py-1 text-left"
                                  style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setDialogState({ open: true, mode: 'count', item: it });
                                    }}
                                    className="w-full h-10 px-3 text-[13px] font-medium text-[#282824] hover:bg-[#F7F6F3] text-left"
                                  >
                                    Nastavi stanje
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setDialogState({ open: true, mode: 'waste', item: it });
                                    }}
                                    className="w-full h-10 px-3 text-[13px] font-medium text-[#AD3030] hover:bg-[#FDECEC] text-left"
                                  >
                                    Zabeleži odpadek
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onSaveMenuItem({
                                        ...it,
                                        trackStock: false,
                                        autoEightySixed: false,
                                      });
                                      onShowToast(`Ustavljeno sledenje za ${it.name}.`, 'info');
                                    }}
                                    className="w-full h-10 px-3 text-[13px] font-medium text-[#63635D] hover:bg-[#F7F6F3] text-left"
                                  >
                                    Ustavi sledenje
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
                                      </div>
                                      {filteredItems.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 py-2 border-t border-[#DEDFD8] bg-white">
                            <div className="text-[12px] text-[#63635D]">
                              Prikazano {stockStart}–{stockEnd} od {filteredItems.length}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={currentPage === 1}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className="h-9 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Prejšnja
                              </button>
                              <span className="min-w-[64px] text-center text-[12px] font-semibold tabular-nums text-[#282824]">
                                {currentPage}/{stockTotalPages}
                              </span>
                              <button
                                type="button"
                                disabled={currentPage >= stockTotalPages}
                                onClick={() => setCurrentPage((p) => Math.min(stockTotalPages, p + 1))}
                                className="h-9 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Naslednja
                              </button>
                            </div>
                          </div>
                        )}
                                              </>
                                            )}
                                          </div>
                                                </>
                                              )}

                                                {/* ================= TAB 2: DOBAVNICE & NABAVA ================= */}
      {activeTab === 'deliveries' && (
        <div className="mt-4 space-y-4">
          <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[13px] text-[#282824]">
              <strong className="font-semibold">Arhiv prevzemnic in nabave</strong>
              <span className="text-[#63635D]">
                {' '}
                · Vse knjižene dobavnice se trajno shranjujejo{' '}
                {cloudStatus === 'synced' || cloudStatus === 'syncing'
                  ? 'v vašem oblačnem računu (Firestore) in lokalno na napravi'
                  : 'lokalno na tej napravi (za sinhronizacijo med napravami se prijavite v Oblak)'}
                .
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={scopedDeliveryNotes.length === 0}
                onClick={() => {
                  exportDeliveryNotesCSV(scopedDeliveryNotes);
                  onShowToast('Arhiv dobavnic izvožen v CSV.', 'success');
                }}
                className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Izvozi dobavnice (CSV)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Prejetih dobavnic</div>
              <div className="mt-1 font-bold text-[22px] text-[#282824] tabular-nums">
                {deliverySummary.count}
              </div>
            </div>
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Skupna nabavna vrednost</div>
              <div className="mt-1 font-bold text-[22px] text-[#3D580B] tabular-nums">
                {formatCents(deliverySummary.totalCostCents)}
              </div>
            </div>
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Prejetih postavk</div>
              <div className="mt-1 font-bold text-[22px] text-[#282824] tabular-nums">
                {deliverySummary.totalLines}
              </div>
            </div>
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-3.5">
              <div className="text-[12px] font-medium text-[#63635D]">Zadnja dobava</div>
              <div className="mt-1 font-semibold text-[15px] text-[#282824] truncate">
                {deliverySummary.latestSupplier}
              </div>
              {deliverySummary.latestDate && (
                <div className="text-[12px] text-[#63635D] tabular-nums">{deliverySummary.latestDate}</div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dnSearch}
                onChange={(e) => setDnSearch(e.target.value)}
                placeholder="Išči po številki dobavnice, dobavitelju ali artiklu..."
                className="w-full h-10 pl-9 pr-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
              />
            </div>
            <button
              type="button"
              onClick={openBlankDeliveryNote}
              className="h-10 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
            >
              <FileText className="w-4 h-4" />
              + Nova dobavnica
            </button>
          </div>

          <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-x-auto">
            {scopedDeliveryNotes.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-[14px] text-[#63635D]">
                  V tem sklopu še ni shranjenih dobavnic.
                </p>
                <button
                  type="button"
                  onClick={openBlankDeliveryNote}
                  className="h-10 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609]"
                >
                  Knjiži prvo dobavnico
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                  <tr>
                    <th className="py-3 px-4">Št. dobavnice</th>
                    <th className="py-3 px-3">Datum</th>
                    <th className="py-3 px-3">Dobavitelj</th>
                    <th className="py-3 px-3">Sklop</th>
                    <th className="py-3 px-3 text-right">Postavk</th>
                    <th className="py-3 px-3 text-right">Nabavna vrednost</th>
                    <th className="py-3 px-3">Prevzel</th>
                    <th className="py-3 px-4 text-right">Dokument</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
                  {scopedDeliveryNotes.map((dn) => (
                    <tr key={dn.id} className="hover:bg-[#F7F6F3]/60">
                      <td className="py-3 px-4 font-semibold text-[#282824] tabular-nums">
                        {dn.docNumber}
                      </td>
                      <td className="py-3 px-3 text-[#63635D] tabular-nums">{dn.docDate}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#282824]">{dn.supplier}</div>
                        {dn.note && <div className="text-[11px] text-[#63635D] truncate max-w-[260px]">{dn.note}</div>}
                      </td>
                      <td className="py-3 px-3 text-[#63635D]">
                        {dn.scope === 'drinks'
                          ? 'Šank (Pijača)'
                          : dn.scope === 'food'
                          ? 'Kuhinja (Hrana)'
                          : 'Skupaj'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#282824]">
                        {dn.lineCount}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#282824]">
                        {dn.totalCostCents > 0 ? formatCents(dn.totalCostCents) : '—'}
                      </td>
                      <td className="py-3 px-3 text-[#63635D]">{dn.operatorName}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewNote(dn)}
                          className="h-9 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3] inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Odpri prevzemnico
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: NAROČILNICE ================= */}
      {activeTab === 'orders' && (
        <div className="mt-4 space-y-4">
          <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="flex-1 max-w-md">
              <label htmlFor="po-tab-supplier" className="block text-[12px] font-semibold text-[#282824] mb-1">
                Dobavitelj za naročilnico ({currentScopeMeta.label})
              </label>
              <input
                id="po-tab-supplier"
                type="text"
                value={poSupplier}
                onChange={(e) => setPoSupplier(e.target.value)}
                placeholder="npr. Roto, Velpro, Mercator C&C, Meso Kamnik..."
                className="w-full h-10 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={poActiveLines.length === 0}
                onClick={handleExportPoCsv}
                className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Izvozi CSV
              </button>
              <button
                type="button"
                disabled={poActiveLines.length === 0}
                onClick={handleCopyPoText}
                className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ClipboardCopy className="w-4 h-4" />
                Kopiraj za SMS / E-pošto
              </button>
              <button
                type="button"
                disabled={poActiveLines.length === 0}
                onClick={openPoAsDeliveryNote}
                className="h-10 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                Prejmi kot dobavnico →
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-x-auto">
            {itemsToFill.length === 0 ? (
              <p className="p-8 text-center text-[14px] text-[#63635D]">
                Vsi sledeni artikli v sklopu &ldquo;{currentScopeMeta.label}&rdquo; so trenutno na ali nad ciljno zalogo.
              </p>
            ) : (
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                  <tr>
                    <th className="py-3 px-4">Artikel / Surovina</th>
                    <th className="py-3 px-3 text-right">Na zalogi</th>
                    <th className="py-3 px-3 text-right">Cilj</th>
                    <th className="py-3 px-3 text-right">Zadnja nab. cena</th>
                    <th className="py-3 px-4 text-right">Količina za naročilo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
                  {itemsToFill.map(({ item, add }) => {
                    const qty = poQtys[item.id] ?? add;
                    const unit = item.stockUnit || 'kos';
                    const lastCost = lastCostByItemId.get(item.id);
                    return (
                      <tr key={item.id} className="hover:bg-[#F7F6F3]/60">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#282824]">{item.name}</div>
                          <div className="text-[11px] text-[#63635D]">{item.code}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-[#825400] tabular-nums">
                          {formatStockQty(item.stockOnHand, unit)}
                        </td>
                        <td className="py-3 px-3 text-right text-[#63635D] tabular-nums">
                          {formatStockQty(item.parLevel, unit)}
                        </td>
                        <td className="py-3 px-3 text-right text-[#63635D] tabular-nums">
                          {lastCost !== undefined ? formatCents(lastCost) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`Količina naročila za ${item.name}`}
                              value={qty}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value));
                                setPoQtys((prev) => ({ ...prev, [item.id]: val }));
                              }}
                              className="w-24 h-9 px-2 rounded border border-[#DEDFD8] text-right font-semibold text-[13px] tabular-nums"
                            />
                            <span className="text-[12px] text-[#63635D] min-w-[34px] text-left">
                              {unit}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: NORMATIVI & SUROVINE ================= */}
      {activeTab === 'norms' && (
        <NormativesSection
          scope={scope}
          allItems={activeItems}
          categories={categories}
          onQuickRestock={(item) => setDialogState({ open: true, mode: 'restock', item })}
        />
      )}

      {/* ================= TAB 4B: ODPISI & INVENTURNI LISTI ================= */}
      {activeTab === 'office' && (
        <OfficeStockSection
          scope={scope}
          scopedItems={scopedItems}
          lastCostByItemId={lastCostByItemId}
          onApplyStockChanges={onApplyStockChanges}
          onShowToast={onShowToast}
        />
      )}

      {/* ================= TAB 5: DNEVNIK & IZVOZ ================= */}
      {activeTab === 'ledger' && (
        <div className="mt-4 space-y-4">
          {/* Center za izvoz */}
          <div className="bg-white border border-[#DEDFD8] rounded-[10px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-sans font-semibold text-[15px] text-[#282824] flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#3D580B]" />
                Izvoz podatkov za računovodstvo in pregled (CSV / Excel)
              </h2>
              <p className="text-[12px] text-[#63635D] mt-0.5">
                Vse tabele uporabljajo podpičje (;) in UTF-8 zapis za takojšnje odpiranje v Excelu ali uvoz v računovodski program.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  exportStockSnapshotCSV(scopedItems, categories || [], lastCostByItemId);
                  onShowToast('Izvoženo trenutno stanje zaloge.', 'success');
                }}
                className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Stanje zaloge (CSV)
              </button>
              <button
                type="button"
                disabled={scopedDeliveryNotes.length === 0}
                onClick={() => {
                  exportDeliveryNotesCSV(scopedDeliveryNotes);
                  onShowToast('Izvozene vse dobavnice.', 'success');
                }}
                className="h-10 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Dobavnice (CSV)
              </button>
              <button
                type="button"
                disabled={filteredLedger.length === 0}
                onClick={() => {
                  exportStockLogCSV(filteredLedger);
                  onShowToast('Izvožen dnevnik gibanj zaloge.', 'success');
                }}
                className="h-10 px-3.5 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Dnevnik gibanj (CSV)
              </button>
            </div>
          </div>

          {/* Filtri dnevnika */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: 'Vsi vpisi' },
                  { id: 'restock', label: 'Dobave / Prevzemi' },
                  { id: 'sale', label: 'Prodaja & Normativi' },
                  { id: 'count', label: 'Inventure' },
                  { id: 'waste', label: 'Odpadek / Kalo' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setLedgerReasonFilter(chip.id)}
                  className={`h-9 px-3 rounded-lg border text-[12px] font-semibold shrink-0 whitespace-nowrap ${
                    ledgerReasonFilter === chip.id
                      ? 'bg-[#282824] border-[#282824] text-white'
                      : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Išči artikel, dobavnico ali operaterja..."
                className="w-full h-10 pl-9 pr-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-hidden">
            <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
              <h3 className="font-sans font-semibold text-[15px] text-[#282824]">
                Dnevnik gibanj zaloge · {currentScopeMeta.label}
              </h3>
              <span className="text-[12px] text-[#63635D] tabular-nums">
                Prikazano {Math.min(logLimit, filteredLedger.length)} od {filteredLedger.length}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                  <tr>
                    <th className="py-2.5 px-4">Čas</th>
                    <th className="py-2.5 px-3">Artikel</th>
                    <th className="py-2.5 px-3 text-right">Sprememba</th>
                    <th className="py-2.5 px-3">Razlog</th>
                    <th className="py-2.5 px-3 text-right">Stanje</th>
                    <th className="py-2.5 px-3">Dokument / Opomba</th>
                    <th className="py-2.5 px-4">Operater</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#63635D]">
                        V tem filtru ni zabeleženih gibanj zaloge.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.slice(0, logLimit).map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 px-4 text-[#63635D] tabular-nums whitespace-nowrap">
                          {formatLogTime(entry.timestamp)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#282824]">{entry.itemName}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                            entry.change > 0
                              ? 'text-[#256044]'
                              : entry.change < 0
                              ? 'text-[#282824]'
                              : 'text-[#63635D]'
                          }`}
                        >
                          {entry.change > 0
                            ? `+${entry.change}`
                            : entry.change < 0
                            ? `−${Math.abs(entry.change)}`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#282824]">{REASON_LABELS[entry.reason]}</td>
                        <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-[#282824]">
                          {entry.balanceAfter}
                        </td>
                        <td className="py-2.5 px-3 text-[#63635D]">{entry.note}</td>
                        <td className="py-2.5 px-4 text-[#63635D]">{entry.operatorName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {filteredLedger.length > logLimit && (
              <div className="p-3 border-t border-[#DEDFD8] text-center">
                <button
                  type="button"
                  onClick={() => setLogLimit((l) => l + 60)}
                  className="h-10 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
                >
                  Prikaži še 60
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* StockDialog */}
      <StockDialog
        open={dialogState.open}
        mode={dialogState.mode}
        item={dialogState.item}
        trackedItems={scopedTrackedItems}
        scopeLabel={currentScopeMeta.label}
        onApply={(changes, msg) => {
          onApplyStockChanges(changes);
          setDialogState((s) => ({ ...s, open: false }));
          onShowToast(msg, 'success');
        }}
        onClose={() => setDialogState((s) => ({ ...s, open: false }))}
      />

      {/* Fill all to par confirm Modal */}
      <Modal
        open={fillParOpen}
        onClose={() => setFillParOpen(false)}
        titleId="fill-par-title"
        maxWidthClass="max-w-[460px]"
      >
        <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
          <h2 id="fill-par-title" className="font-serif font-semibold text-[20px] text-[#282824]">
            {currentScopeMeta.fillLabel}
          </h2>
          <button
            type="button"
            onClick={() => setFillParOpen(false)}
            aria-label="Zapri okno dopolnitve"
            className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D] hover:bg-[#F7F6F3]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-3">
          <p className="text-[13px] text-[#63635D]">
            Dopolnili boste {itemsToFill.length} {pluralArticles(itemsToFill.length)} ({currentScopeMeta.label}) na ciljno raven zaloge:
          </p>
          <ul className="divide-y divide-[#DEDFD8] border border-[#DEDFD8] rounded-lg">
            {itemsToFill.map(({ item, add }) => (
              <li key={item.id} className="px-3 py-2 flex items-center justify-between text-[13px]">
                <span className="font-medium text-[#282824]">{item.name}</span>
                <span className="font-semibold text-[#256044] tabular-nums">
                  +{formatStockQty(add, item.stockUnit)} (na {formatStockQty(item.parLevel, item.stockUnit)})
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-4 border-t border-[#DEDFD8] flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setFillParOpen(false)}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[14px] font-semibold"
          >
            Prekliči
          </button>
          <button
            type="button"
            onClick={handleFillToPar}
            className="h-11 px-5 rounded-lg bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
          >
            {currentScopeMeta.fillLabel}
          </button>
        </div>
      </Modal>

      {/* DeliveryNoteDialog */}
      <DeliveryNoteDialog
        open={deliveryNoteOpen}
        scope={scope}
        allItems={activeItems}
        categories={categories}
        prefillLines={prefillDnLines}
        prefillSupplier={prefillDnSupplier}
        onSubmitDeliveryNote={(draft) => {
          const saved = onReceiveDeliveryNote(draft);
          setDeliveryNoteOpen(false);
          if (saved) {
            setActiveTab('deliveries');
            onShowToast(
              `Dobavnica ${saved.docNumber} (${saved.supplier}) shranjena: ${saved.lineCount} postavk.`,
              'success'
            );
          }
        }}
        onClose={() => setDeliveryNoteOpen(false)}
      />

      {/* DeliveryNotePreviewModal */}
      <DeliveryNotePreviewModal
        note={previewNote}
        onClose={() => setPreviewNote(null)}
      />
    </div>
  );
}
