import { useEffect, useState } from 'react';
import { MenuItem, Order, RestaurantSettings } from '../types';
import { formatCents, formatDateTime } from '../storage';
import { buildDemoFiscalCodes, formatFiscalReceiptNumber, formatNumberSl } from '../lib/totals';
import {
  buildFiscalQrPayload,
  FISCAL_COUNTRY_PRESETS,
  getFiscalCountry,
  getFiscalReceiptPresentation,
  resolveOrderPaymentCode,
} from '../lib/fiscal';
import { requestFiscalXmlPreview } from '../lib/fiscalClient';
import { buildUbl21InvoiceXml } from '../lib/ublInvoice';
import { Printer, X, Lock, CloudOff, CheckCircle2, FileCode2, FileSpreadsheet, PackageCheck } from 'lucide-react';
import { OrderTotals } from './OrderTotals';
import { ReceiptQrCode } from './ReceiptQrCode';
import { FiscalXmlModal } from './FiscalXmlModal';
import { getCustomerEInvoiceMeta } from '../lib/eInvoiceStore';
import { EInvoicePackageModal } from './office/EInvoicePackageModal';

interface ReceiptModalProps {
  order: Order | null;
  menuItems?: MenuItem[];
  settings: RestaurantSettings;
  isOpen: boolean;
  onClose: () => void;
  onShowToast?: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

const HR_PAYMENT_LABEL: Record<'G' | 'K' | 'T' | 'O', string> = {
  G: 'G — Gotovina',
  K: 'K — Kartice',
  T: 'T — Transakcijski račun',
  O: 'O — Ostalo / deljeno',
};

export function ReceiptModal({ order, menuItems, settings, isOpen, onClose, onShowToast }: ReceiptModalProps) {
  const [xmlOpen, setXmlOpen] = useState(false);
  const [xmlLoading, setXmlLoading] = useState(false);
  const [xmlError, setXmlError] = useState<string | null>(null);
  const [xmlContent, setXmlContent] = useState('');
  const [xmlSchema, setXmlSchema] = useState('');
  const [xmlTitlePrefix, setXmlTitlePrefix] = useState('SOAP XML');
  const [xmlFileSuffix, setXmlFileSuffix] = useState('.xml');
  const [format, setFormat] = useState<'thermal' | 'a4'>('thermal');
  const [eInvoiceOpen, setEInvoiceOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || xmlOpen || eInvoiceOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, xmlOpen, eInvoiceOpen, onClose]);

  if (!isOpen || !order) return null;

  const buyerMeta = getCustomerEInvoiceMeta(order.customerId);

  const handlePrint = () => {
    window.print();
  };

  const handleOpenXml = async () => {
    setXmlTitlePrefix('SOAP XML');
    setXmlFileSuffix('.xml');
    setXmlOpen(true);
    setXmlLoading(true);
    setXmlError(null);
    setXmlContent('');
    setXmlSchema('');
    try {
      const res = await requestFiscalXmlPreview(order, settings);
      if (res.ok) {
        setXmlContent(res.xml);
        setXmlSchema(res.schema);
      } else {
        setXmlError('Strežnik ni vrnil XML predogleda.');
      }
    } catch (err) {
      setXmlError(err instanceof Error ? err.message : 'Napaka pri pripravi XML.');
    } finally {
      setXmlLoading(false);
    }
  };

  const handleOpenUblXml = () => {
    setXmlTitlePrefix('e-Račun (UBL 2.1)');
    setXmlFileSuffix('-eracun-ubl.xml');
    setXmlOpen(true);
    setXmlLoading(false);
    setXmlError(null);
    setXmlSchema('OASIS UBL 2.1 / EN 16931 (SI e-SLOG / HR Fiskalizacija 2.0)');
    setXmlContent(buildUbl21InvoiceXml(order, settings, menuItems));
  };

  const country = order.fiscalCountry || getFiscalCountry(settings);
  const preset = FISCAL_COUNTRY_PRESETS[country];
  const isCreditNote = order.documentType === 'credit_note';
  const issuedAtIso = order.closedAt || order.openedAt;

