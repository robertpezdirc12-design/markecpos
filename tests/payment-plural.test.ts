import { describe, expect, it } from 'vitest';
import { cashShortfallMessage } from '../src/lib/paymentMessages';
import {
  pluralActiveTickets,
  pluralAdjustedPrices,
  pluralAlerts,
  pluralArticles,
  pluralClosedInvoices,
  pluralDays,
  pluralDeliveryNotes,
  pluralGroups,
  pluralGuests,
  pluralInvoices,
  pluralOpenOrders,
  pluralOrders,
  pluralPeople,
  pluralRecords,
  pluralTables,
  pluralWaitingGroups,
} from '../src/lib/plural';

describe('cash shortfall message', () => {
  it('shows the missing amount when cash is too low', () => {
    expect(cashShortfallMessage(100, 650)).toBe(
      'Manjka 5,50 €; potrebujete najmanj 6,50 €.'
    );
  });

  it('asks for an amount when nothing was tendered', () => {
    expect(cashShortfallMessage(0, 650)).toBe('Vnesite znesek gotovine.');
  });

  it('is silent when cash covers the remaining amount', () => {
    expect(cashShortfallMessage(650, 650)).toBe('');
    expect(cashShortfallMessage(700, 650)).toBe('');
  });
});

describe('plural forms', () => {
  it('uses correct guest forms', () => {
    expect(pluralGuests(1)).toBe('gost');
    expect(pluralGuests(2)).toBe('gosta');
    expect(pluralGuests(3)).toBe('gostje');
    expect(pluralGuests(4)).toBe('gostje');
    expect(pluralGuests(5)).toBe('gostov');
    expect(pluralGuests(101)).toBe('gost');
    expect(pluralGuests(102)).toBe('gosta');
    expect(pluralGuests(112)).toBe('gostov');
  });

  it('uses correct person and table forms', () => {
    expect(pluralPeople(1)).toBe('oseba');
    expect(pluralPeople(2)).toBe('osebi');
    expect(pluralPeople(3)).toBe('osebe');
    expect(pluralPeople(4)).toBe('osebe');
    expect(pluralPeople(5)).toBe('oseb');
    expect(pluralPeople(101)).toBe('oseba');
    expect(pluralPeople(112)).toBe('oseb');

    expect(pluralTables(1)).toBe('miza');
    expect(pluralTables(2)).toBe('mize');
    expect(pluralTables(3)).toBe('mize');
    expect(pluralTables(4)).toBe('mize');
    expect(pluralTables(5)).toBe('miz');
    expect(pluralTables(102)).toBe('mize');
  });

  it('uses correct article forms', () => {
    expect(pluralArticles(1)).toBe('artikel');
    expect(pluralArticles(2)).toBe('artikla');
    expect(pluralArticles(3)).toBe('artikla');
    expect(pluralArticles(4)).toBe('artikla');
    expect(pluralArticles(5)).toBe('artiklov');
    expect(pluralArticles(101)).toBe('artikel');
    expect(pluralArticles(112)).toBe('artiklov');
  });

  it('handles mod-100 Slovenian plural forms for days, invoices, orders, records, alerts, delivery notes, and waiting groups', () => {
    expect(pluralDays(0)).toBe('dni');
    expect(pluralDays(1)).toBe('dan');
    expect(pluralDays(2)).toBe('dneva');
    expect(pluralDays(3)).toBe('dnevi');
    expect(pluralDays(4)).toBe('dnevi');
    expect(pluralDays(5)).toBe('dni');
    expect(pluralDays(11)).toBe('dni');
    expect(pluralDays(101)).toBe('dan');
    expect(pluralDays(102)).toBe('dneva');
    expect(pluralDays(112)).toBe('dni');

    expect(pluralInvoices(1)).toBe('račun');
    expect(pluralInvoices(2)).toBe('računa');
    expect(pluralInvoices(3)).toBe('računi');
    expect(pluralInvoices(5)).toBe('računov');
    expect(pluralInvoices(101)).toBe('račun');

    expect(pluralOrders(1)).toBe('naročilo');
    expect(pluralOrders(2)).toBe('naročili');
    expect(pluralOrders(4)).toBe('naročila');
    expect(pluralOrders(14)).toBe('naročil');

    expect(pluralRecords(1)).toBe('zapis');
    expect(pluralRecords(2)).toBe('zapisa');
    expect(pluralRecords(3)).toBe('zapisi');
    expect(pluralRecords(5)).toBe('zapisov');

    expect(pluralAlerts(1)).toBe('opozorilo');
    expect(pluralAlerts(2)).toBe('opozorili');
    expect(pluralAlerts(4)).toBe('opozorila');
    expect(pluralAlerts(5)).toBe('opozoril');

    expect(pluralDeliveryNotes(1)).toBe('dobavnica');
    expect(pluralDeliveryNotes(2)).toBe('dobavnici');
    expect(pluralDeliveryNotes(3)).toBe('dobavnice');
    expect(pluralDeliveryNotes(5)).toBe('dobavnic');

    expect(pluralWaitingGroups(1)).toBe('čakajoča skupina');
    expect(pluralWaitingGroups(2)).toBe('čakajoči skupini');
    expect(pluralWaitingGroups(3)).toBe('čakajoče skupine');
    expect(pluralWaitingGroups(5)).toBe('čakajočih skupin');

    expect(pluralOpenOrders(1)).toBe('odprto naročilo');
    expect(pluralOpenOrders(2)).toBe('odprti naročili');
    expect(pluralOpenOrders(3)).toBe('odprta naročila');
    expect(pluralOpenOrders(5)).toBe('odprtih naročil');
    expect(pluralOpenOrders(101)).toBe('odprto naročilo');
    expect(pluralOpenOrders(112)).toBe('odprtih naročil');

    expect(pluralActiveTickets(1)).toBe('aktiven listek');
    expect(pluralActiveTickets(2)).toBe('aktivna listka');
    expect(pluralActiveTickets(4)).toBe('aktivni listki');
    expect(pluralActiveTickets(5)).toBe('aktivnih listkov');
    expect(pluralActiveTickets(102)).toBe('aktivna listka');

    expect(pluralAdjustedPrices(1)).toBe('prilagojena cena');
    expect(pluralAdjustedPrices(2)).toBe('prilagojeni ceni');
    expect(pluralAdjustedPrices(4)).toBe('prilagojene cene');
    expect(pluralAdjustedPrices(5)).toBe('prilagojenih cen');
    expect(pluralAdjustedPrices(101)).toBe('prilagojena cena');
    expect(pluralAdjustedPrices(112)).toBe('prilagojenih cen');

    expect(pluralGroups(0)).toBe('skupin');
    expect(pluralGroups(1)).toBe('skupina');
    expect(pluralGroups(2)).toBe('skupini');
    expect(pluralGroups(3)).toBe('skupine');
    expect(pluralGroups(5)).toBe('skupin');
    expect(pluralGroups(101)).toBe('skupina');
    expect(pluralGroups(112)).toBe('skupin');

    expect(pluralClosedInvoices(0)).toBe('zaključenih računov');
    expect(pluralClosedInvoices(1)).toBe('zaključen račun');
    expect(pluralClosedInvoices(2)).toBe('zaključena računa');
    expect(pluralClosedInvoices(4)).toBe('zaključeni računi');
    expect(pluralClosedInvoices(5)).toBe('zaključenih računov');
    expect(pluralClosedInvoices(102)).toBe('zaključena računa');
    expect(pluralClosedInvoices(112)).toBe('zaključenih računov');
  });
});