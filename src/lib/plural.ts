export function pluralGuests(count: number): string {
  if (count === 1) return 'gost';
  if (count === 2) return 'gosta';
  if (count <= 4) return 'gostje';
  return 'gostov';
}

export function pluralPeople(count: number): string {
  if (count === 1) return 'oseba';
  if (count === 2) return 'osebi';
  if (count <= 4) return 'osebe';
  return 'oseb';
}

export function pluralTables(count: number): string {
  if (count === 1) return 'miza';
  if (count <= 4) return 'mize';
  return 'miz';
}

export function pluralArticles(count: number): string {
  if (count === 1) return 'artikel';
  if (count <= 4) return 'artikla';
  return 'artiklov';
}

export function pluralChanges(count: number): string {
  if (count === 1) return 'sprememba';
  if (count === 2) return 'spremembi';
  if (count <= 4) return 'spremembe';
  return 'sprememb';
}