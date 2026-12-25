export function pluralGuests(count: number): string {
  if (count === 1) return 'gost';
  if (count === 2) return 'gosta';
  if (count <= 4) return 'gosti';
  return 'gostov';
}

export function pluralPeople(count: number): string {
  if (count === 1) return 'oseba';
  if (count === 2) return 'osebi';
  if (count <= 4) return 'osebe';
  return 'oseb';
}