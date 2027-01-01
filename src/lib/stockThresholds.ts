export function validateStockThresholds(onHand: number, parLevel: number, lowStockAt: number): string | null {
  if (!Number.isFinite(onHand) || !Number.isFinite(parLevel) || !Number.isFinite(lowStockAt)) {
    return 'Vrednosti zaloge morajo biti veljavna števila.';
  }
  if (lowStockAt > parLevel) {
    return 'Prag opozorila ne sme biti višji od ciljne zaloge.';
  }
  if (onHand < 0 || parLevel < 0 || lowStockAt < 0) {
    return 'Vrednosti zaloge ne smejo biti negativne.';
  }
  return null;
}