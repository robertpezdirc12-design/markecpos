function slMod100(count: number): number {
  return Math.abs(Math.trunc(count)) % 100;
}

export function pluralGuests(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'gost';
  if (m === 2) return 'gosta';
  if (m === 3 || m === 4) return 'gostje';
  return 'gostov';
}

export function pluralPeople(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'oseba';
  if (m === 2) return 'osebi';
  if (m === 3 || m === 4) return 'osebe';
  return 'oseb';
}

export function pluralTables(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'miza';
  if (m === 2 || m === 3 || m === 4) return 'mize';
  return 'miz';
}

export function pluralArticles(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'artikel';
  if (m === 2 || m === 3 || m === 4) return 'artikla';
  return 'artiklov';
}

export function pluralChanges(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'sprememba';
  if (m === 2) return 'spremembi';
  if (m === 3 || m === 4) return 'spremembe';
  return 'sprememb';
}

export function pluralDays(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'dan';
  if (m === 2) return 'dneva';
  if (m === 3 || m === 4) return 'dnevi';
  return 'dni';
}

export function pluralOrders(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'naročilo';
  if (m === 2) return 'naročili';
  if (m === 3 || m === 4) return 'naročila';
  return 'naročil';
}

export function pluralInvoices(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'račun';
  if (m === 2) return 'računa';
  if (m === 3 || m === 4) return 'računi';
  return 'računov';
}

export function pluralRecords(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'zapis';
  if (m === 2) return 'zapisa';
  if (m === 3 || m === 4) return 'zapisi';
  return 'zapisov';
}

export function pluralAlerts(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'opozorilo';
  if (m === 2) return 'opozorili';
  if (m === 3 || m === 4) return 'opozorila';
  return 'opozoril';
}

export function pluralDeliveryNotes(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'dobavnica';
  if (m === 2) return 'dobavnici';
  if (m === 3 || m === 4) return 'dobavnice';
  return 'dobavnic';
}

export function pluralWaitingGroups(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'čakajoča skupina';
  if (m === 2) return 'čakajoči skupini';
  if (m === 3 || m === 4) return 'čakajoče skupine';
  return 'čakajočih skupin';
}

export function pluralOpenOrders(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'odprto naročilo';
  if (m === 2) return 'odprti naročili';
  if (m === 3 || m === 4) return 'odprta naročila';
  return 'odprtih naročil';
}

export function pluralActiveTickets(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'aktiven listek';
  if (m === 2) return 'aktivna listka';
  if (m === 3 || m === 4) return 'aktivni listki';
  return 'aktivnih listkov';
}

export function pluralAdjustedPrices(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'prilagojena cena';
  if (m === 2) return 'prilagojeni ceni';
  if (m === 3 || m === 4) return 'prilagojene cene';
  return 'prilagojenih cen';
}

export function pluralGroups(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'skupina';
  if (m === 2) return 'skupini';
  if (m === 3 || m === 4) return 'skupine';
  return 'skupin';
}

export function pluralClosedInvoices(count: number): string {
  const m = slMod100(count);
  if (m === 1) return 'zaključen račun';
  if (m === 2) return 'zaključena računa';
  if (m === 3 || m === 4) return 'zaključeni računi';
  return 'zaključenih računov';
}