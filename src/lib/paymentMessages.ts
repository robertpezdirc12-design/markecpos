import { formatCents } from './totals';

export function cashShortfallMessage(
  tenderedCents: number,
  remainingCents: number
): string {
  if (tenderedCents >= remainingCents) return '';
  if (tenderedCents <= 0) return 'Vnesite znesek gotovine.';
  return `Manjka ${formatCents(remainingCents - tenderedCents)}; potrebujete najmanj ${formatCents(
    remainingCents
  )}.`;
}