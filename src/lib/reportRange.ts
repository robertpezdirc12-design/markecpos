export const MIN_REPORT_DATE = '2020-01-01';

export function customRangeError(customFrom: string, customTo: string, today: string): string {
  if (customFrom < MIN_REPORT_DATE || customTo < MIN_REPORT_DATE) {
    return 'Datum je pre-star. Najstarejši dovoljen datum je 01. 2020.';
  }
  if (customFrom > today) return 'Datum začetka ne sme biti v prihodnosti.';
  if (customTo > today) return 'Datum konca ne sme biti v prihodnosti.';
  if (customFrom > customTo) return 'Začetni datum mora biti pred končnim datumom ali enak.';
  return '';
}