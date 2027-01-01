// Uradni izvozi za FURS in slovenske računovodske programe (Vasco, SAOP, Opal, Mferac)
// po vzoru Advantik Pisarna (poglavja 2.1–2.3.5).

import { DeliveryNote, MenuItem, Order, RestaurantSettings } from '../types';
import { formatDateTime } from '../storage';
import { getFiscalCountry, resolveOrderPaymentCode } from './fiscal';
import { downloadXlsx, type XlsxCell } from './xlsx';
import { suggestAccountForItem } from './officeStore';
import { loadArticleMetaMap } from './articleMetaStore';

export type AccountingPreset = 'vasco' | 'saop' | 'opal' | 'mferac' | 'universal';

export const ACCOUNTING_PRESET_LABELS: Record<AccountingPreset, string> = {
  universal: 'Splošni pregled (univerzalni)',
  vasco: 'Vasco (uvoz temeljnice)',
  saop: 'SAOP / miniMAX',
  opal: 'Opal',
  mferac: 'Mferac',
};

function centsToNum(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Number((cents / 100).toFixed(2));
}

function dateInRange(iso: string | null | undefined, fromDate: string, toDate: string): boolean {
  if (!iso) return false;
  const d = iso.slice(0, 10);
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
}

export function filterOrdersForAccounting(
  orders: Order[],
  fromDate: string,
  toDate: string
): Order[] {
  return orders
    .filter((o) => o.serviceStatus === 'closed' && dateInRange(o.closedAt || o.openedAt, fromDate, toDate))
    .sort((a, b) => (a.closedAt || a.openedAt).localeCompare(b.closedAt || b.openedAt));
}

export function filterDeliveriesForAccounting(
  deliveries: DeliveryNote[],
  fromDate: string,
  toDate: string
): DeliveryNote[] {
  return deliveries
    .filter((d) => dateInRange(d.docDate || d.receivedAt, fromDate, toDate))
    .sort((a, b) => (a.docDate || a.receivedAt).localeCompare(b.docDate || b.receivedAt));
}

export function countMissingAccounts(
  deliveries: DeliveryNote[],
  menuItems: MenuItem[],
  itemAccountMap: Record<string, string>
): number {
  const byId = new Map(menuItems.map((m) => [m.id, m]));
  let missing = 0;
  for (const d of deliveries) {
    for (const line of d.lines) {
      const explicit = itemAccountMap[line.menuItemId];
      if (!explicit && !byId.has(line.menuItemId)) {
        missing += 1;
      }
    }
  }
  return missing;
}

/** 2.1 Izvoz za FURS (davčno potrjeni računi, ZOI, EOR, DDV, način plačila) */
export function exportFursArchiveXlsx(
  orders: Order[],
  settings: RestaurantSettings,
  fromDate: string,
  toDate: string
): number {
  const list = filterOrdersForAccounting(orders, fromDate, toDate);
  const country = getFiscalCountry(settings);
  const rows: XlsxCell[][] = [
    [
      'Datum in ura',
      'Številka računa',
      'Tip dokumenta',
      'Poslovni prostor',
      'Elektronska naprava',
      'Operater (DŠ)',
      'Kupec (naziv)',
      'Kupec (DŠ/OIB)',
      'Naročilnica',
      'Način plačila (koda)',
      'Osnova 9,5%/5% (€)',
      'DDV 9,5%/5% (€)',
      'Osnova 22%/25% (€)',
      'DDV 22%/25% (€)',
      'Skupaj bruto (€)',
      'ZOI / ZKI',
      'EOR / JIR',
      'Status potrditve',
      'Ref. prvotnega računa',
    ],
  ];

  for (const o of list) {
    rows.push([
      formatDateTime(o.closedAt || o.openedAt),
      o.fiscalReceiptNumber || o.orderNumber,
      o.documentType === 'credit_note' ? 'STORNO / DOBROPIS' : 'RAČUN',
      settings.businessPremiseId || 'PROSTOR-1',
      settings.deviceId || 'BLAG-1',
      o.operatorTaxId || '',
      o.buyerCompanyName || o.customerName || '',
      o.buyerTaxId || '',
      o.purchaseOrderNumber || '',
      o.paymentCode || resolveOrderPaymentCode(o),
      centsToNum(o.taxReducedBaseCents || 0),
      centsToNum(o.taxReducedCents || 0),
      centsToNum(o.taxStandardBaseCents || 0),
      centsToNum(o.taxStandardCents || 0),
      centsToNum(o.totalDueCents || 0),
      o.zoi || '',
      o.eor || '',
      o.fiscalStatus || 'not_required',
      o.originalOrderNumber || '',
    ]);
  }

  downloadXlsx(`FURS_izvoz_${country}_${fromDate || 'vse'}_${toDate || 'vse'}.xlsx`, [
    { name: 'Izdani računi FURS', rows },
  ]);
  return list.length;
}

