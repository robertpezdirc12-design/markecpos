import { useSyncExternalStore } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { getSyncSnapshot, subscribeSync } from '../lib/syncMonitor';
import { pluralChanges } from '../lib/plural';

/**
 * Pasica o stanju povezave in sinhronizacije.
 * - Offline: opozorilo, da aplikacija dela na lokalnih podatkih in koliko
 *   sprememb čaka v vrsti (samodejno se pošljejo ob vrnitvi povezave).
 * - Ponovno povezano, a vrsta še ni potrjena: obvestilo o sinhronizaciji v toku.
 * - Online in vse potrjeno: ne prikaže se nič.
 */
export function OfflineBanner() {
  const { online, pendingWrites } = useSyncExternalStore(subscribeSync, getSyncSnapshot);

  if (online && pendingWrites === 0) return null;

  if (!online) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed top-2 left-1/2 -translate-x-1/2 z-[55] w-[calc(100%-1rem)] max-w-md pointer-events-none no-print"
      >
        <div className="pointer-events-auto flex items-start gap-3 p-3 rounded-lg border shadow-lg text-[14px] leading-[20px] bg-[#FFF2D1] text-[#825400] border-[#825400]/20">
          <CloudOff className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Brez povezave — delaš na lokalnih podatkih</p>
            <p className="mt-0.5 text-[13px]">
              {pendingWrites > 0
                ? `V vrsti: ${pendingWrites} ${pluralChanges(pendingWrites)}. Samodejna sinhronizacija ob vrnitvi povezave.`
                : 'Spremembe se samodejno sinhronizirajo, ko povezava ponovno zaživi.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-2 left-1/2 -translate-x-1/2 z-[55] w-[calc(100%-1rem)] max-w-md pointer-events-none no-print"
    >
      <div className="pointer-events-auto flex items-center gap-3 p-3 rounded-lg border shadow-lg text-[14px] leading-[20px] bg-white text-[#282824] border-[#DEDFD8]">
        <RefreshCw className="w-4 h-4 shrink-0 text-[#3D580B] animate-spin" />
        <p className="flex-1 font-medium">
          Ponovno povezano — sinhroniziram {pendingWrites} {pluralChanges(pendingWrites)}.
        </p>
      </div>
    </div>
  );
}
