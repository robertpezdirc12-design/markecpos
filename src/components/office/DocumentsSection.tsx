import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FilePlus2,
  FileText,
  Layers,
  Plus,
  Printer,
  Trash2,
  Wallet,
} from 'lucide-react';
import { MenuItem, Order, RestaurantSettings } from '../../types';
import { formatCents, formatPercentSl, parseDecimalSl, parseEurToCents } from '../../lib/totals';
import { pluralDays, pluralDeliveryNotes } from '../../lib/plural';
import { dateKey, formatDateKeySl } from '../../lib/time';
import { nextAnnualDocNumber } from '../../lib/receiptNumber';
import { formatDateTime } from '../../storage';
import { EInvoicePackageModal } from './EInvoicePackageModal';
import {
  QuoteDocument,
  QuoteLine,
  loadQuotes,
  saveQuotes,
} from '../../lib/officeStore';

interface ReceivablesTabProps {
  orders: Order[];
  onSettleOrder: (order: Order, method: 'cash' | 'card_demo') => void;
  onOpenReceipt: (order: Order) => void;
}

export function ReceivablesTab({
  orders,
  onSettleOrder,
  onOpenReceipt,
}: ReceivablesTabProps) {
  const [settleId, setSettleId] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<'cash' | 'card_demo'>('card_demo');

  const openReceivables = useMemo(() => {
    return orders
      .filter((o) => {
        if (o.serviceStatus === 'canceled' || o.documentType === 'credit_note') return false;
        if (o.settlementKind === 'internal_consumption' || o.settlementKind === 'representation') {
          return false;
        }
        const due = (o.totalDueCents || 0) - (o.amountPaidCents || 0);
        return (
          o.paymentStatus === 'unpaid' ||
          o.paymentStatus === 'partially_paid' ||
          (o.settlementKind === 'delivery_note' && due > 0)
        ) && (o.serviceStatus === 'closed' || o.serviceStatus === 'served' || o.settlementKind === 'delivery_note');
      })
      .sort((a, b) => (a.openedAt || '').localeCompare(b.openedAt || ''));
  }, [orders]);

  const totalOwedCents = useMemo(
    () =>
      openReceivables.reduce(
        (s, o) => s + Math.max(0, (o.totalDueCents || 0) - (o.amountPaidCents || 0)),
        0
      ),
    [openReceivables]
  );

  const overdueCount = useMemo(() => {
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    return openReceivables.filter((o) => Date.parse(o.openedAt) < cutoff).length;
  }, [openReceivables]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D]">
            Odprte terjatve
          </div>
          <div className="text-[20px] font-bold text-[#282824] tabular-nums mt-0.5">
            {openReceivables.length}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D]">
            Skupaj za plačilo
          </div>
          <div className="text-[20px] font-bold text-[#825400] tabular-nums mt-0.5">
            {formatCents(totalOwedCents)}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D]">
            Starejše od 14 dni
          </div>
          <div className={`text-[20px] font-bold tabular-nums mt-0.5 ${overdueCount > 0 ? 'text-[#AD3030]' : 'text-[#256044]'}`}>
            {overdueCount}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-x-auto">
        <table className="w-full text-[13px] text-left border-collapse">
          <thead>
            <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[11px] uppercase tracking-wider text-[#63635D]">
              <th className="p-3">Datum</th>
              <th className="p-3">Dokument</th>
              <th className="p-3">Kupec / Podjetje</th>
              <th className="p-3">Vrsta</th>
              <th className="p-3 text-right">Odprto</th>
              <th className="p-3 text-right">Dejanja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DEDFD8]">
            {openReceivables.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#63635D]">
                  Trenutno ni odprtih ali neplačanih terjatev.
                </td>
              </tr>
            ) : (
              openReceivables.map((o) => {
                const due = Math.max(0, (o.totalDueCents || 0) - (o.amountPaidCents || 0));
                const openedMs = Date.parse(o.openedAt);
                const daysOld = Number.isFinite(openedMs)
                  ? Math.max(0, Math.floor((Date.now() - openedMs) / 86400000))
                  : 0;
                return (
                  <tr key={o.id} className="hover:bg-[#F7F6F3]">
                    <td className="p-3 tabular-nums">
                      <div>{formatDateTime(o.closedAt || o.openedAt)}</div>
                      <div className={`text-[11px] ${daysOld > 14 ? 'text-[#AD3030] font-semibold' : 'text-[#63635D]'}`}>
                        Starost: {daysOld} {pluralDays(daysOld)}
                      </div>
                    </td>
                    <td className="p-3 font-mono font-semibold">
                      {o.fiscalReceiptNumber || o.orderNumber}
                      {o.purchaseOrderNumber && (
                        <div className="text-[11px] text-[#63635D] font-sans font-normal">
                          Nar.: {o.purchaseOrderNumber}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-[#282824]">
                        {o.buyerCompanyName || o.customerName || 'Brez naziva'}
                      </div>
                      {o.buyerTaxId && <div className="text-[11px] text-[#63635D] font-mono">{o.buyerTaxId}</div>}
                    </td>
                    <td className="p-3 text-[#63635D]">
                      {o.settlementKind === 'delivery_note' ? 'Dobavnica' : 'Račun (odprt)'}
                    </td>
                    <td className="p-3 text-right tabular-nums font-bold text-[#825400]">
                      {formatCents(due)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {settleId === o.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            value={settleMethod}
                            onChange={(e) => setSettleMethod(e.target.value as 'cash' | 'card_demo')}
                            aria-label="Način plačila terjatve"
                            className="h-[30px] px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                          >
                            <option value="card_demo">Kartica / TRR</option>
                            <option value="cash">Gotovina</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              onSettleOrder(o, settleMethod);
                              setSettleId(null);
                            }}
                            className="h-[30px] px-2.5 rounded bg-[#3D580B] text-white text-[12px] font-semibold"
                          >
                            Potrdi
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettleId(null)}
                            className="h-[30px] px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                          >
                            Prekliči
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(o)}
                            className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] hover:bg-[#F7F6F3] mr-1.5"
                          >
                            Predogled
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettleId(o.id)}
                            className="h-[32px] px-3 rounded bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            Zabeleži plačilo
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ConsolidatedBillingTabProps {
  orders: Order[];
  menuItems?: MenuItem[];
  settings: RestaurantSettings;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function ConsolidatedBillingTab({
  orders,
  menuItems,
  settings,
  onShowToast,
}: ConsolidatedBillingTabProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [eInvoiceModalOpen, setEInvoiceModalOpen] = useState(false);

  useEffect(() => {
    if (!printPreviewOpen || eInvoiceModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPrintPreviewOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [printPreviewOpen, eInvoiceModalOpen]);

  const deliveryOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.settlementKind === 'delivery_note' &&
          o.serviceStatus !== 'canceled' &&
          o.documentType !== 'credit_note'
      ),
    [orders]
  );

  const selectedOrders = useMemo(
    () => deliveryOrders.filter((o) => selectedIds.includes(o.id)),
    [deliveryOrders, selectedIds]
  );

  const totalSelectedCents = selectedOrders.reduce((s, o) => s + (o.totalDueCents || 0), 0);
  const taxReducedCents = selectedOrders.reduce((s, o) => s + (o.taxReducedCents || 0), 0);
  const taxStandardCents = selectedOrders.reduce((s, o) => s + (o.taxStandardCents || 0), 0);
  const taxReducedBaseCents = selectedOrders.reduce((s, o) => s + (o.taxReducedBaseCents || 0), 0);
  const taxStandardBaseCents = selectedOrders.reduce((s, o) => s + (o.taxStandardBaseCents || 0), 0);

  const uniqueCustomerIds = Array.from(
    new Set(selectedOrders.map((o) => o.customerId).filter(Boolean))
  );

  const consolidatedOrder: Order | null = useMemo(() => {
    if (selectedOrders.length === 0) return null;
    const first = selectedOrders[0];
    const now = new Date();
    const nowIso = now.toISOString();
    const docNum = `ZB-${dateKey(now).replace(/-/g, '')}-${selectedOrders.length}`;
    const refList = selectedOrders.map((o) => o.orderNumber).join(', ');
    const combinedLines = selectedOrders.flatMap((o) =>
      o.lines
        .filter((l) => !l.voided)
        .map((l) => ({
          ...l,
          id: `${o.id}-${l.id}`,
          lineNote: l.lineNote
            ? `${l.lineNote} (dob. ${o.orderNumber})`
            : `Dobavnica ${o.orderNumber}`,
        }))
    );
    const subtotalCents = combinedLines.reduce((s, l) => s + l.lineTotalCents, 0);
    const lineDiscCents = combinedLines.reduce((s, l) => s + l.lineDiscountCents, 0);
    return {
      ...first,
      id: `consolidated-${docNum}`,
      orderNumber: docNum,
      fiscalReceiptNumber: docNum,
      openedAt: nowIso,
      closedAt: nowIso,
      purchaseOrderNumber: `Dobavnice: ${refList}`,
      recipientNote: `Zbirni račun za dobavnice: ${refList}`,
      lines: combinedLines,
      orderDiscounts: [],
      subtotalCents,
      discountCents: lineDiscCents,
      taxReducedBaseCents,
      taxReducedCents,
      taxStandardBaseCents,
      taxStandardCents,
      taxCents: taxReducedCents + taxStandardCents,
      totalDueCents: totalSelectedCents,
      amountPaidCents: 0,
      serviceStatus: 'closed',
      paymentStatus: 'unpaid',
      documentType: 'invoice',
    };
  }, [
    selectedOrders,
    taxReducedBaseCents,
    taxReducedCents,
    taxStandardBaseCents,
    taxStandardCents,
    totalSelectedCents,
  ]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleOpenConsolidatedEInvoice = () => {
    if (selectedOrders.length === 0) return;
    if (uniqueCustomerIds.length > 1) {
      onShowToast(
        'Izbrane dobavnice pripadajo različnim strankam — preverite kupca na zbirnem eRačunu.',
        'warning'
      );
    }
    setEInvoiceModalOpen(true);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="p-4 rounded-lg bg-white border border-[#DEDFD8] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[14px] font-bold text-[#282824] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#3D580B]" />
            Zbirni račun iz nefakturiranih dobavnic
          </div>
          <p className="text-[12px] text-[#63635D]">
            Izberite dobavnice iste stranke in pripravite zbirni račun s seštevkom DDV ter seznamom referenc.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={selectedOrders.length === 0}
            onClick={handleOpenConsolidatedEInvoice}
            className="h-[38px] px-4 rounded-md border border-[#3D580B] bg-[#EDF3E4] text-[#3D580B] text-[13px] font-semibold hover:bg-[#dfe9cf] disabled:opacity-40 flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            Pripravi eRačun paket
          </button>
          <button
            type="button"
            disabled={selectedOrders.length === 0}
            onClick={() => {
              if (selectedOrders.length === 0) return;
              setPrintPreviewOpen(true);
              onShowToast(`Pripravljen zbirni izpis (${selectedOrders.length} ${pluralDeliveryNotes(selectedOrders.length)}).`, 'success');
            }}
            className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-40 flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Zbirni račun ({selectedOrders.length} · {formatCents(totalSelectedCents)})
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-x-auto">
        <table className="w-full text-[13px] text-left border-collapse">
          <thead>
            <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[11px] uppercase tracking-wider text-[#63635D]">
              <th className="p-3 w-10">Izbor</th>
              <th className="p-3">Datum</th>
              <th className="p-3">Št. dobavnice</th>
              <th className="p-3">Kupec / Prejemnik</th>
              <th className="p-3 text-right">Znesek</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DEDFD8]">
            {deliveryOrders.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#63635D]">
                  Ni nefakturiranih dobavnic. Pri plačilu na blagajni izberite vrsto zaključka »Dobavnica«.
                </td>
              </tr>
            ) : (
              deliveryOrders.map((o) => (
                <tr key={o.id} className="hover:bg-[#F7F6F3] cursor-pointer" onClick={() => toggleId(o.id)}>
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(o.id)}
                      onChange={() => {}}
                      aria-label={`Izberi dobavnico ${o.orderNumber}`}
                      className="w-4 h-4 accent-[#3D580B]"
                    />
                  </td>
                  <td className="p-3 tabular-nums">{formatDateTime(o.closedAt || o.openedAt)}</td>
                  <td className="p-3 font-mono font-semibold">{o.orderNumber}</td>
                  <td className="p-3">
                    {o.buyerCompanyName || o.customerName || o.recipientNote || '—'}
                  </td>
                  <td className="p-3 text-right tabular-nums font-semibold">
                    {formatCents(o.totalDueCents)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {printPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintPreviewOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="consolidated-preview-title"
            className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex justify-between items-center no-print">
              <h3 id="consolidated-preview-title" className="font-bold text-[16px]">Predogled zbirnega računa</h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPrintPreviewOpen(false);
                    handleOpenConsolidatedEInvoice();
                  }}
                  className="h-[34px] px-3 rounded border border-[#3D580B] bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  eRačun paket
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-[34px] px-3 rounded bg-[#3D580B] text-white text-[12px] font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Natisni / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="h-[34px] px-3 rounded border border-[#DEDFD8] bg-white text-[12px]"
                >
                  Zapri
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-[13px]">
              <div className="flex justify-between pb-3 border-b border-[#282824]">
                <div>
                  <div className="text-[18px] font-bold">{settings.name}</div>
                  <div className="text-[#63635D]">{settings.address}</div>
                  <div className="text-[#63635D]">DŠ: {settings.receiptTaxId || '—'}</div>
                </div>
                <div className="text-right">
                  <div className="text-[15px] font-bold">ZBIRNI RAČUN (OSNUTEK)</div>
                  <div className="text-[#63635D]">Datum: {new Date().toLocaleDateString('sl-SI')}</div>
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase text-[#63635D]">Vključene dobavnice</div>
                <table className="w-full border border-[#DEDFD8] text-[12px] mt-1 border-collapse">
                  <thead>
                    <tr className="bg-[#F7F6F3] text-left">
                      <th className="p-2 border border-[#DEDFD8]">Dobavnica</th>
                      <th className="p-2 border border-[#DEDFD8]">Datum</th>
                      <th className="p-2 border border-[#DEDFD8]">Kupec</th>
                      <th className="p-2 border border-[#DEDFD8] text-right">Znesek</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="p-2 border border-[#DEDFD8] font-mono">{o.orderNumber}</td>
                        <td className="p-2 border border-[#DEDFD8] tabular-nums">
                          {(() => {
                            const raw = o.closedAt || o.openedAt;
                            const ms = Date.parse(raw);
                            return Number.isFinite(ms) ? formatDateKeySl(dateKey(new Date(ms))) : '—';
                          })()}
                        </td>
                        <td className="p-2 border border-[#DEDFD8]">{o.buyerCompanyName || o.customerName || '—'}</td>
                        <td className="p-2 border border-[#DEDFD8] text-right tabular-nums">{formatCents(o.totalDueCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col items-end space-y-1 text-[13px] pt-2 tabular-nums">
                <div>DDV 9,5 % / 5 %: <strong>{formatCents(taxReducedCents)}</strong></div>
                <div>DDV 22 % / 25 %: <strong>{formatCents(taxStandardCents)}</strong></div>
                <div className="text-[16px] font-bold text-[#3D580B] pt-1 border-t border-[#DEDFD8]">
                  Skupaj za plačilo: {formatCents(totalSelectedCents)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <EInvoicePackageModal
        isOpen={eInvoiceModalOpen}
        order={consolidatedOrder}
        settings={settings}
        menuItems={menuItems}
        onClose={() => setEInvoiceModalOpen(false)}
        onShowToast={onShowToast}
      />
    </div>
  );
}

interface QuotesTabProps {
  settings: RestaurantSettings;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function QuotesTab({ settings, onShowToast }: QuotesTabProps) {
  const [quotes, setQuotes] = useState<QuoteDocument[]>(() => loadQuotes());
  const [showCreate, setShowCreate] = useState(false);
  const [previewQuote, setPreviewQuote] = useState<QuoteDocument | null>(null);

  useEffect(() => {
    if (!previewQuote) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPreviewQuote(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [previewQuote]);

  const [kind, setKind] = useState<'quote' | 'advance'>('quote');
  const [customerName, setCustomerName] = useState('');
  const [customerTaxId, setCustomerTaxId] = useState('');
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400000);
    return dateKey(d);
  });
  const [lineName, setLineName] = useState('');
  const [lineQty, setLineQty] = useState('1');
  const [linePrice, setLinePrice] = useState('');
  const [lineTax, setLineTax] = useState('9.5');
  const [draftLines, setDraftLines] = useState<QuoteLine[]>([]);
  const [note, setNote] = useState('');

  const persist = (next: QuoteDocument[]) => {
    setQuotes(next);
    saveQuotes(next);
  };

  const addDraftLine = () => {
    const priceCents = parseEurToCents(linePrice);
    const parsedQty = parseDecimalSl(lineQty);
    const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    if (!lineName.trim() || !Number.isFinite(priceCents) || priceCents <= 0) {
      onShowToast('Vnesite opis postavke in veljavno ceno.', 'error');
      return;
    }
    const parsedTax = parseDecimalSl(lineTax);
    setDraftLines((prev) => [
      ...prev,
      {
        id: `ql-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: lineName.trim(),
        qty,
        unitPriceCents: priceCents,
        taxRate: Number.isFinite(parsedTax) && parsedTax >= 0 ? parsedTax : 9.5,
      },
    ]);
    setLineName('');
    setLineQty('1');
    setLinePrice('');
  };

  const saveNewQuote = () => {
    if (!customerName.trim() || draftLines.length === 0) {
      onShowToast('Vnesite kupca in vsaj eno postavko.', 'error');
      return;
    }
    const prefix = kind === 'quote' ? 'PR' : 'AV';
    const docNum = nextAnnualDocNumber(
      prefix,
      new Date().getFullYear(),
      quotes.map((q) => q.docNumber)
    );
    const q: QuoteDocument = {
      id: `qt-${Date.now()}`,
      docNumber: docNum,
      kind,
      customerName: customerName.trim(),
      customerTaxId: customerTaxId.trim(),
      customerAddress: '',
      issuedAt: dateKey(new Date()),
      validUntil,
      status: 'open',
      lines: draftLines,
      note: note.trim(),
    };
    persist([q, ...quotes]);
    setDraftLines([]);
    setCustomerName('');
    setCustomerTaxId('');
    setNote('');
    setShowCreate(false);
    onShowToast(
      kind === 'quote' ? `Predračun ${docNum} ustvarjen.` : `Avansni račun ${docNum} ustvarjen.`,
      'success'
    );
  };

  const totalOf = (q: QuoteDocument) =>
    q.lines.reduce((s, l) => s + Math.round(l.qty * l.unitPriceCents), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between items-center gap-3">
        <div className="text-[13px] text-[#63635D]">
          Predračuni za dogodke/skupine in avansni računi za predplačila (Advantik 3.6–3.7).
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
        >
          <FilePlus2 className="w-4 h-4" />
          Nov predračun / avans
        </button>
      </div>

      {showCreate && (
        <div className="p-5 rounded-lg bg-white border border-[#DEDFD8] space-y-4 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'quote' | 'advance')}
              aria-label="Tip dokumenta"
              className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white font-medium"
            >
              <option value="quote">Predračun (PR)</option>
              <option value="advance">Avansni račun (AV)</option>
            </select>
            <input
              placeholder="Kupec / podjetje *"
              aria-label="Kupec ali podjetje"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="h-[38px] px-3 rounded border border-[#DEDFD8]"
            />
            <input
              placeholder="DŠ kupca"
              aria-label="Davčna številka kupca"
              value={customerTaxId}
              onChange={(e) => setCustomerTaxId(e.target.value)}
              className="h-[38px] px-3 rounded border border-[#DEDFD8] font-mono"
            />
            <input
              type="date"
              aria-label="Velja do"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="h-[38px] px-3 rounded border border-[#DEDFD8]"
            />
          </div>

          <div className="flex flex-wrap gap-2 items-center bg-[#F7F6F3] p-3 rounded border border-[#DEDFD8]">
            <input
              placeholder="Opis postavke (npr. Pogostitev za 20 oseb)"
              aria-label="Opis postavke"
              value={lineName}
              onChange={(e) => setLineName(e.target.value)}
              className="h-[36px] px-3 rounded border border-[#DEDFD8] bg-white flex-1 min-w-[200px]"
            />
            <input
              placeholder="Kol."
              aria-label="Količina"
              value={lineQty}
              onChange={(e) => setLineQty(e.target.value)}
              className="h-[36px] px-2 w-16 rounded border border-[#DEDFD8] bg-white tabular-nums"
            />
            <input
              placeholder="Cena (€)"
              aria-label="Cena v evrih"
              value={linePrice}
              onChange={(e) => setLinePrice(e.target.value)}
              className="h-[36px] px-2 w-24 rounded border border-[#DEDFD8] bg-white tabular-nums"
            />
            <select
              value={lineTax}
              onChange={(e) => setLineTax(e.target.value)}
              aria-label="Stopnja DDV"
              className="h-[36px] px-2 rounded border border-[#DEDFD8] bg-white"
            >
              <option value="9.5">9,5 %</option>
              <option value="22">22 %</option>
            </select>
            <button
              type="button"
              onClick={addDraftLine}
              className="h-[36px] px-3 rounded bg-[#282824] text-white font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj
            </button>
          </div>

          {draftLines.length > 0 && (
            <div className="divide-y divide-[#DEDFD8] border border-[#DEDFD8] rounded">
              {draftLines.map((l) => (
                <div key={l.id} className="p-2.5 flex justify-between items-center">
                  <span>
                    {l.name} · {l.qty}× ({formatPercentSl(l.taxRate)} DDV)
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatCents(Math.round(l.qty * l.unitPriceCents))}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3 justify-between items-center">
            <input
              placeholder="Opomba / pogoji plačila"
              aria-label="Opomba ali pogoji plačila"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-[38px] px-3 rounded border border-[#DEDFD8] flex-1 min-w-[200px]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-[38px] px-4 rounded border border-[#DEDFD8]"
              >
                Prekliči
              </button>
              <button
                type="button"
                onClick={saveNewQuote}
                className="h-[38px] px-5 rounded bg-[#3D580B] text-white font-semibold hover:bg-[#314609]"
              >
                Shrani dokument
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-x-auto">
        <table className="w-full text-[13px] text-left border-collapse">
          <thead>
            <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[11px] uppercase tracking-wider text-[#63635D]">
              <th className="p-3">Številka</th>
              <th className="p-3">Tip</th>
              <th className="p-3">Kupec</th>
              <th className="p-3">Velja do</th>
              <th className="p-3 text-right">Znesek</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Dejanja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DEDFD8]">
            {quotes.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#63635D]">
                  Ni še ustvarjenih predračunov ali avansnih računov.
                </td>
              </tr>
            ) : (
              quotes.map((q) => (
                <tr key={q.id} className="hover:bg-[#F7F6F3]">
                  <td className="p-3 font-mono font-semibold">{q.docNumber}</td>
                  <td className="p-3">{q.kind === 'quote' ? 'Predračun' : 'Avansni račun'}</td>
                  <td className="p-3">{q.customerName}</td>
                  <td className="p-3 tabular-nums">{formatDateKeySl(q.validUntil)}</td>
                  <td className="p-3 text-right tabular-nums font-bold">{formatCents(totalOf(q))}</td>
                  <td className="p-3">
                    {q.status === 'converted' ? (
                      <span className="text-[#256044] font-medium">Zaključeno</span>
                    ) : (
                      <span className="text-[#825400] font-medium">Odprt</span>
                    )}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setPreviewQuote(q)}
                      className="h-[30px] px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] mr-1 inline-flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Izpis
                    </button>
                    {q.status !== 'converted' && (
                      <button
                        type="button"
                        onClick={() =>
                          persist(quotes.map((x) => (x.id === q.id ? { ...x, status: 'converted' } : x)))
                        }
                        className="h-[30px] px-2.5 rounded border border-[#3D580B]/40 bg-[#EDF3E4] text-[#3D580B] text-[12px] mr-1 inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Označi plačano
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => persist(quotes.filter((x) => x.id !== q.id))}
                      className="h-[30px] px-2 rounded border border-[#DEDFD8] bg-white text-[#AD3030] inline-flex items-center"
                      aria-label={`Izbriši dokument ${q.docNumber}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {previewQuote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewQuote(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quote-preview-title"
            className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex justify-between items-center no-print">
              <h3 id="quote-preview-title" className="font-bold text-[15px]">{previewQuote.docNumber}</h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-[32px] px-3 rounded bg-[#3D580B] text-white text-[12px] font-semibold"
                >
                  Natisni
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewQuote(null)}
                  className="h-[32px] px-3 rounded border border-[#DEDFD8] bg-white text-[12px]"
                >
                  Zapri
                </button>
              </div>
            </div>
            <div className="p-6 text-[13px] space-y-4">
              <div className="flex justify-between pb-3 border-b border-[#282824]">
                <div>
                  <div className="font-bold text-[17px]">{settings.name}</div>
                  <div className="text-[#63635D]">DŠ: {settings.receiptTaxId || '—'}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">
                    {previewQuote.kind === 'quote' ? 'PREDRAČUN' : 'AVANSNI RAČUN'}
                  </div>
                  <div className="font-mono">{previewQuote.docNumber}</div>
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase text-[#63635D]">Kupec</div>
                <div className="font-semibold">{previewQuote.customerName}</div>
                {previewQuote.customerTaxId && <div className="font-mono text-[12px]">{previewQuote.customerTaxId}</div>}
              </div>
              <table className="w-full border border-[#DEDFD8] text-[12px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] text-left">
                    <th className="p-2 border border-[#DEDFD8]">Postavka</th>
                    <th className="p-2 border border-[#DEDFD8] text-right">Kol.</th>
                    <th className="p-2 border border-[#DEDFD8] text-right">Cena</th>
                    <th className="p-2 border border-[#DEDFD8] text-right">Skupaj</th>
                  </tr>
                </thead>
                <tbody>
                  {previewQuote.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="p-2 border border-[#DEDFD8]">{l.name} ({formatPercentSl(l.taxRate)})</td>
                      <td className="p-2 border border-[#DEDFD8] text-right tabular-nums">{l.qty}</td>
                      <td className="p-2 border border-[#DEDFD8] text-right tabular-nums">{formatCents(l.unitPriceCents)}</td>
                      <td className="p-2 border border-[#DEDFD8] text-right tabular-nums font-semibold">
                        {formatCents(Math.round(l.qty * l.unitPriceCents))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-right text-[16px] font-bold text-[#3D580B] tabular-nums">
                Skupaj: {formatCents(totalOf(previewQuote))}
              </div>
              {previewQuote.note && (
                <div className="text-[12px] text-[#63635D] pt-2 border-t border-dashed border-[#DEDFD8]">
                  Opomba: {previewQuote.note}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