/** 2.2 Izvoz izdanih računov za računovodstvo (Vasco / SAOP / Opal / Mferac) */
export function exportIssuedInvoicesForAccountingXlsx(
  orders: Order[],
  preset: AccountingPreset,
  fromDate: string,
  toDate: string
): number {
  const list = filterOrdersForAccounting(orders, fromDate, toDate);
  const headerPrefix = preset.toUpperCase();

  const summaryRows: XlsxCell[][] = [
    [
      'Datum',
      'Št. računa',
      'Tip',
      'Način plačila',
      'Partner / Kupec',
      'Davčna št.',
      'Osnova nižja (€)',
      'DDV nižji (€)',
      'Osnova višja (€)',
      'DDV višji (€)',
      'Skupaj (€)',
      'Konto prihodka',
      'Konto terjatev/blagajna',
      'Konto DDV',
      'Format',
    ],
  ];

  const journalRows: XlsxCell[][] = [
    ['Datum', 'Dokument', 'Konto', 'Opis', 'Debet (€)', 'Kredit (€)', 'Stroškovno mesto'],
  ];

  for (const o of list) {
    const d = (o.closedAt || o.openedAt).slice(0, 10);
    const num = o.fiscalReceiptNumber || o.orderNumber;
    const payCode = o.paymentCode || resolveOrderPaymentCode(o);
    const revAccount = (o.taxReducedBaseCents || 0) >= (o.taxStandardBaseCents || 0) ? '7620' : '7600';
    const debitAccount = payCode === 'T' || payCode === 'O' ? '1200' : payCode === 'K' ? '1650' : '1000';
    const total = centsToNum(o.totalDueCents || 0);
    const taxTotal = centsToNum((o.taxReducedCents || 0) + (o.taxStandardCents || 0));
    const netTotal = centsToNum((o.totalDueCents || 0) - ((o.taxReducedCents || 0) + (o.taxStandardCents || 0)));

    summaryRows.push([
      d,
      num,
      o.documentType === 'credit_note' ? 'Dobropis' : o.settlementKind === 'delivery_note' ? 'Dobavnica' : 'Račun',
      payCode,
      o.buyerCompanyName || o.customerName || 'Končni kupec',
      o.buyerTaxId || '',
      centsToNum(o.taxReducedBaseCents || 0),
      centsToNum(o.taxReducedCents || 0),
      centsToNum(o.taxStandardBaseCents || 0),
      centsToNum(o.taxStandardCents || 0),
      total,
      revAccount,
      debitAccount,
      '2600',
      headerPrefix,
    ]);

    // Temeljnica (dvostavno knjigovodstvo)
    journalRows.push([d, num, debitAccount, `Plačilo/terjatev (${payCode})`, total, 0, 'POS']);
    journalRows.push([d, num, revAccount, 'Prihodek prodaje (neto)', 0, netTotal, 'POS']);
    if (taxTotal !== 0) {
      journalRows.push([d, num, '2600', 'Obračunani DDV', 0, taxTotal, 'POS']);
    }
  }

  downloadXlsx(`izdani_racuni_${preset}_${fromDate || 'vse'}_${toDate || 'vse'}.xlsx`, [
    { name: `Izdani (${headerPrefix})`, rows: summaryRows },
    { name: 'Temeljnica', rows: journalRows },
  ]);
  return list.length;
}

