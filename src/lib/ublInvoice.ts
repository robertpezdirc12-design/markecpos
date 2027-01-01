import { MenuItem, Order, RestaurantSettings } from '../types';
import { getFiscalCountry } from './fiscal';
import { formatFiscalReceiptNumber } from './totals';
import { pluralDays } from './plural';
import {
  CustomerEInvoiceMeta,
  EInvoiceIssuerSettings,
  buildPaymentReference,
  computeDueDateIso,
  loadIssuerEInvoiceSettings,
  normalizeIban,
} from './eInvoiceStore';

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

export interface EInvoiceBuildOptions {
  issuer?: EInvoiceIssuerSettings;
  buyerMeta?: CustomerEInvoiceMeta | null;
  dueDaysOverride?: number;
  paymentRefOverride?: string;
}

function resolveDocContext(
  order: Order,
  settings: RestaurantSettings,
  options?: EInvoiceBuildOptions
) {
  const country = order.fiscalCountry || getFiscalCountry(settings);
  const issuer = options?.issuer || loadIssuerEInvoiceSettings(settings);
  const buyerMeta = options?.buyerMeta ?? null;
  const currency = 'EUR';
  const issuedIso = order.closedAt || order.openedAt || new Date().toISOString();
  const issueDate = issuedIso.slice(0, 10);
  const issueTime = issuedIso.slice(11, 19) || '12:00:00';
  const dueDays =
    options?.dueDaysOverride ??
    buyerMeta?.paymentDueDays ??
    issuer.defaultPaymentDueDays ??
    8;
  const dueDate = computeDueDateIso(issuedIso, dueDays);
  const isCreditNote = order.documentType === 'credit_note';
  const invoiceTypeCode = isCreditNote ? '381' : '380';
  const docId =
    order.fiscalReceiptNumber ||
    formatFiscalReceiptNumber(order.orderNumber, { ...settings, fiscalCountry: country });
  const paymentRef =
    options?.paymentRefOverride ||
    buildPaymentReference(docId, issuer.defaultRefModel || 'SI00');

  const sellerName = (settings.restaurantName || settings.name || '').trim();
  const sellerStreet = (issuer.street || settings.address || '').trim();
  const sellerPostal = issuer.postalCode.trim();
  const sellerCity = issuer.city.trim();
  const sellerCountry = (issuer.country || country).toUpperCase();
  const sellerReg = issuer.registrationNumber.replace(/\s+/g, '');
  const sellerIban = normalizeIban(issuer.iban);
  const sellerBic = issuer.bic.trim().toUpperCase();

  const sellerTaxRaw = (issuer.vatId || settings.receiptTaxId || '').trim();
  const sellerTaxClean = sellerTaxRaw
    ? sellerTaxRaw.toUpperCase().startsWith('SI') || sellerTaxRaw.toUpperCase().startsWith('HR')
      ? sellerTaxRaw.toUpperCase()
      : sellerCountry === 'SI'
      ? `SI${sellerTaxRaw.replace(/\D/g, '')}`
      : sellerCountry === 'HR'
      ? `HR${sellerTaxRaw.replace(/\D/g, '')}`
      : sellerTaxRaw
    : '';

  const buyerName =
    order.buyerCompanyName?.trim() || order.customerName?.trim() || 'Končni kupec';
  const buyerStreet = (buyerMeta?.street || order.buyerAddress || '').trim();
  const buyerPostal = (buyerMeta?.postalCode || '').trim();
  const buyerCity = (buyerMeta?.city || '').trim();
  const buyerCountry = (buyerMeta?.country || country).toUpperCase();
  const buyerReg = (buyerMeta?.registrationNumber || '').replace(/\s+/g, '');
  const buyerIban = normalizeIban(buyerMeta?.iban || '');
  const buyerTaxRaw = (buyerMeta?.vatId || order.buyerTaxId || '').trim();
  const buyerTaxScheme = buyerTaxRaw
    ? buyerTaxRaw.toUpperCase().startsWith('SI') || buyerTaxRaw.toUpperCase().startsWith('HR')
      ? buyerTaxRaw.toUpperCase()
      : buyerCountry === 'HR'
      ? `HR${buyerTaxRaw.replace(/\D/g, '')}`
      : buyerCountry === 'SI'
      ? `SI${buyerTaxRaw.replace(/\D/g, '')}`
      : buyerTaxRaw
    : '';

  return {
    country,
    issuer,
    buyerMeta,
    currency,
    issueDate,
    issueTime,
    dueDays,
    dueDate,
    isCreditNote,
    invoiceTypeCode,
    docId,
    paymentRef,
    sellerName,
    sellerStreet,
    sellerPostal,
    sellerCity,
    sellerCountry,
    sellerReg,
    sellerIban,
    sellerBic,
    sellerTaxClean,
    buyerName,
    buyerStreet,
    buyerPostal,
    buyerCity,
    buyerCountry,
    buyerReg,
    buyerIban,
    buyerTaxScheme,
  };
}

