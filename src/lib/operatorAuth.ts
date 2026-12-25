import { AttendanceRecord, Operator } from '../types';

/** Najde aktivnega operaterja po 4-znamenkasti PIN kodi. */
export function findOperatorByPin(
  operators: Operator[],
  pin: string,
  selectedOperatorId?: string | null
): Operator | null {
  const code = pin.replace(/\D/g, '');
  if (code.length !== 4) return null;
  return (
    operators.find(
      (op) =>
        op.active &&
        op.pin === code &&
        (!selectedOperatorId || op.id === selectedOperatorId)
    ) ?? null
  );
}

/** Uporabniki, ki so trenutno v delovnem času (za hitro prijava). */
export function getClockedInOperatorIds(attendance: AttendanceRecord[]): Set<string> {
  return new Set(
    attendance
      .filter((a) => a.state !== 'completed')
      .map((a) => a.operatorId)
  );
}

/** Hitra prijava naj bo na vrhu, nato ostali po imenu. */
export function sortOperatorsForLogin(
  operators: Operator[],
  clockedInIds: Set<string>
): Operator[] {
  return [...operators]
    .filter((op) => op.active)
    .sort((a, b) => {
      const aActive = clockedInIds.has(a.id) ? 0 : 1;
      const bActive = clockedInIds.has(b.id) ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return a.name.localeCompare(b.name, 'sl');
    });
}