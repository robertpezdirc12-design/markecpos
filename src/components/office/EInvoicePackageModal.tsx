import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Mail,
  Printer,
  X,
} from 'lucide-react';
import { MenuItem, Order, RestaurantSettings } from '../../types';
import { formatCents, formatPercentSl } from '../../lib/totals';
import { pluralDays } from '../../lib/plural';
import { getFiscalCountry } from '../../lib/fiscal';
import {
  EINVOICE_PROVIDER_META,
  EInvoiceProvider,
  appendEInvoiceLog,
  buildPaymentReference,
  buildUpnQrPayload,
  computeDueDateIso,
  findCustomerEmail,
  formatIbanDisplay,
  getCustomerEInvoiceMeta,
  getUjpUsageStats,
  loadIssuerEInvoiceSettings,
  validateEInvoiceReadiness,
} from '../../lib/eInvoiceStore';
import {
  buildEInvoiceEnvelopeXml,
  buildEslog20InvoiceXml,
  buildUbl21InvoiceXml,
  downloadTextFile,
} from '../../lib/ublInvoice';
import { ReceiptQrCode } from '../ReceiptQrCode';

interface EInvoicePackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  settings: RestaurantSettings;
  menuItems?: MenuItem[];
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function EInvoicePackageModal({
  isOpen,
  onClose,
  order,
  settings,
  menuItems,
  onShowToast,
}: EInvoicePackageModalProps) {
  const issuer = useMemo(() => loadIssuerEInvoiceSettings(settings), [settings, isOpen]);
  const buyerMeta = useMemo(
    () => (order ? getCustomerEInvoiceMeta(order.customerId) : null),
    [order, isOpen]
  );

  const [format, setFormat] = useState<'ubl21' | 'eslog20'>('ubl21');
  const [provider, setProvider] = useState<EInvoiceProvider>(issuer.provider);
  const [activeView, setActiveView] = useState<'pdf' | 'xml' | 'env'>('pdf');
  const [dueDays, setDueDays] = useState<number>(
    buyerMeta?.paymentDueDays ?? issuer.defaultPaymentDueDays ?? 8
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !order) return;
    setProvider(issuer.provider);
    setDueDays(buyerMeta?.paymentDueDays ?? issuer.defaultPaymentDueDays ?? 8);
    setActiveView('pdf');
  }, [isOpen, order?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const effectiveDueDays = Number.isFinite(dueDays) ? dueDays : issuer.defaultPaymentDueDays;

  const docId = order?.fiscalReceiptNumber || order?.orderNumber || 'RACUN';
  const safeBaseName = docId.replace(/[^a-zA-Z0-9._-]/g, '_');
  const xmlFilename = `${safeBaseName}_${format === 'eslog20' ? 'eslog20' : 'ubl21'}.xml`;
  const pdfFilename = `${safeBaseName}.pdf`;
  const envFilename = `${safeBaseName}.env`;
  const needsEnvelope = provider === 'mservis' || provider === 'dh';

  const paymentRef = useMemo(
    () => buildPaymentReference(docId, issuer.defaultRefModel || 'SI00'),
    [docId, issuer.defaultRefModel]
  );

  const issueIso = order?.closedAt || order?.openedAt || new Date().toISOString();
  const issueDate = issueIso.slice(0, 10);
  const dueDate = computeDueDateIso(issueIso, effectiveDueDays);

  const validation = useMemo(() => {
    if (!order) return null;
    return validateEInvoiceReadiness(order, settings, { ...issuer, provider }, buyerMeta);
  }, [order, settings, issuer, provider, buyerMeta]);

  const xmlContent = useMemo(() => {
    if (!order) return '';
    const opts = {
      issuer: { ...issuer, provider },
      buyerMeta,
      dueDaysOverride: effectiveDueDays,
      paymentRefOverride: paymentRef,
    };
    return format === 'eslog20'
      ? buildEslog20InvoiceXml(order, settings, menuItems, opts)
      : buildUbl21InvoiceXml(order, settings, menuItems, opts);
  }, [order, settings, menuItems, issuer, provider, buyerMeta, effectiveDueDays, paymentRef, format]);

  const envContent = useMemo(() => {
    if (!order) return '';
    return buildEInvoiceEnvelopeXml(order, settings, format, xmlFilename, pdfFilename, {
      issuer: { ...issuer, provider },
      buyerMeta,
      dueDaysOverride: effectiveDueDays,
      paymentRefOverride: paymentRef,
    });
  }, [order, settings, format, xmlFilename, pdfFilename, issuer, provider, buyerMeta, effectiveDueDays, paymentRef]);

  const country = order?.fiscalCountry || getFiscalCountry(settings);
  const sellerName = (settings.restaurantName || settings.name || '').trim();
  const sellerStreet = (issuer.street || settings.address || '').trim();
  const sellerCityPostal = [issuer.postalCode, issuer.city].filter(Boolean).join(' ');
  const sellerVat = (issuer.vatId || settings.receiptTaxId || '').trim();

  const buyerName =
    order?.buyerCompanyName?.trim() || order?.customerName?.trim() || 'Končni kupec';
  const buyerStreet = (buyerMeta?.street || order?.buyerAddress || '').trim();
  const buyerCityPostal = [buyerMeta?.postalCode, buyerMeta?.city].filter(Boolean).join(' ');
  const buyerVat = (buyerMeta?.vatId || order?.buyerTaxId || '').trim();

  const upnPayload = useMemo(() => {
    if (!order || !issuer.iban.trim()) return '';
    return buildUpnQrPayload({
      payerName: buyerName,
      payerStreet: buyerStreet,
      payerCityPostal: buyerCityPostal,
      amountCents: order.totalDueCents,
      purposeCode: 'GDSV',
      purpose: `Plačilo računa ${docId}`,
      dueDateIso: dueDate,
      recipientIban: issuer.iban,
      recipientReference: paymentRef,
      recipientName: sellerName,
      recipientStreet: sellerStreet,
      recipientCityPostal: sellerCityPostal,
    });
  }, [order, issuer.iban, buyerName, buyerStreet, buyerCityPostal, docId, dueDate, paymentRef, sellerName, sellerStreet, sellerCityPostal]);

  if (!isOpen || !order || !validation) return null;

  const activeLines = order.lines.filter((l) => !l.voided);
  const stdRate = settings.taxRatePercent ?? (country === 'HR' ? 25 : 22);
  const redRate = settings.taxRateReducedPercent ?? (country === 'HR' ? 13 : 9.5);
  const menuMap = new Map((menuItems || []).map((m) => [m.id, m]));
  const ujpStats = getUjpUsageStats();
  const buyerEmail = findCustomerEmail(order.customerId);
  const mailtoSubject = encodeURIComponent(`eRačun ${docId} — ${sellerName || 'Račun'}`);
  const mailtoBody = encodeURIComponent(
    [
      `Spoštovani,`,
      ``,
      `pošiljamo vam podatke za eRačun št. ${docId}:`,
      `- Izdajatelj: ${sellerName}`,
      `- Znesek za plačilo: ${formatCents(order.totalDueCents)}`,
      `- Datum zapadlosti: ${dueDate}`,
      issuer.iban ? `- IBAN: ${formatIbanDisplay(issuer.iban)}` : '',
      `- Sklic: ${paymentRef}`,
      ``,
      `Prosimo, priložite izvoženi datoteki (${xmlFilename} in PDF).`,
    ]
      .filter(Boolean)
      .join('\n')
  );
  const mailtoHref = `mailto:${encodeURIComponent(buyerEmail)}?subject=${mailtoSubject}&body=${mailtoBody}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeView === 'env' ? envContent : xmlContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast('Kopiranje ni uspelo v tem brskalniku.', 'warning');
    }
  };

  const handleDownloadPackage = () => {
    downloadTextFile(xmlFilename, xmlContent, 'application/xml;charset=utf-8');
    if (needsEnvelope) {
      window.setTimeout(() => {
        downloadTextFile(envFilename, envContent, 'application/xml;charset=utf-8');
      }, 250);
    }
    appendEInvoiceLog({
      orderId: order.id,
      orderNumber: docId,
      buyerName,
      issuedAt: issueIso,
      provider,
      format,
      totalCents: order.totalDueCents,
      dueDate,
      paymentRef,
      status: 'prepared',
    });
    onShowToast(
      needsEnvelope
        ? `Paket pripravljen: ${xmlFilename} in ${envFilename}. Za PDF kliknite »Natisni / PDF«.`
        : `Preneseno: ${xmlFilename}. Za PDF kliknite »Natisni / PDF«.`,
      'success'
    );
  };

  const handlePrintPdf = () => {
    setActiveView('pdf');
    window.setTimeout(() => window.print(), 80);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-black/50 print:p-0 print:bg-white print:static"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="einvoice-package-title"
        className="bg-[#FFFFFF] rounded-xl border border-[#DEDFD8] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden print:border-0 print:rounded-none print:max-h-none print:max-w-none print:shadow-none"
        style={{ boxShadow: '0 10px 30px rgba(35,30,20,0.2)' }}
      >
        {/* Header (no-print) */}
        <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h3 id="einvoice-package-title" className="font-serif text-[19px] font-semibold text-[#282824]">
              Pripravi eRačun — {docId}
            </h3>
            <p className="text-[12px] text-[#63635D]">
              Advantik 1.3 paket: {EINVOICE_PROVIDER_META[provider].shortLabel} (
              {EINVOICE_PROVIDER_META[provider].filesHint})
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!buyerMeta?.isBudgetUser && (
              <a
                href={mailtoHref}
                title="Odpri e-pošto s podatki računa (le za neproračunske kupce — brez sledljivosti kot M servis)"
                className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#ecebe6] flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4 text-[#3D580B]" />
                E-pošta
              </a>
            )}
            <button
              type="button"
              onClick={handlePrintPdf}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#ecebe6] flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Natisni / PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadPackage}
              className="h-[36px] px-3.5 rounded-md bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Prenesi paket ({needsEnvelope ? 'XML + ENV' : 'XML'})
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zapri eRačun"
              className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Controls + Validation (no-print) */}
        <div className="px-5 py-3 border-b border-[#DEDFD8] bg-white space-y-3 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-md border border-[#DEDFD8] bg-[#F7F6F3] p-0.5">
              <button
                type="button"
                onClick={() => setActiveView('pdf')}
                className={`px-3 py-1 text-[12px] font-semibold rounded flex items-center gap-1.5 ${
                  activeView === 'pdf' ? 'bg-[#282824] text-white' : 'text-[#63635D]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                A4 PDF
              </button>
              <button
                type="button"
                onClick={() => setActiveView('xml')}
                className={`px-3 py-1 text-[12px] font-semibold rounded flex items-center gap-1.5 ${
                  activeView === 'xml' ? 'bg-[#282824] text-white' : 'text-[#63635D]'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                XML
              </button>
              {needsEnvelope && (
                <button
                  type="button"
                  onClick={() => setActiveView('env')}
                  className={`px-3 py-1 text-[12px] font-semibold rounded flex items-center gap-1.5 ${
                    activeView === 'env' ? 'bg-[#282824] text-white' : 'text-[#63635D]'
                  }`}
                >
                  .ENV ovojnica
                </button>
              )}
            </div>

            <select
              value={format}
              onChange={(e) => setFormat(e.target.value === 'eslog20' ? 'eslog20' : 'ubl21')}
              className="h-[32px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium"
            >
              <option value="ubl21">UBL 2.1 / EN 16931</option>
              <option value="eslog20">e-SLOG 2.0 (SI / UJP)</option>
            </select>

            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as EInvoiceProvider)}
              className="h-[32px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium"
            >
              {(Object.keys(EINVOICE_PROVIDER_META) as EInvoiceProvider[]).map((k) => (
                <option key={k} value={k}>
                  {EINVOICE_PROVIDER_META[k].shortLabel} ({EINVOICE_PROVIDER_META[k].filesHint})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#63635D]">
              Rok (dni):
              <input
                type="number"
                min={0}
                max={180}
                value={dueDays}
                onChange={(e) => setDueDays(Number(e.target.value) || 0)}
                className="w-16 h-[32px] px-2 rounded-md border border-[#DEDFD8] text-[12px] font-mono tabular-nums text-[#282824]"
              />
            </label>

            {activeView !== 'pdf' && (
              <button
                type="button"
                onClick={handleCopy}
                className="ml-auto h-[32px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#256044]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Kopirano' : 'Kopiraj'}
              </button>
            )}
          </div>

          {validation.errors.length > 0 && (
            <div className="p-2.5 rounded-md bg-[#FDECEC] border border-[#AD3030]/30 text-[12px] text-[#AD3030] space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Manjkajo obvezni podatki za e-pot:
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {validation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {validation.errors.length === 0 && validation.warnings.length > 0 && (
            <div className="p-2.5 rounded-md bg-[#FFF6E5] border border-[#B26A00]/30 text-[12px] text-[#8A5200] space-y-0.5">
              {validation.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {validation.errors.length === 0 && validation.warnings.length === 0 && (
            <div className="px-2.5 py-1.5 rounded-md bg-[#EDF3E4] border border-[#3D580B]/30 text-[12px] text-[#3D580B] flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Vsi podatki izdajatelja in kupca so popolni za oddajo eRačuna.
            </div>
          )}

          {buyerMeta?.isBudgetUser && (
            <div className="px-2.5 py-1.5 rounded-md bg-[#FFF6E5] border border-[#B26A00]/30 text-[12px] text-[#8A5200] font-medium">
              Proračunski uporabnik: pri plačilu na TRR je zakonsko obvezna oddaja prek e-poti ali portala UJP (e-pošta ne zadostuje).
            </div>
          )}

          {provider === 'ujp' && (
            <div
              className={`px-2.5 py-1.5 rounded-md border text-[12px] flex flex-wrap items-center justify-between gap-2 ${
                ujpStats.monthlyExceeded || ujpStats.yearlyExceeded
                  ? 'bg-[#FDECEC] border-[#AD3030]/30 text-[#AD3030] font-semibold'
                  : 'bg-[#F7F6F3] border-[#DEDFD8] text-[#63635D]'
              }`}
            >
              <span>
                {ujpStats.monthlyExceeded || ujpStats.yearlyExceeded
                  ? 'Opozorilo: brezplačna UJP omejitev (5/mesec ali 60/leto) je dosežena — uporabite M servis ali banko.'
                  : 'UJP portal je namenjen ročni oddaji za proračunske uporabnike (do 5/mesec, 60/leto).'}
              </span>
              <span className="font-mono font-semibold">
                {ujpStats.monthlyCount}/{ujpStats.monthlyLimit} mesec · {ujpStats.yearlyCount}/{ujpStats.yearlyLimit} leto
              </span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto bg-[#F1F1EE] p-4 sm:p-6 print:p-0 print:bg-white">
          {activeView === 'pdf' ? (
            <div className="bg-white border border-[#DEDFD8] rounded-md p-6 sm:p-8 max-w-[210mm] mx-auto text-[#282824] print:border-0 print:rounded-none print:p-6">
              {/* Seller & Title */}
              <div className="flex flex-wrap justify-between gap-6 pb-5 border-b-2 border-[#282824]">
                <div className="space-y-0.5 text-[12px]">
                  <div className="font-serif text-[20px] font-bold text-[#282824]">
                    {sellerName || 'Izdajatelj'}
                  </div>
                  {sellerStreet && <div>{sellerStreet}</div>}
                  {sellerCityPostal && <div>{sellerCityPostal}</div>}
                  <div className="pt-1 text-[#63635D]">
                    {issuer.registrationNumber && (
                      <div>Matična št.: {issuer.registrationNumber}</div>
                    )}
                    {sellerVat && <div>ID za DDV: {sellerVat}</div>}
                    {issuer.iban && (
                      <div>
                        IBAN: <span className="font-mono">{formatIbanDisplay(issuer.iban)}</span>
                        {issuer.bic ? ` (${issuer.bic})` : ''}
                      </div>
                    )}
                    {issuer.email && <div>E-pošta: {issuer.email}</div>}
                  </div>
                </div>

                <div className="text-right space-y-1 text-[12px]">
                  <div className="text-[11px] uppercase tracking-widest text-[#63635D] font-bold">
                    {order.documentType === 'credit_note' ? 'Dobropis / Storno' : 'eRačun'}
                  </div>
                  <div className="font-mono text-[20px] font-bold">{docId}</div>
                  <div>Datum izdaje: <strong className="font-mono">{issueDate}</strong></div>
                  <div>Datum dobave: <strong className="font-mono">{issueDate}</strong></div>
                  <div>Rok plačila: <strong className="font-mono">{dueDate}</strong> ({effectiveDueDays} {pluralDays(effectiveDueDays)})</div>
                  <div>Sklic: <strong className="font-mono">{paymentRef}</strong></div>
                  {order.purchaseOrderNumber && (
                    <div>Naročilnica: <strong className="font-mono">{order.purchaseOrderNumber}</strong></div>
                  )}
                </div>
              </div>

              {/* Buyer Block */}
              <div className="py-4 border-b border-[#DEDFD8] text-[12px]">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#63635D] mb-1">
                  Kupec / Prejemnik
                </div>
                <div className="font-semibold text-[14px]">{buyerName}</div>
                {buyerStreet && <div>{buyerStreet}</div>}
                {buyerCityPostal && <div>{buyerCityPostal}</div>}
                <div className="text-[#63635D] mt-0.5 flex flex-wrap gap-x-4">
                  {buyerMeta?.registrationNumber && (
                    <span>Matična št.: {buyerMeta.registrationNumber}</span>
                  )}
                  {buyerVat && <span>ID za DDV: {buyerVat}</span>}
                  {buyerMeta?.iban && <span>IBAN: {formatIbanDisplay(buyerMeta.iban)}</span>}
                </div>
              </div>

              {/* Line Table */}
              <table className="w-full text-left border-collapse text-[12px] mt-4">
                <thead>
                  <tr className="border-b border-[#282824] text-[11px] uppercase text-[#63635D]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">Naziv artikla</th>
                    <th className="py-2 px-2 text-right">Kol.</th>
                    <th className="py-2 px-2 text-right">Cena brez DDV</th>
                    <th className="py-2 px-2 text-right">DDV %</th>
                    <th className="py-2 px-2 text-right">Popust</th>
                    <th className="py-2 pl-2 text-right">Znesek z DDV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8]">
                  {activeLines.map((l, idx) => {
                    const m = menuMap.get(l.menuItemId);
                    const rate =
                      m?.taxCategory === 'exempt' ? 0 : m?.taxCategory === 'standard' ? stdRate : redRate;
                    const gross = Math.max(0, l.lineTotalCents - l.lineDiscountCents);
                    const net = Math.round(gross / (1 + rate / 100));
                    const unitNet = l.quantity > 0 ? Math.round(net / l.quantity) : net;
                    return (
                      <tr key={l.id}>
                        <td className="py-2 pr-2 font-mono text-[#63635D]">{idx + 1}</td>
                        <td className="py-2 pr-2">
                          <div className="font-medium">{l.nameSnapshot}</div>
                          {l.lineNote && (
                            <div className="text-[11px] text-[#63635D]">{l.lineNote}</div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{l.quantity}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatCents(unitNet)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatPercentSl(rate)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-[#63635D]">
                          {l.lineDiscountCents > 0 ? `−${formatCents(l.lineDiscountCents)}` : '—'}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono font-semibold tabular-nums">
                          {formatCents(gross)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Totals + VAT + UPN QR */}
              <div className="mt-6 pt-4 border-t border-[#DEDFD8] flex flex-wrap justify-between items-start gap-6">
                <div className="flex items-start gap-4">
                  {upnPayload ? (
                    <div className="p-2 border border-[#DEDFD8] rounded bg-white">
                      <ReceiptQrCode payload={upnPayload} size={112} label="UPN QR plačilo" />
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#63635D] max-w-[200px]">
                      V Nastavitve → eRačun vnesite IBAN za izpis plačilne kode UPN QR.
                    </div>
                  )}
                  <div className="text-[11px] text-[#63635D] space-y-1 max-w-[260px]">
                    {order.zoi && (
                      <div>
                        <strong>ZOI:</strong> <span className="font-mono break-all">{order.zoi}</span>
                      </div>
                    )}
                    {order.eor && (
                      <div>
                        <strong>EOR:</strong> <span className="font-mono break-all">{order.eor}</span>
                      </div>
                    )}
                    {buyerMeta?.printInvoiceNote && buyerMeta.invoiceNote && (
                      <div className="pt-1 text-[#282824]">
                        <strong>Opomba:</strong> {buyerMeta.invoiceNote}
                      </div>
                    )}
                  </div>
                </div>

                <div className="w-full sm:w-64 space-y-1.5 text-[12px]">
                  {(order.taxReducedBaseCents ?? 0) > 0 && (
                    <div className="flex justify-between text-[#63635D]">
                      <span>DDV {formatPercentSl(redRate)} (osnova {formatCents(order.taxReducedBaseCents || 0)})</span>
                      <span className="font-mono tabular-nums">{formatCents(order.taxReducedCents || 0)}</span>
                    </div>
                  )}
                  {(order.taxStandardBaseCents ?? 0) > 0 && (
                    <div className="flex justify-between text-[#63635D]">
                      <span>DDV {formatPercentSl(stdRate)} (osnova {formatCents(order.taxStandardBaseCents || 0)})</span>
                      <span className="font-mono tabular-nums">{formatCents(order.taxStandardCents || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t-2 border-[#282824] text-[16px] font-bold">
                    <span>Za plačilo</span>
                    <span className="font-mono tabular-nums">{formatCents(order.totalDueCents)}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-[#1E1E1B] p-4 max-h-[62vh] overflow-auto">
              <pre className="text-[12px] leading-relaxed font-mono text-[#E8EAE0] whitespace-pre-wrap break-all select-all">
                {activeView === 'env' ? envContent : xmlContent}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