/**
 * Generates an EN 16931 / OASIS UBL 2.1 compliant e-Invoice XML
 * enriched with Slovenian Advantik eRačun fields (matična št., IBAN, BIC, sklic, zapadlost, naročilnica).
 */
export function buildUbl21InvoiceXml(
  order: Order,
  settings: RestaurantSettings,
  menuItems?: MenuItem[],
  options?: EInvoiceBuildOptions
): string {
  const ctx = resolveDocContext(order, settings, options);
  const { currency } = ctx;

  const activeLines = order.lines.filter((l) => !l.voided);
  const menuMap = new Map((menuItems || []).map((m) => [m.id, m]));

  const stdRate = settings.taxRatePercent ?? (ctx.country === 'HR' ? 25 : 22);
  const redRate = settings.taxRateReducedPercent ?? (ctx.country === 'HR' ? 13 : 9.5);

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

  let lineNetSumCents = 0;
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
      lineNetSumCents += netLineCents;
      const unitNetCents =
        line.quantity > 0 ? Math.round(netLineCents / line.quantity) : netLineCents;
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

  const orderDiscountGrossCents = (order.orderDiscounts || []).reduce(
    (sum, d) => sum + d.amountCents,
    0
  );
  const allowanceNetCents =
    orderDiscountGrossCents > 0 ? Math.max(0, lineNetSumCents - taxExclusiveCents) : 0;

  const allowanceXml =
    allowanceNetCents > 0
      ? `
  <cac:AllowanceCharge>
    <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
    <cbc:AllowanceChargeReason>${escapeXml(
      order.orderDiscounts.map((d) => d.name).join(', ') || 'Popust na račun'
    )}</cbc:AllowanceChargeReason>
    <cbc:Amount currencyID="${currency}">${centsToFixed(allowanceNetCents)}</cbc:Amount>
    <cac:TaxCategory>
      <cbc:ID>S</cbc:ID>
      <cbc:Percent>${stdRate.toFixed(2)}</cbc:Percent>
      <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
    </cac:TaxCategory>
  </cac:AllowanceCharge>`
      : '';

  const noteParts = [
    `markecpos ${ctx.country} · EN 16931 / eRačun`,
    order.zoi ? `ZOI/ZKI: ${order.zoi}` : '',
    order.eor ? `EOR/JIR: ${order.eor}` : '',
    ctx.isCreditNote && order.originalOrderNumber
      ? `Storno računa: ${order.originalOrderNumber}`
      : '',
    ctx.buyerMeta?.printInvoiceNote && ctx.buyerMeta.invoiceNote
      ? ctx.buyerMeta.invoiceNote
      : '',
  ].filter(Boolean);

  const paymentMeansXml = ctx.sellerIban
    ? `
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode name="SEPA kreditno plačilo">58</cbc:PaymentMeansCode>
    <cbc:PaymentID>${escapeXml(ctx.paymentRef.replace(/\s+/g, ''))}</cbc:PaymentID>
    <cac:PayeeFinancialAccount>
      <cbc:ID>${escapeXml(ctx.sellerIban)}</cbc:ID>
      <cbc:Name>${escapeXml(ctx.sellerName)}</cbc:Name>${
        ctx.sellerBic
          ? `
      <cac:FinancialInstitutionBranch>
        <cbc:ID>${escapeXml(ctx.sellerBic)}</cbc:ID>
      </cac:FinancialInstitutionBranch>`
          : ''
      }
    </cac:PayeeFinancialAccount>
  </cac:PaymentMeans>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${escapeXml(ctx.docId)}</cbc:ID>
  <cbc:IssueDate>${escapeXml(ctx.issueDate)}</cbc:IssueDate>
  <cbc:IssueTime>${escapeXml(ctx.issueTime)}</cbc:IssueTime>
  <cbc:DueDate>${escapeXml(ctx.dueDate)}</cbc:DueDate>
  <cbc:InvoiceTypeCode>${ctx.invoiceTypeCode}</cbc:InvoiceTypeCode>
  <cbc:Note>${escapeXml(noteParts.join(' | '))}</cbc:Note>
  <cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>${escapeXml(order.purchaseOrderNumber || ctx.docId)}</cbc:BuyerReference>${
    order.purchaseOrderNumber
      ? `
  <cac:OrderReference>
    <cbc:ID>${escapeXml(order.purchaseOrderNumber)}</cbc:ID>
  </cac:OrderReference>`
      : ''
  }
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyName>
        <cbc:Name>${escapeXml(ctx.sellerName)}</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${escapeXml(ctx.sellerStreet)}</cbc:StreetName>${
          ctx.sellerCity
            ? `
        <cbc:CityName>${escapeXml(ctx.sellerCity)}</cbc:CityName>`
            : ''
        }${
          ctx.sellerPostal
            ? `
        <cbc:PostalZone>${escapeXml(ctx.sellerPostal)}</cbc:PostalZone>`
            : ''
        }
        <cac:Country><cbc:IdentificationCode>${escapeXml(ctx.sellerCountry)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>${
        ctx.sellerTaxClean
          ? `
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(ctx.sellerTaxClean)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>`
          : ''
      }
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(ctx.sellerName)}</cbc:RegistrationName>${
          ctx.sellerReg
            ? `
        <cbc:CompanyID>${escapeXml(ctx.sellerReg)}</cbc:CompanyID>`
            : ''
        }
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyName>
        <cbc:Name>${escapeXml(ctx.buyerName)}</cbc:Name>
      </cac:PartyName>${
        ctx.buyerStreet || ctx.buyerCity || ctx.buyerPostal
          ? `
      <cac:PostalAddress>${
        ctx.buyerStreet
          ? `
        <cbc:StreetName>${escapeXml(ctx.buyerStreet)}</cbc:StreetName>`
          : ''
      }${
        ctx.buyerCity
          ? `
        <cbc:CityName>${escapeXml(ctx.buyerCity)}</cbc:CityName>`
          : ''
      }${
        ctx.buyerPostal
          ? `
        <cbc:PostalZone>${escapeXml(ctx.buyerPostal)}</cbc:PostalZone>`
          : ''
      }
        <cac:Country><cbc:IdentificationCode>${escapeXml(ctx.buyerCountry)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>`
          : ''
      }${
        ctx.buyerTaxScheme
          ? `
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(ctx.buyerTaxScheme)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>`
          : ''
      }
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(ctx.buyerName)}</cbc:RegistrationName>${
          ctx.buyerReg
            ? `
        <cbc:CompanyID>${escapeXml(ctx.buyerReg)}</cbc:CompanyID>`
            : ''
        }
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:Delivery>
    <cbc:ActualDeliveryDate>${escapeXml(ctx.issueDate)}</cbc:ActualDeliveryDate>
  </cac:Delivery>${paymentMeansXml}
  <cac:PaymentTerms>
    <cbc:Note>Rok plačila: ${ctx.dueDays} ${pluralDays(ctx.dueDays)} (zapadlost ${ctx.dueDate}). Sklic: ${escapeXml(ctx.paymentRef)}</cbc:Note>
  </cac:PaymentTerms>${allowanceXml}
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${currency}">${centsToFixed(totalTaxCents)}</cbc:TaxAmount>
${taxSubtotalsXml.join('\n')}
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${currency}">${centsToFixed(lineNetSumCents || taxExclusiveCents)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${currency}">${centsToFixed(taxExclusiveCents)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${currency}">${centsToFixed(order.totalDueCents)}</cbc:TaxInclusiveAmount>
    <cbc:AllowanceTotalAmount currencyID="${currency}">${centsToFixed(allowanceNetCents)}</cbc:AllowanceTotalAmount>
    <cbc:PayableAmount currencyID="${currency}">${centsToFixed(order.totalDueCents)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</Invoice>`;
}

/**
 * Generates Slovenian e-SLOG 2.0 (IzdaniRacun / M_INVOIC) XML compatible with
 * M servis, NLB Proklik, Delavska hranilnica and UJP portal.
 */
export function buildEslog20InvoiceXml(
  order: Order,
  settings: RestaurantSettings,
  menuItems?: MenuItem[],
  options?: EInvoiceBuildOptions
): string {
  const ctx = resolveDocContext(order, settings, options);
  const activeLines = order.lines.filter((l) => !l.voided);
  const menuMap = new Map((menuItems || []).map((m) => [m.id, m]));
  const stdRate = settings.taxRatePercent ?? 22;
  const redRate = settings.taxRateReducedPercent ?? 9.5;
  const stdBaseCents = order.taxStandardBaseCents ?? 0;
  const stdTaxCents = order.taxStandardCents ?? 0;
  const redBaseCents = order.taxReducedBaseCents ?? 0;
  const redTaxCents = order.taxReducedCents ?? 0;
  const totalTaxCents = order.taxCents ?? stdTaxCents + redTaxCents;
  const netTotalCents = Math.max(0, order.totalDueCents - totalTaxCents);

  const linesXml = activeLines
    .map((line, i) => {
      const m = menuMap.get(line.menuItemId);
      const rate =
        m?.taxCategory === 'exempt' ? 0 : m?.taxCategory === 'standard' ? stdRate : redRate;
      const grossLine = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
      const netLine = Math.round(grossLine / (1 + rate / 100));
      const unitNet = line.quantity > 0 ? Math.round(netLine / line.quantity) : netLine;
      return `    <G_SG26>
      <S_LIN>
        <D_1082>${i + 1}</D_1082>
        <C_C212>
          <D_7140>${escapeXml(m?.code || line.menuItemId)}</D_7140>
          <D_7143>SA</D_7143>
        </C_C212>
      </S_LIN>
      <S_IMD>
        <D_7077>F</D_7077>
        <C_C273>
          <D_7008>${escapeXml(line.nameSnapshot)}</D_7008>
        </C_C273>
      </S_IMD>
      <S_QTY>
        <C_C186>
          <D_6063>47</D_6063>
          <D_6060>${line.quantity}</D_6060>
          <D_6411>H87</D_6411>
        </C_C186>
      </S_QTY>
      <G_SG27>
        <S_MOA><C_C516><D_5025>203</D_5025><D_5004>${centsToFixed(netLine)}</D_5004></C_C516></S_MOA>
        <S_MOA><C_C516><D_5025>38</D_5025><D_5004>${centsToFixed(grossLine)}</D_5004></C_C516></S_MOA>
      </G_SG27>
      <G_SG29>
        <S_PRI><C_C509><D_5125>AAA</D_5125><D_5118>${centsToFixed(unitNet)}</D_5118></C_C509></S_PRI>
      </G_SG29>
      <G_SG34>
        <S_TAX>
          <D_5283>7</D_5283>
          <C_C241><D_5153>VAT</D_5153></C_C241>
          <C_C243><D_5278>${rate.toFixed(2)}</D_5278></C_C243>
          <D_5305>${rate === 0 ? 'E' : rate === stdRate ? 'S' : 'AA'}</D_5305>
        </S_TAX>
      </G_SG34>
    </G_SG26>`;
    })
    .join('\n');

  const vatSummaryBlocks: string[] = [];
  if (redBaseCents > 0 || redTaxCents > 0) {
    vatSummaryBlocks.push(`    <G_SG52>
      <S_TAX><D_5283>7</D_5283><C_C241><D_5153>VAT</D_5153></C_C241><C_C243><D_5278>${redRate.toFixed(2)}</D_5278></C_C243><D_5305>AA</D_5305></S_TAX>
      <S_MOA><C_C516><D_5025>125</D_5025><D_5004>${centsToFixed(redBaseCents)}</D_5004></C_C516></S_MOA>
      <S_MOA><C_C516><D_5025>124</D_5025><D_5004>${centsToFixed(redTaxCents)}</D_5004></C_C516></S_MOA>
    </G_SG52>`);
  }
  if (stdBaseCents > 0 || stdTaxCents > 0 || vatSummaryBlocks.length === 0) {
    vatSummaryBlocks.push(`    <G_SG52>
      <S_TAX><D_5283>7</D_5283><C_C241><D_5153>VAT</D_5153></C_C241><C_C243><D_5278>${stdRate.toFixed(2)}</D_5278></C_C243><D_5305>S</D_5305></S_TAX>
      <S_MOA><C_C516><D_5025>125</D_5025><D_5004>${centsToFixed(stdBaseCents || netTotalCents)}</D_5004></C_C516></S_MOA>
      <S_MOA><C_C516><D_5025>124</D_5025><D_5004>${centsToFixed(stdTaxCents || totalTaxCents)}</D_5004></C_C516></S_MOA>
    </G_SG52>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:eslog:2.00">
  <M_INVOIC>
    <S_UNH>
      <D_0062>${escapeXml(ctx.docId)}</D_0062>
      <C_S009>
        <D_0065>INVOIC</D_0065>
        <D_0052>D</D_0052>
        <D_0054>01B</D_0054>
        <D_0051>UN</D_0051>
        <D_0057>EAN010</D_0057>
      </C_S009>
    </S_UNH>
    <S_BGM>
      <C_C002><D_1001>${ctx.invoiceTypeCode}</D_1001></C_C002>
      <C_C106><D_1004>${escapeXml(ctx.docId)}</D_1004></C_C106>
    </S_BGM>
    <S_DTM><C_C507><D_2005>137</D_2005><D_2380>${ctx.issueDate}</D_2380><D_2379>102</D_2379></C_C507></S_DTM>
    <S_DTM><C_C507><D_2005>35</D_2005><D_2380>${ctx.issueDate}</D_2380><D_2379>102</D_2379></C_C507></S_DTM>
    <S_DTM><C_C507><D_2005>13</D_2005><D_2380>${ctx.dueDate}</D_2380><D_2379>102</D_2379></C_C507></S_DTM>${
      order.zoi || order.eor
        ? `
    <S_FTX>
      <D_4451>TXD</D_4451>
      <C_C108><D_4440>${escapeXml(`ZOI: ${order.zoi || '-'} | EOR: ${order.eor || '-'}`)}</D_4440></C_C108>
    </S_FTX>`
        : ''
    }
    <G_SG1>
      <S_RFF><C_C506><D_1153>PQ</D_1153><D_1154>${escapeXml(ctx.paymentRef.replace(/\s+/g, ''))}</D_1154></C_C506></S_RFF>
    </G_SG1>${
      order.purchaseOrderNumber
        ? `
    <G_SG1>
      <S_RFF><C_C506><D_1153>ON</D_1153><D_1154>${escapeXml(order.purchaseOrderNumber)}</D_1154></C_C506></S_RFF>
    </G_SG1>`
        : ''
    }
    <G_SG2>
      <S_NAD>
        <D_3035>SE</D_3035>
        <C_C080><D_3036>${escapeXml(ctx.sellerName)}</D_3036></C_C080>
        <C_C059><D_3042>${escapeXml(ctx.sellerStreet)}</D_3042></C_C059>
        <D_3164>${escapeXml(ctx.sellerCity)}</D_3164>
        <D_3251>${escapeXml(ctx.sellerPostal)}</D_3251>
        <D_3207>${escapeXml(ctx.sellerCountry)}</D_3207>
      </S_NAD>
      <S_FII>
        <D_3035>RB</D_3035>
        <C_C078><D_3194>${escapeXml(ctx.sellerIban)}</D_3194></C_C078>
        <C_C088><D_3433>${escapeXml(ctx.sellerBic)}</D_3433></C_C088>
      </S_FII>
      <G_SG3><S_RFF><C_C506><D_1153>GN</D_1153><D_1154>${escapeXml(ctx.sellerReg)}</D_1154></C_C506></S_RFF></G_SG3>
      <G_SG3><S_RFF><C_C506><D_1153>VA</D_1153><D_1154>${escapeXml(ctx.sellerTaxClean)}</D_1154></C_C506></S_RFF></G_SG3>
    </G_SG2>
    <G_SG2>
      <S_NAD>
        <D_3035>BY</D_3035>
        <C_C080><D_3036>${escapeXml(ctx.buyerName)}</D_3036></C_C080>
        <C_C059><D_3042>${escapeXml(ctx.buyerStreet)}</D_3042></C_C059>
        <D_3164>${escapeXml(ctx.buyerCity)}</D_3164>
        <D_3251>${escapeXml(ctx.buyerPostal)}</D_3251>
        <D_3207>${escapeXml(ctx.buyerCountry)}</D_3207>
      </S_NAD>${
        ctx.buyerIban
          ? `
      <S_FII>
        <D_3035>PB</D_3035>
        <C_C078><D_3194>${escapeXml(ctx.buyerIban)}</D_3194></C_C078>
      </S_FII>`
          : ''
      }
      <G_SG3><S_RFF><C_C506><D_1153>GN</D_1153><D_1154>${escapeXml(ctx.buyerReg)}</D_1154></C_C506></S_RFF></G_SG3>
      <G_SG3><S_RFF><C_C506><D_1153>VA</D_1153><D_1154>${escapeXml(ctx.buyerTaxScheme)}</D_1154></C_C506></S_RFF></G_SG3>
    </G_SG2>
    <G_SG7>
      <S_CUX><C_C504><D_6347>2</D_6347><D_6345>EUR</D_6345></C_C504></S_CUX>
    </G_SG7>
${linesXml}
    <S_UNS><D_0081>S</D_0081></S_UNS>
    <G_SG50><S_MOA><C_C516><D_5025>79</D_5025><D_5004>${centsToFixed(netTotalCents)}</D_5004></C_C516></S_MOA></G_SG50>
    <G_SG50><S_MOA><C_C516><D_5025>125</D_5025><D_5004>${centsToFixed(netTotalCents)}</D_5004></C_C516></S_MOA></G_SG50>
    <G_SG50><S_MOA><C_C516><D_5025>176</D_5025><D_5004>${centsToFixed(totalTaxCents)}</D_5004></C_C516></S_MOA></G_SG50>
    <G_SG50><S_MOA><C_C516><D_5025>9</D_5025><D_5004>${centsToFixed(order.totalDueCents)}</D_5004></C_C516></S_MOA></G_SG50>
${vatSummaryBlocks.join('\n')}
  </M_INVOIC>
</Invoice>`;
}

/**
 * Generates an .env routing envelope XML for Slovenian e-pot providers
 * (Agencija M servis, Delavska hranilnica) per Advantik 1.3.
 */
export function buildEInvoiceEnvelopeXml(
  order: Order,
  settings: RestaurantSettings,
  format: 'ubl21' | 'eslog20',
  xmlFilename: string,
  pdfFilename: string,
  options?: EInvoiceBuildOptions
): string {
  const ctx = resolveDocContext(order, settings, options);
  return `<?xml version="1.0" encoding="UTF-8"?>
<Envelope xmlns="urn:si:gov:ujp:eracun:envelope:1.0">
  <Header>
    <Sender>
      <Name>${escapeXml(ctx.sellerName)}</Name>
      <RegistrationNumber>${escapeXml(ctx.sellerReg)}</RegistrationNumber>
      <VatID>${escapeXml(ctx.sellerTaxClean)}</VatID>
      <IBAN>${escapeXml(ctx.sellerIban)}</IBAN>
      <BIC>${escapeXml(ctx.sellerBic)}</BIC>
    </Sender>
    <Receiver>
      <Name>${escapeXml(ctx.buyerName)}</Name>
      <RegistrationNumber>${escapeXml(ctx.buyerReg)}</RegistrationNumber>
      <VatID>${escapeXml(ctx.buyerTaxScheme)}</VatID>
      <IBAN>${escapeXml(ctx.buyerIban)}</IBAN>
    </Receiver>
    <Document>
      <Type>${ctx.isCreditNote ? 'CREDIT_NOTE' : 'INVOICE'}</Type>
      <ID>${escapeXml(ctx.docId)}</ID>
      <IssueDate>${ctx.issueDate}</IssueDate>
      <DueDate>${ctx.dueDate}</DueDate>
      <Amount currency="${ctx.currency}">${centsToFixed(order.totalDueCents)}</Amount>
      <PaymentReference>${escapeXml(ctx.paymentRef)}</PaymentReference>
      <Standard>${format === 'eslog20' ? 'e-SLOG 2.0' : 'UBL 2.1 / EN 16931'}</Standard>
      <Provider>${escapeXml(ctx.issuer.provider)}</Provider>
    </Document>
  </Header>
  <Attachments>
    <Attachment type="XML">${escapeXml(xmlFilename)}</Attachment>
    <Attachment type="PDF">${escapeXml(pdfFilename)}</Attachment>
  </Attachments>
</Envelope>`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'application/xml;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