  const fullFiscalNumber =
    order.fiscalReceiptNumber ||
    formatFiscalReceiptNumber(order.orderNumber, { ...settings, fiscalCountry: country });
  const fallbackCodes = buildDemoFiscalCodes(fullFiscalNumber, issuedAtIso);
  const zoi = order.zoi || fallbackCodes.zoi;
  const isOfflineQueued = order.fiscalStatus === 'pending_sync' || order.fiscalStatus === 'failed';
  const eor = isOfflineQueued ? '' : order.eor || fallbackCodes.eor;
  const qrPayload =
    order.fiscalQrPayload ||
    buildFiscalQrPayload({
      country,
      zoi,
      eor,
      taxId: settings.receiptTaxId || '',
      issuedAtIso,
      totalDueCents: order.totalDueCents,
    });
  const paymentCode = order.paymentCode || resolveOrderPaymentCode(order);
  const receiptPresentation = getFiscalReceiptPresentation(order);
  const isPrintableFinal =
    receiptPresentation === 'final' || receiptPresentation === 'not_required';
  const receiptTitle = isPrintableFinal
    ? 'Predogled računa'
    : receiptPresentation === 'failed'
      ? 'Napaka pri fiskalizaciji'
      : receiptPresentation === 'demo'
        ? 'Demo predogled računa'
        : 'Predodpis računa';
  const printLabel = isPrintableFinal ? 'Natisni račun' : 'Natisni predodpis';
  const printNotice =
    receiptPresentation === 'failed'
      ? 'NAPAKI PRI FISKALIZACIJI · NE KONČNO DAVČNO RAČUN'
      : receiptPresentation === 'demo'
        ? 'DEMO PREDOGLED · NI KONČNO DAVČNO RAČUN'
        : 'PREDODPIS – NI KONČNI DAVČNI RAČUN · EOR ŠE NI BILO IZDELAN';

