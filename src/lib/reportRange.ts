export function customRangeError(customFrom: string, customTo: string, today: string): string {
  if (customFrom > today) return 'Datum začetka ne sme biti v prihodnosti.';
  if (customTo > today) return 'Datum konca ne sme biti v prihodnosti.';
  if (customFrom > customTo) return 'Začetni datum mora biti pred končnim datumom ali enak.';
  return '';
}