/**
 * Spremlja stanje povezave in vrsto nepotrjenih zapisov v oblak.
 *
 * Vsa pisanja v Firestore gredo skozi cloudSync.ts, ki pred vsakim zapisom
 * pokliče noteCloudWriteStarted(), v primeru napake pa noteCloudWriteFailed().
 * Uspešno lokalno pisanje števca NE zmanjša — zmanjša ga šele markServerSynced(),
 * ki ga sproži onSnapshotsInSync (Firestore tako potrdi, da so vsi lokalni
 * zapiri prisli na strežnik). Ko je povezava izpadena, zapisi ostanejo v lokalni
 * vrsti (persistentLocalCache) in se samodejno pošljejo ob vrnitvi povezave —
 * števec zato ostane dvignjen in pasica kaže, koliko sprememb čaka.
 */

export interface SyncSnapshot {
  online: boolean;
  pendingWrites: number;
}

let online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
let pendingWrites = 0;
let snapshot: SyncSnapshot = { online, pendingWrites };
const listeners = new Set<() => void>();

function emit(): void {
  snapshot = { online, pendingWrites };
  for (const listener of listeners) {
    listener();
  }
}

let networkEventsBound = false;
function bindNetworkEvents(): void {
  if (networkEventsBound || typeof window === 'undefined') return;
  networkEventsBound = true;
  const setOnline = (next: boolean) => {
    if (online !== next) {
      online = next;
      emit();
    }
  };
  window.addEventListener('online', () => setOnline(true));
  window.addEventListener('offline', () => setOnline(false));
}

// Poslušalci se povežejo že ob nalaganju modula, da prehodi povezave ne utegnejo
// uiti pred prvim naročnikom (pasica).
bindNetworkEvents();

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Stabilen izsek za useSyncExternalStore (isti objekt, dokler se nič ne spremeni). */
export function getSyncSnapshot(): SyncSnapshot {
  return snapshot;
}

/** Pokliče se tik pred zapisom v oblak (cloudSync.ts). */
export function noteCloudWriteStarted(): void {
  pendingWrites += 1;
  emit();
}

/** Pokliče se, kadar zapis sploh ni bil sprejet (npr. napaka pravic) — iz vrste izpade. */
export function noteCloudWriteFailed(): void {
  if (pendingWrites > 0) {
    pendingWrites -= 1;
    emit();
  }
}

/** Firestore potrjuje, da so vsi lokalni zapiri prisli na strežnik (onSnapshotsInSync). */
export function markServerSynced(): void {
  if (online && pendingWrites > 0) {
    pendingWrites = 0;
    emit();
  }
}

export function resetSyncMonitorForTests(): void {
  online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  pendingWrites = 0;
  emit();
}
