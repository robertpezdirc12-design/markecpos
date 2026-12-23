import { MenuItem, Order, RestaurantSettings } from '../types';
import { getFiscalCountry } from './fiscal';
import { formatFiscalReceiptNumber } from './totals';

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function centsToFixed(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Generates an EN 16931 / OASIS UBL 2.1 compliant e-Invoice XML
 * suitable for B2B e-Račun accounting export and Croatian Fiskalizacija 2.0 exchange.
 */
export function buildUbl21InvoiceXml(
  order: Order,
  settings: RestaurantSettings,
  menuItems?: MenuItem[]
): string {
  const country = order.fiscalCountry || getFiscalCountry(settings);
  const currency = 'EUR';
  const issuedIso = order.closedAt || order.openedAt || new Date().toISOString();
  const issueDate = issuedIso.slice(0, 10);
  const issueTime = issuedIso.slice(11, 19) || '12:00:00';
  const isCreditNote = order.documentType === 'credit_note';
  const invoiceTypeCode = isCreditNote ? '381' : '380';
  const docId =
    order.fiscalReceiptNumber ||
    formatFiscalReceiptNumber(order.orderNumber, { ...settings, fiscalCountry: country });

  const sellerTaxRaw = (settings.receiptTaxId || '').trim();
  const sellerTaxClean =
    country === 'SI'
      ? sellerTaxRaw.toUpperCase().startsWith('SI')
        ? sellerTaxRaw.toUpperCase()
        : `SI${sellerTaxRaw.replace(/\D/g, '')}`
      : country === 'HR'
      ? sellerTaxRaw.toUpperCase().startsWith('HR')
        ? sellerTaxRaw.toUpperCase()
        : `HR${sellerTaxRaw.replace(/\D/g, '')}`
      : sellerTaxRaw;

  const buyerName = order.buyerCompanyName?.trim() || order.customerName?.trim() || 'Končni kupec';
  const buyerAddress = order.buyerAddress?.trim() || '';
  const buyerTax = order.buyerTaxId?.trim() || '';
  const buyerTaxScheme =
    buyerTax.toUpperCase().startsWith('SI') || buyerTax.toUpperCase().startsWith('HR')
      ? buyerTax.toUpperCase()
      : buyerTax && country === 'HR'
      ? `HR${buyerTax}`
      : buyerTax && country === 'SI'
      ? `SI${buyerTax}`
      : '';

  const activeLines = order.lines.filter((l) => !l.voided);
  const menuMap = new Map((menuItems || []).map((m) => [m.id, m]));

  const stdRate = settings.taxRatePercent ?? (country === 'HR' ? 25 : 22);
  const redRate = settings.taxRateReducedPercent ?? (country === 'HR' ? 13 : 9.5);

  const stdBaseCents = order.taxStandardBaseCents ?? 0;
  const stdTaxCents = order.taxStandardCents ?? 0;
  const redBaseCents = order.taxReducedBaseCents ?? 0;
  const redTaxCents = order.taxReducedCents ?? 0;
  const totalTaxCents = order.taxCents ?? stdTaxCents + redTaxCents;
  const taxExclusiveCents = Math.max(0, order.totalDueCents - totalTaxCents);

  const taxSubtotalsXml: string[] = [];
  if (redBaseCents > 0 || redTaxCents > 0) {
    taxSubtotalsXml.push(`    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${currency}">${centsToFixed(redBaseCents)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${currency}">${centsToFixed(redTaxCents)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>AA</cbc:ID>
        <cbc:Percent>${redRate.toFixed(2)}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>`);
  }
  if (stdBaseCents > 0 || stdTaxCents > 0 || taxSubtotalsXml.length === 0) {
    taxSubtotalsXml.push(`    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${currency}">${centsToFixed(stdBaseCents || taxExclusiveCents)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${currency}">${centsToFixed(stdTaxCents || totalTaxCents)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${stdRate.toFixed(2)}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>`);
  }

  const linesXml = activeLines
    .map((line, index) => {
      const m = menuMap.get(line.menuItemId);
      const rate =
        m?.taxCategory === 'exempt'
          ? 0
          : m?.taxCategory === 'standard'
          ? stdRate
          : redRate;
      const catCode = rate === 0 ? 'E' : rate === stdRate ? 'S' : 'AA';
      const grossLine = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
      const netLineCents = Math.round(grossLine / (1 + rate / 100));
      const unitNetCents = line.quantity > 0 ? Math.round(netLineCents / line.quantity) : netLineCents;
      const modText =
        line.selectedModifiers.length > 0
          ? ` (${line.selectedModifiers.map((mod) => mod.optionName).join(', ')})`
          : '';

      return `  <cac:InvoiceLine>
    <cbc:ID>${index + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="H87">${line.quantity}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${currency}">${centsToFixed(netLineCents)}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>${escapeXml(`${line.nameSnapshot}${modText}`)}</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:ID>${catCode}</cbc:ID>
        <cbc:Percent>${rate.toFixed(2)}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="${currency}">${centsToFixed(unitNetCents)}</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${escapeXml(docId)}</cbc:ID>
  <cbc:IssueDate>${escapeXml(issueDate)}</cbc:IssueDate>
  <cbc:IssueTime>${escapeXml(issueTime)}</cbc:IssueTime>
  <cbc:InvoiceTypeCode>${invoiceTypeCode}</cbc:InvoiceTypeCode>
  <cbc:Note>${escapeXml(
    [
      `markecpos ${country} · Fiskalizacija 2.0 / EN 16931`,
      order.zoi ? `ZOI/ZKI: ${order.zoi}` : '',
      order.eor ? `EOR/JIR: ${order.eor}` : '',
      isCreditNote && order.originalOrderNumber ? `Storno računa: ${order.originalOrderNumber}` : '',
    ]
      .filter(Boolean)
      .join(' | ')
  )}</cbc:Note>
  <cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyName>
        <cbc:Name>${escapeXml(settings.restaurantName || settings.name)}</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${escapeXml(settings.address)}</cbc:StreetName>
        <cac:Country><cbc:IdentificationCode>${escapeXml(country)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(sellerTaxClean || 'SI00000000')}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(settings.restaurantName || settings.name)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyName>
        <cbc:Name>${escapeXml(buyerName)}</cbc:Name>
      </cac:PartyName>${
        buyerAddress
          ? `
      <cac:PostalAddress>
        <cbc:StreetName>${escapeXml(buyerAddress)}</cbc:StreetName>
        <cac:Country><cbc:IdentificationCode>${escapeXml(country)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>`
          : ''
      }${
        buyerTaxScheme
          ? `
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(buyerTaxScheme)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>`
          : ''
      }
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(buyerName)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${currency}">${centsToFixed(totalTaxCents)}</cbc:TaxAmount>
${taxSubtotalsXml.join('\n')}
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${currency}">${centsToFixed(taxExclusiveCents)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${currency}">${centsToFixed(taxExclusiveCents)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${currency}">${centsToFixed(order.totalDueCents)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${currency}">${centsToFixed(order.totalDueCents)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</Invoice>`;
}