/** 2.3 Izvoz prejetih računov / prevzemnic s konti nabave */
export function exportReceivedDeliveriesForAccountingXlsx(
  deliveries: DeliveryNote[],
  menuItems: MenuItem[],
  itemAccountMap: Record<string, string>,
  preset: AccountingPreset,
  fromDate: string,
  toDate: string
): number {
  const list = filterDeliveriesForAccounting(deliveries, fromDate, toDate);
  const byId = new Map(menuItems.map((m) => [m.id, m]));
  const articleMetaMap = loadArticleMetaMap();
  const headerPrefix = preset.toUpperCase();

  const rows: XlsxCell[][] = [
    [
      'Datum dokumenta',
      'Št. prevzemnice / dobavnice',
      'Dobavitelj',
      'Artikel',
      'Količina',
      'Enota',
      'Nabavna cena (€)',
      'Vrednost skupaj (€)',
      'Vhodni DDV (%)',
      'Osnova brez DDV (€)',
      'Vhodni DDV (€)',
      'Konto nabave',
      'Konto obveznosti',
      'Format',
    ],
  ];

  const journalRows: XlsxCell[][] = [
    ['Datum', 'Dokument', 'Dobavitelj', 'Konto', 'Opis', 'Debet (€)', 'Kredit (€)'],
  ];

  for (const d of list) {
    const byAccNetCents = new Map<string, number>();
    let docVatCents = 0;
    let docGrossCents = 0;

    for (const line of d.lines) {
      const menuItem = byId.get(line.menuItemId);
      const account = itemAccountMap[line.menuItemId] || suggestAccountForItem(menuItem);
      const lineTotalCents = Number.isFinite(line.lineTotalCents) ? Math.round(line.lineTotalCents!) : 0;
      const lineTotal = centsToNum(lineTotalCents);
      const metaVat = articleMetaMap[line.menuItemId]?.inputVatRate;
      const vatRate =
        metaVat !== undefined
          ? metaVat
          : menuItem?.taxCategory === 'exempt'
          ? 0
          : menuItem?.taxCategory === 'standard'
          ? 22
          : 9.5;
      const netCents = vatRate > 0 ? Math.round(lineTotalCents / (1 + vatRate / 100)) : lineTotalCents;
      const vatCents = lineTotalCents - netCents;

      byAccNetCents.set(account, (byAccNetCents.get(account) || 0) + netCents);
      docVatCents += vatCents;
      docGrossCents += lineTotalCents;

      rows.push([
        d.docDate,
        d.docNumber,
        d.supplier,
        line.itemName,
        line.qty,
        line.unit,
        centsToNum(line.unitCostCents || 0),
        lineTotal,
        vatRate,
        centsToNum(netCents),
        centsToNum(vatCents),
        account,
        '2200',
        headerPrefix,
      ]);
    }
    for (const [acc, valCents] of byAccNetCents.entries()) {
      journalRows.push([
        d.docDate,
        d.docNumber,
        d.supplier,
        acc,
        'Nabava materiala/blaga (neto)',
        centsToNum(valCents),
        0,
      ]);
    }
    if (docVatCents !== 0) {
      journalRows.push([
        d.docDate,
        d.docNumber,
        d.supplier,
        '1600',
        'Vstopni DDV',
        centsToNum(docVatCents),
        0,
      ]);
    }
    journalRows.push([
      d.docDate,
      d.docNumber,
      d.supplier,
      '2200',
      'Obveznost do dobavitelja',
      0,
      centsToNum(docGrossCents),
    ]);
  }

  downloadXlsx(`prejeti_racuni_${preset}_${fromDate || 'vse'}_${toDate || 'vse'}.xlsx`, [
    { name: `Prevzemnice (${headerPrefix})`, rows },
    { name: 'Temeljnica nabave', rows: journalRows },
  ]);
  return list.length;
}