  // A4 invoice per-line net/VAT/gross breakdown (prices are VAT-inclusive)
  const menuMap = new Map((menuItems || []).map((m) => [m.id, m]));
  const reducedRate = settings.taxRateReducedPercent ?? 9.5;
  const standardRate = settings.taxRatePercent ?? 22;
  const a4Rows = order.lines
    .filter((l) => !l.voided)
    .map((line) => {
      const m = menuMap.get(line.menuItemId);
      const rate =
        m?.taxCategory === 'exempt' ? 0 : m?.taxCategory === 'reduced' ? reducedRate : standardRate;
      const gross = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
      const net = Math.round(gross / (1 + rate / 100));
      return { line, rate, gross, net, tax: gross - net };
    });
  const isA4 = format === 'a4';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
        className={`bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full flex flex-col max-h-[90vh] overflow-hidden ${
          isA4 ? 'max-w-[860px]' : 'max-w-[440px]'
        }`}
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        {/* Modal Header (Hidden on print) */}
        <div className="px-4 py-3 border-b border-[#DEDFD8] flex items-center justify-between no-print bg-[#F7F6F3]">
          <div className="flex items-center gap-2">
            <h3 id="receipt-modal-title" className="font-semibold text-[16px] text-[#282824]">
              {isCreditNote ? 'Storno račun / dobropis' : receiptTitle}
            </h3>
            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#EDF3E4] text-[#3D580B]">
              {preset.shortLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            <div className="flex rounded-md border border-[#DEDFD8] overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`h-[36px] px-2.5 text-[12px] font-medium transition-colors ${
                  !isA4 ? 'bg-[#282824] text-white' : 'text-[#282824] hover:bg-[#ecebe6]'
                }`}
                title="Termalni račun (80 mm / 58 mm)"
              >
                Termalni
              </button>
              <button
                type="button"
                onClick={() => setFormat('a4')}
                className={`h-[36px] px-2.5 text-[12px] font-medium transition-colors border-l border-[#DEDFD8] ${
                  isA4 ? 'bg-[#282824] text-white' : 'text-[#282824] hover:bg-[#ecebe6]'
                }`}
                title="Račun na listu A4"
              >
                A4
              </button>
            </div>
            <button
              type="button"
              onClick={handleOpenXml}
              className="h-[36px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[12px] font-medium flex items-center gap-1 hover:bg-[#ecebe6] transition-colors"
              title="Predogled in prenos davčnega SOAP XML"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#3D580B]" />
              XML
            </button>
            <button
              type="button"
              onClick={handleOpenUblXml}
              className="h-[36px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[12px] font-medium flex items-center gap-1 hover:bg-[#ecebe6] transition-colors"
              title="Predogled in izvoz e-Računa (UBL 2.1 / Fiskalizacija 2.0)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#3D580B]" />
              UBL XML
            </button>
            <button
              type="button"
              onClick={() => setEInvoiceOpen(true)}
              className={`h-[36px] px-2.5 rounded-md border text-[12px] font-semibold flex items-center gap-1 transition-colors ${
                buyerMeta?.isBudgetUser || buyerMeta?.receivesEInvoice || order.isB2bInvoice
                  ? 'border-[#3D580B] bg-[#EDF3E4] text-[#3D580B] hover:bg-[#e1ecd1]'
                  : 'border-[#DEDFD8] bg-white text-[#282824] hover:bg-[#ecebe6]'
              }`}
              title="Celovit paket eRačuna (PDF + e-SLOG 2.0 / UBL 2.1 + ovojnica + UPN QR)"
            >
              <PackageCheck className="w-3.5 h-3.5 text-[#3D580B]" />
              {buyerMeta?.isBudgetUser ? 'eRačun (Proračunski)' : 'eRačun paket'}
            </button>
            <button
              onClick={handlePrint}
              className="h-[36px] px-3 rounded-md bg-[#282824] text-white text-[13px] font-medium flex items-center gap-1.5 hover:bg-black transition-colors"
            >
              <Printer className="w-4 h-4" />
              {printLabel}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
              aria-label="Zapri predogled računa"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Receipt Content Body */}
        {isA4 ? (
          <div className="p-8 overflow-y-auto font-sans tabular-nums text-[#282824] flex flex-col gap-5 print-root print-a4 text-[12px]">
            {!isPrintableFinal && (
              <div className="print-only mb-3 rounded border-2 border-[#825400] bg-[#FFF2D1] px-3 py-2 text-center text-[12px] font-bold text-[#5A3A00]">
                {printNotice}
              </div>
            )}
            {/* Issuer / title */}
            <div className="flex items-start justify-between gap-6 border-b-2 border-[#282824] pb-4">
              <div className="flex flex-col gap-0.5">
                {settings.receiptHeader && (
                  <p className="text-[11px] text-[#63635D]">{settings.receiptHeader}</p>
                )}
                <h2 className="font-bold text-[20px] leading-tight">{settings.name}</h2>
                <p className="text-[12px] text-[#63635D]">{settings.address}</p>
                <p className="text-[12px] text-[#63635D]">Tel.: {settings.phone}</p>
                {settings.receiptTaxId && (
                  <p className="text-[12px] font-semibold">
                    {country === 'HR' ? 'OIB:' : 'ID za DDV:'} {settings.receiptTaxId}
                  </p>
                )}
              </div>
              <div className="text-right flex flex-col gap-1">
                <h1 className="font-bold text-[24px] leading-none tracking-tight">
                  {isCreditNote ? 'DOBROPIS / STORNO' : 'RAČUN'}
                </h1>
                <p className="text-[13px] font-semibold tabular-nums">Št. {fullFiscalNumber}</p>
                <p className="text-[12px] text-[#63635D]">Datum izdaje: {formatDateTime(issuedAtIso)}</p>
                <p className="text-[12px] text-[#63635D]">Blagajnik: {order.operatorName}</p>
                {order.operatorTaxId && (
                  <p className="text-[11px] text-[#63635D] font-mono">
                    {preset.operatorTaxLabel}: {order.operatorTaxId}
                  </p>
                )}
              </div>
            </div>

            {isCreditNote && (
              <div className="py-1.5 px-3 rounded bg-[#FDECEC] border border-[#AD3030]/20 text-[#AD3030] font-bold text-[12px] uppercase tracking-wide">
                Storno račun / dobropis
                {order.originalOrderNumber ? ` · izvorni račun ${order.originalOrderNumber}` : ''}
              </div>
            )}

            {/* Buyer / customer */}
            <div className="grid grid-cols-2 gap-6 text-[12px]">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[#63635D] mb-1">
                  {order.isB2bInvoice ? 'Kupec (R1)' : 'Stranka'}
                </div>
                {order.isB2bInvoice ? (
                  <>
                    <div className="font-semibold">{order.buyerCompanyName || '—'}</div>
                    {order.buyerAddress && <div className="text-[#63635D]">{order.buyerAddress}</div>}
                    {order.buyerTaxId && (
                      <div className="font-mono">
                        {country === 'HR' ? 'OIB' : 'ID za DDV'}: {order.buyerTaxId}
                      </div>
                    )}
                    {buyerMeta?.invoiceNote && (
                      <div className="text-[11px] text-[#3D580B] mt-1">
                        Opomba: {buyerMeta.invoiceNote}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div>{order.customerName || 'Končni potrošnik'}</div>
                    {buyerMeta?.invoiceNote && (
                      <div className="text-[11px] text-[#3D580B] mt-1">
                        Opomba: {buyerMeta.invoiceNote}
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wide text-[#63635D] mb-1">
                  Postrežba
                </div>
                <div className="font-semibold">
                  {order.type === 'dine_in' ? `Miza ${order.tableNumber ?? '—'}` : 'Za s seboj'}
                </div>
                {order.purchaseOrderNumber && (
                  <div className="text-[12px] text-[#825400] font-semibold">
                    Naročilnica: {order.purchaseOrderNumber}
                  </div>
                )}
                {order.paymentStatus !== 'paid' && !isCreditNote && (
                  <div className="text-[11px] text-[#825400]">
                    Način plačila: kasnejše plačilo (odprto {formatCents(Math.max(0, order.totalDueCents - order.amountPaidCents))})
                  </div>
                )}
              </div>
            </div>

            {/* Lines table */}
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-[#282824] text-left">
                  <th className="py-1.5 pr-2 font-semibold">#</th>
                  <th className="py-1.5 pr-2 font-semibold">Naziv</th>
                  <th className="py-1.5 pr-2 font-semibold text-right">Kol.</th>
                  <th className="py-1.5 pr-2 font-semibold text-right">Cena (bruto)</th>
                  <th className="py-1.5 pr-2 font-semibold text-right">Popust</th>
                  <th className="py-1.5 pr-2 font-semibold text-right">DDV %</th>
                  <th className="py-1.5 pr-2 font-semibold text-right">Neto</th>
                  <th className="py-1.5 pr-2 font-semibold text-right">DDV</th>
                  <th className="py-1.5 font-semibold text-right">Bruto</th>
                </tr>
              </thead>
              <tbody>
                {a4Rows.map((row, idx) => (
                  <tr key={row.line.id} className="border-b border-[#DEDFD8] align-top">
                    <td className="py-1.5 pr-2 tabular-nums">{idx + 1}.</td>
                    <td className="py-1.5 pr-2">
                      <span className="font-medium">{row.line.nameSnapshot}</span>
                      {row.line.selectedModifiers.length > 0 && (
                        <span className="block text-[10px] text-[#63635D]">
                          {row.line.selectedModifiers.map((mod) => mod.optionName).join(', ')}
                        </span>
                      )}
                      {row.line.lineNote && (
                        <span className="block text-[10px] text-[#63635D] italic">
                          {row.line.lineNote}
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{row.line.quantity}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {formatCents(row.line.unitPriceCentsSnapshot)}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {row.line.lineDiscountCents > 0
                        ? `−${formatCents(row.line.lineDiscountCents)}`
                        : '—'}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{formatNumberSl(row.rate)} %</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{formatCents(row.net)}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{formatCents(row.tax)}</td>
                    <td className="py-1.5 text-right tabular-nums font-semibold">
                      {isCreditNote ? `−${formatCents(row.gross)}` : formatCents(row.gross)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals + VAT summary */}
            <div className="grid grid-cols-2 gap-6 text-[12px]">
              <div className="border border-[#DEDFD8] rounded p-3 flex flex-col gap-1">
                <div className="text-[10px] uppercase tracking-wide text-[#63635D] mb-1">
                  Rekapitulacija davka
                </div>
                <div className="flex justify-between gap-2">
                  <span>Osnova {formatNumberSl(reducedRate)} %</span>
                  <span className="tabular-nums">{formatCents(order.taxReducedBaseCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>DDV {formatNumberSl(reducedRate)} %</span>
                  <span className="tabular-nums">{formatCents(order.taxReducedCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Osnova {formatNumberSl(standardRate)} %</span>
                  <span className="tabular-nums">{formatCents(order.taxStandardBaseCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>DDV {formatNumberSl(standardRate)} %</span>
                  <span className="tabular-nums">{formatCents(order.taxStandardCents)}</span>
                </div>
                <div className="flex justify-between gap-2 pt-1 border-t border-[#DEDFD8] font-semibold">
                  <span>Skupaj DDV</span>
                  <span className="tabular-nums">{formatCents(order.taxCents)}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2">
                  <span>Vmesni seštevek</span>
                  <span className="tabular-nums">{formatCents(order.subtotalCents)}</span>
                </div>
                {order.discountCents > 0 && (
                  <div className="flex justify-between gap-2 text-[#AD3030]">
                    <span>Popust</span>
                    <span className="tabular-nums">−{formatCents(order.discountCents)}</span>
                  </div>
                )}
                {order.serviceChargeCents > 0 && (
                  <div className="flex justify-between gap-2">
                    <span>Postrežnina</span>
                    <span className="tabular-nums">{formatCents(order.serviceChargeCents)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 text-[15px] font-bold pt-1.5 border-t-2 border-[#282824]">
                  <span>{isCreditNote ? 'Skupaj dobropis' : 'ZA PLAČILO'}</span>
                  <span className="tabular-nums">
                    {isCreditNote ? '−' : ''}
                    {formatCents(order.totalDueCents)}
                  </span>
                </div>
                {order.payments.map((payment) => (
                  <div key={payment.id} className="flex justify-between gap-2 text-[11px] text-[#63635D]">
                    <span>Plačano ({payment.method === 'cash' ? 'gotovina' : 'kartica'})</span>
                    <span className="tabular-nums">{formatCents(payment.amountCents)}</span>
                  </div>
                ))}
                {!isCreditNote && order.amountPaidCents < order.totalDueCents && (
                  <div className="flex justify-between gap-2 text-[11px] text-[#825400] font-semibold">
                    <span>Odprto za plačilo</span>
                    <span className="tabular-nums">
                      {formatCents(Math.max(0, order.totalDueCents - order.amountPaidCents))}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Fiscal codes */}
            <div className="border-t border-[#DEDFD8] pt-3 flex items-start justify-between gap-6">
              <div className="text-[10px] text-[#63635D] space-y-1 break-all font-mono flex-1">
                <div>
                  <span className="font-semibold text-[#282824]">{preset.code1Label}:</span> {zoi}
                </div>
                <div>
                  <span className="font-semibold text-[#282824]">{preset.code2Label}:</span>{' '}
                  {eor ? eor : 'Čaka na naknadno potrditev'}
                </div>
                <div className="pt-1 font-sans text-[10px] text-[#63635D]">
                  {settings.receiptFooter}
                </div>
              </div>
              <ReceiptQrCode payload={qrPayload} size={104} label={`Preverjanje · ${preset.verifyAppName}`} />
            </div>
          </div>
        ) : (
        <div
          className={`p-6 overflow-y-auto font-sans tabular-nums text-[#282824] flex flex-col gap-4 print-root ${
            settings.printerPaperWidth === '58mm' ? 'print-58mm text-[12px]' : 'text-[13px]'
          }`}
        >
          {!isPrintableFinal && (
            <div className="print-only rounded border-2 border-[#825400] bg-[#FFF2D1] px-3 py-2 text-center text-[12px] font-bold text-[#5A3A00]">
              {printNotice}
            </div>
          )}
          {/* Header */}
          <div className="text-center flex flex-col gap-1 border-b border-dashed border-[#DEDFD8] pb-4">
            {settings.receiptHeader && (
              <p className="text-[11px] text-[#63635D]">{settings.receiptHeader}</p>
            )}
            <h2 className="font-bold text-[18px] tracking-tight font-serif">{settings.name}</h2>
            <p className="text-[12px] text-[#63635D]">{settings.address}</p>
            <p className="text-[12px] text-[#63635D]">Tel.: {settings.phone}</p>
            {settings.receiptTaxId && (
              <p className="text-[12px] font-semibold text-[#282824]">
                {country === 'HR' ? 'OIB:' : 'ID za DDV:'} {settings.receiptTaxId}
              </p>
            )}
            {country === 'HR' && settings.internalActNumber && (
              <p className="text-[10px] text-[#63635D]">
                Interni akt: {settings.internalActNumber}
              </p>
            )}
            {isCreditNote && (
              <div className="mt-2 py-1 px-2 rounded bg-[#FDECEC] border border-[#AD3030]/20 text-[#AD3030] font-bold text-[12px] uppercase tracking-wide">
                Storno račun / dobropis
              </div>
            )}
          </div>

          {/* Meta */}
          <div className="flex flex-col gap-1 text-[12px] border-b border-dashed border-[#DEDFD8] pb-3">
            <div className="flex justify-between">
              <span>{isCreditNote ? 'Št. storno računa:' : 'Št. računa:'}</span>
              <span className="font-bold">{fullFiscalNumber}</span>
            </div>
            {isCreditNote && order.originalOrderNumber && (
              <div className="flex justify-between text-[#AD3030] font-medium">
                <span>Stornirani račun:</span>
                <span>{order.originalOrderNumber}</span>
              </div>
            )}
            {isCreditNote && order.originalZoi && (
              <div className="flex justify-between text-[10px] text-[#63635D] font-mono">
                <span>Izvorni {preset.code1Label}:</span>
                <span className="truncate max-w-[180px]">{order.originalZoi}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Datum in čas izdaje:</span>
              <span>{formatDateTime(issuedAtIso)}</span>
            </div>
            <div className="flex justify-between">
              <span>Postrežba:</span>
              <span>
                {order.type === 'dine_in'
                  ? `Miza ${order.tableNumber ?? '–'} (${order.guestCount} ${order.guestCount === 1 ? 'gost' : order.guestCount === 2 ? 'gosta' : 'gosti'})`
                  : 'Za s seboj'}
              </span>
            </div>
            {order.customerName && (
              <div className="flex justify-between">
                <span>Stranka:</span>
                <span>{order.customerName}</span>
              </div>
            )}
            {order.isB2bInvoice && order.buyerCompanyName && (
              <div className="mt-1.5 p-2 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[11px] space-y-0.5">
                <div className="font-bold text-[#282824] uppercase tracking-wide">
                  {country === 'HR' ? 'R1 račun · Podaci o kupcu' : 'Račun na podjetje · Kupec'}
                </div>
                <div className="font-semibold text-[#282824]">{order.buyerCompanyName}</div>
                {order.buyerAddress && <div className="text-[#63635D]">{order.buyerAddress}</div>}
                {order.buyerTaxId && (
                  <div className="font-mono text-[#282824]">
                    {country === 'HR' ? 'OIB kupca:' : 'ID za DDV:'} {order.buyerTaxId}
                  </div>
                )}
                {buyerMeta?.invoiceNote && (
                  <div className="text-[#3D580B] pt-0.5">Opomba: {buyerMeta.invoiceNote}</div>
                )}
              </div>
            )}
            <div className="flex justify-between">
              <span>Blagajnik / natakar:</span>
              <span>{order.operatorName}</span>
            </div>
            {order.operatorTaxId && (
              <div className="flex justify-between text-[11px] text-[#63635D]">
                <span>{preset.operatorTaxLabel}:</span>
                <span className="font-mono">{order.operatorTaxId}</span>
              </div>
            )}
            {country === 'HR' && (
              <div className="flex justify-between text-[11px] text-[#63635D]">
                <span>Način plaćanja (CIS):</span>
                <span className="font-semibold text-[#282824]">{HR_PAYMENT_LABEL[paymentCode]}</span>
              </div>
            )}
          </div>

          {/* Items */}
          <div className="flex flex-col gap-2.5 border-b border-dashed border-[#DEDFD8] pb-4">
            {order.lines
              .filter((l) => !l.voided)
              .map((line) => {
                const netLineCents = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
                return (
                  <div key={line.id} className="flex flex-col gap-0.5">
                    <div className="flex justify-between items-start gap-2">
                      <span className="font-semibold">
                        {line.quantity}× {line.nameSnapshot}
                      </span>
                      <span className="tabular-nums font-semibold shrink-0">
                        {formatCents(netLineCents)}
                      </span>
                    </div>
                    {line.selectedModifiers.map((mod, idx) => (
                      <div key={idx} className="flex justify-between text-[11px] text-[#63635D] pl-4">
                        <span>+ {mod.optionName}</span>
                        {mod.priceDeltaCents > 0 && (
                          <span className="tabular-nums">
                            +{formatCents(mod.priceDeltaCents * line.quantity)}
                          </span>
                        )}
                      </div>
                    ))}
                    {line.lineNote && (
                      <p className="text-[11px] text-[#63635D] italic pl-4">"{line.lineNote}"</p>
                    )}
                    {line.lineDiscountCents !== 0 && (
                      <div className="flex justify-between text-[11px] text-[#AD3030] pl-4">
                        <span>
                          {line.lineDiscountLabel || 'Popust'} (osnova {formatCents(line.lineTotalCents)})
                        </span>
                        <span className="tabular-nums">
                          {line.lineDiscountCents > 0 ? '−' : ''}
                          {formatCents(Math.abs(line.lineDiscountCents))}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {/* Financial Totals & DDV/PDV Breakdown */}
          <div className="border-b border-dashed border-[#DEDFD8] pb-3">
            <OrderTotals order={order} settings={{ ...settings, fiscalCountry: country }} variant="receipt" />
          </div>

          {/* Payments & Refunds */}
          <div className="flex flex-col gap-1 text-[12px] border-b border-dashed border-[#DEDFD8] pb-3">
            {order.payments.map((payment) => (
              <div key={payment.id} className="space-y-0.5">
                <div className="flex justify-between">
                  <span>
                    Plačano ({payment.method === 'cash' ? 'Gotovina' : 'Kartica (demo)'}):
                  </span>
                  <span className="tabular-nums font-semibold">
                    {formatCents(payment.amountCents)}
                  </span>
                </div>
                {payment.tipCents && payment.tipCents > 0 ? (
                  <div className="flex justify-between text-[11px] text-[#63635D] pl-3">
                    <span>Napitnina:</span>
                    <span className="tabular-nums">{formatCents(payment.tipCents)}</span>
                  </div>
                ) : null}
              </div>
            ))}

            {order.payments.some((p) => p.tenderedCents) && (
              <div className="flex justify-between text-[#63635D] text-[11px]">
                <span>Prejeta gotovina:</span>
                <span className="tabular-nums">
                  {formatCents(order.payments.find((p) => p.tenderedCents)?.tenderedCents || 0)}
                </span>
              </div>
            )}

            {order.payments.some((p) => p.changeDueCents) && (
              <div className="flex justify-between text-[#63635D] text-[11px]">
                <span>Vračilo gotovine:</span>
                <span className="tabular-nums">
                  {formatCents(order.payments.find((p) => p.changeDueCents)?.changeDueCents || 0)}
                </span>
              </div>
            )}

            {order.refunds.map((refund) => (
              <div key={refund.id} className="flex justify-between text-[#AD3030]">
                <span>Vračilo ({refund.method === 'cash' ? 'Gotovina' : 'Kartica'}):</span>
                <span className="tabular-nums">−{formatCents(refund.amountCents)}</span>
              </div>
            ))}

            {!isCreditNote && (
              <div className="flex justify-between font-bold pt-1">
                <span>Preostalo za plačilo:</span>
                <span className="tabular-nums">
                  {formatCents(Math.max(0, order.totalDueCents - order.amountPaidCents))}
                </span>
              </div>
            )}
          </div>

          {/* Fiscal Codes & Real QR Code */}
          <div className="border-b border-dashed border-[#DEDFD8] pb-4 flex flex-col gap-3">
            <div className="text-[10px] text-[#63635D] space-y-1 break-all font-mono">
              <div>
                <span className="font-semibold text-[#282824]">{preset.code1Label}:</span> {zoi}
              </div>
              <div>
                <span className="font-semibold text-[#282824]">{preset.code2Label}:</span>{' '}
                {eor ? eor : <span className="text-[#825400] font-semibold">Čaka na naknadno potrditev</span>}
              </div>
            </div>

            <div className="flex flex-col items-center pt-1">
              <ReceiptQrCode
                payload={qrPayload}
                size={128}
                label={`Preverjanje računa · ${preset.verifyAppName}`}
              />
            </div>

            {isOfflineQueued ? (
              <div className="flex flex-col items-center gap-1 text-[11px] font-semibold text-[#825400] bg-[#FFF2D1] border border-[#825400]/20 rounded px-2.5 py-1.5 text-center">
                <div className="flex items-center gap-1.5">
                  <CloudOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Izdano offline · poslati v {preset.offlineDeadlineLabel}</span>
                </div>
                {country === 'SI' && settings.vkrSerialNumber && (
                  <span className="font-mono text-[10px]">
                    VKR serijska št.: {settings.vkrSerialNumber}
                  </span>
                )}
              </div>
            ) : order.fiscalMode === 'live' ? (
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#256044] bg-[#EAF5EE] border border-[#256044]/20 rounded px-2.5 py-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Fiskalizirano v živo ({preset.authority})</span>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium text-[#63635D] bg-[#F7F6F3] border border-[#DEDFD8] rounded px-2.5 py-1">
                <Lock className="w-3 h-3 shrink-0" />
                <span>Demo predogled · za pravo potrditev dodajte certifikat .p12</span>
              </div>
            )}
          </div>

          {/* Footer Note */}
          <div className="text-center text-[12px] text-[#63635D] py-1">
            {order.discountCents > 0 && (
              <p className="font-semibold text-[#282824] mb-1.5">
                Prihranili ste {formatCents(order.discountCents)}
              </p>
            )}
            <p>{settings.receiptFooter}</p>
            <p className="text-[10px] text-[#63635D]/80 mt-2">markecpos · {preset.shortLabel}</p>
          </div>
        </div>
        )}

        {/* Action Button (Hidden on print) */}
        <div className="p-3 border-t border-[#DEDFD8] bg-[#F7F6F3] flex justify-end no-print">
          <button
            onClick={onClose}
            className="h-[40px] px-5 rounded-md bg-[#282824] text-white text-[14px] font-medium hover:bg-black transition-colors"
          >
            Zapri
          </button>
        </div>
      </div>

      <FiscalXmlModal
        isOpen={xmlOpen}
        onClose={() => setXmlOpen(false)}
        title={`${xmlTitlePrefix} · ${fullFiscalNumber}`}
        schema={xmlSchema}
        xml={xmlContent}
        loading={xmlLoading}
        error={xmlError}
        fileName={`${fullFiscalNumber}${xmlFileSuffix}`}
      />

      <EInvoicePackageModal
        isOpen={eInvoiceOpen}
        onClose={() => setEInvoiceOpen(false)}
        order={order}
        settings={settings}
        menuItems={menuItems}
        onShowToast={onShowToast || (() => {})}
      />
    </div>
  );
}
