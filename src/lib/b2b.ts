/** B2B račun na podjetje zahteva vnesen naziv podjetja. */
export function validateB2bBuyerName(rawName: string | null | undefined): string | null {
  if (!rawName || !rawName.trim()) {
    return 'Za R1 / račun na podjetje vnesite naziv podjetja.';
  }
  return null;
}