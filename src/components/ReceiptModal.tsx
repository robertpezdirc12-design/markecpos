import { useState } from 'react';
import { MenuItem, Order, RestaurantSettings } from '../types';
import { formatCents, formatDateTime } from '../storage';
import { buildDemoFiscalCodes, formatFiscalReceiptNumber } from '../lib/totals';
import {
  buildFiscalQrPayload,
  FISCAL_COUNTRY_PRESETS,
  getFiscalCountry,
  resolveOrderPaymentCode,
} from '../lib/fiscal';
import { requestFiscalXmlPreview } from '../lib/fiscalClient';
import { buildUbl21InvoiceXml } from '../lib/ublInvoice';
import { Printer, X, Lock, CloudOff, CheckCircle2, FileCode2, FileSpreadsheet } from 'lucide-react';
import { OrderTotals } from './OrderTotals';
import { ReceiptQrCode } from './ReceiptQrCode';
import { FiscalXmlModal } from './FiscalXmlModal';

interface ReceiptModalProps {
  order: Order | null;
  menuItems?: MenuItem[];
  settings: RestaurantSettings;
  isOpen: boolean;
  onClose: () => void;
}

const HR_PAYMENT_LABEL: Record<'G' | 'K' | 'T' | 'O', string> = {
  G: 'G — Gotovina',
  K: 'K — Kartice',
  T: 'T — Transakcijski račun',
  O: 'O — Ostalo / deljeno',
};

export function ReceiptModal({ order, menuItems, settings, isOpen, onClose }: ReceiptModalProps) {
  const [xmlOpen, setXmlOpen] = useState(false);
  const [xmlLoading, setXmlLoading] = useState(false);
  const [xmlError, setXmlError] = useState<string | null>(null);
  const [xmlContent, setXmlContent] = useState('');
  const [xmlSchema, setXmlSchema] = useState('');
  const [xmlTitlePrefix, setXmlTitlePrefix] = useState('SOAP XML');
  const [xmlFileSuffix, setXmlFileSuffix] = useState('.xml');

  if (!isOpen || !order) return null;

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
      <div
        className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-[440px] flex flex-col max-h-[90vh] overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        {/* Modal Header (Hidden on print) */}
        <div className="px-4 py-3 border-b border-[#DEDFD8] flex items-center justify-between no-print bg-[#F7F6F3]">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-[16px] text-[#282824]">
              {isCreditNote ? 'Storno račun / dobropis' : 'Predogled računa'}
            </h3>
            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#EDF3E4] text-[#3D580B]">
              {preset.shortLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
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
              e-Račun
            </button>
            <button
              onClick={handlePrint}
              className="h-[36px] px-3 rounded-md bg-[#282824] text-white text-[13px] font-medium flex items-center gap-1.5 hover:bg-black transition-colors"
            >
              <Printer className="w-4 h-4" />
              Natisni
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
        <div
          className={`p-6 overflow-y-auto font-sans tabular-nums text-[#282824] flex flex-col gap-4 print-root ${
            settings.printerPaperWidth === '58mm' ? 'print-58mm text-[12px]' : 'text-[13px]'
          }`}
        >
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
              .map((line) => (
                <div key={line.id} className="flex flex-col gap-0.5">
                  <div className="flex justify-between items-start">
                    <span className="font-semibold">
                      {line.quantity}× {line.nameSnapshot}
                    </span>
                    <span className="tabular-nums">{formatCents(line.lineTotalCents)}</span>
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
                      <span>{line.lineDiscountLabel || 'Popust'}</span>
                      <span className="tabular-nums">
                        {line.lineDiscountCents > 0 ? '−' : ''}
                        {formatCents(Math.abs(line.lineDiscountCents))}
                      </span>
                    </div>
                  )}
                </div>
              ))}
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
    </div>
  );
}
