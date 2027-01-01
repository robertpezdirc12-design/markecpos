import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  onSnapshotsInSync,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { noteCloudWriteFailed, noteCloudWriteStarted } from './lib/syncMonitor';
import type {
  AttendanceRecord,
  WorkTimeEntry,
  Category,
  Customer,
  DeliveryNote,
  DiscountRule,
  MenuItem,
  ModifierGroup,
  Operator,
  Order,
  Reservation,
  RestaurantSettings,
  RestaurantTable,
  Shift,
  StockLogEntry,
  WaitlistEntry,
} from './types';

export interface WorkspaceSeedData {
  settings: RestaurantSettings;
  operators: Operator[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  tables: RestaurantTable[];
  customers: Customer[];
  shifts: Shift[];
  orders: Order[];
  orderHistory: Order[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  discountRules: DiscountRule[];
  stockLog: StockLogEntry[];
  deliveryNotes?: DeliveryNote[];
  attendance?: AttendanceRecord[];
  workTimeEntries?: WorkTimeEntry[];
}

export interface WorkspaceCallbacks {
  onSettings: (settings: RestaurantSettings) => void;
  onOperators: (operators: Operator[]) => void;
  onCategories: (categories: Category[]) => void;
  onModifierGroups: (groups: ModifierGroup[]) => void;
  onDiscountRules: (rules: DiscountRule[]) => void;
  onMenuItems: (items: MenuItem[]) => void;
  onTables: (tables: RestaurantTable[]) => void;
  onOrders: (orders: Order[]) => void;
  onOrderHistory: (history: Order[]) => void;
  onShifts: (shifts: Shift[]) => void;
  onCustomers: (customers: Customer[]) => void;
  onReservations: (reservations: Reservation[]) => void;
  onWaitlist: (waitlist: WaitlistEntry[]) => void;
  onStockLog: (log: StockLogEntry[]) => void;
  onDeliveryNotes?: (notes: DeliveryNote[]) => void;
  onAttendance?: (records: AttendanceRecord[]) => void;
  onWorkTimeEntries?: (entries: WorkTimeEntry[]) => void;
}

export type ConfigKind =
  | 'settings'
  | 'operators'
  | 'categories'
  | 'modifierGroups'
  | 'discountRules';

export type SubCollectionName =
  | 'menuItems'
  | 'tables'
  | 'orders'
  | 'orderHistory'
  | 'shifts'
  | 'customers'
  | 'reservations'
  | 'waitlist'
  | 'stockLog'
  | 'deliveryNotes'
  | 'attendance'
  | 'workTimeEntries';

export function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function stripMeta<T>(raw: Record<string, unknown>): T {
  const copy = { ...raw };
  delete copy.ownerId;
  delete copy.updatedAt;
  return copy as T;
}

function safeTimeMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function workspaceDocRef(uid: string) {
  return doc(db, 'workspaces', uid);
}

function subColRef(uid: string, name: SubCollectionName) {
  return collection(db, 'workspaces', uid, name);
}

function configDocRef(uid: string, kind: ConfigKind) {
  return doc(db, 'workspaces', uid, 'config', kind);
}

/** Zapiše celotno začetno stanje delovnega prostora v oblak (po serijah <= 350 zapisov). */
export async function seedWorkspaceData(
  uid: string,
  data: WorkspaceSeedData
): Promise<void> {
  const rootPath = `workspaces/${uid}`;
  noteCloudWriteStarted();
  try {
    const rootSnap = await getDoc(workspaceDocRef(uid));
    const restaurantName = (data.settings.name || 'Bistro Lipa').slice(0, 120);
    if (!rootSnap.exists()) {
      await setDoc(workspaceDocRef(uid), {
        ownerId: uid,
        restaurantName,
        seededAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        workspaceDocRef(uid),
        {
          ownerId: uid,
          restaurantName,
          seededAt: new Date().toISOString(),
          createdAt: rootSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    const ops: Array<{ path: string; payload: Record<string, unknown> }> = [
      {
        path: `workspaces/${uid}/config/settings`,
        payload: {
          ownerId: uid,
          kind: 'settings',
          data: stripUndefined(data.settings),
          updatedAt: serverTimestamp(),
        },
      },
      {
        path: `workspaces/${uid}/config/operators`,
        payload: {
          ownerId: uid,
          kind: 'operators',
          items: stripUndefined(data.operators),
          updatedAt: serverTimestamp(),
        },
      },
      {
        path: `workspaces/${uid}/config/categories`,
        payload: {
          ownerId: uid,
          kind: 'categories',
          items: stripUndefined(data.categories),
          updatedAt: serverTimestamp(),
        },
      },
      {
        path: `workspaces/${uid}/config/modifierGroups`,
        payload: {
          ownerId: uid,
          kind: 'modifierGroups',
          items: stripUndefined(data.modifierGroups),
          updatedAt: serverTimestamp(),
        },
      },
      {
        path: `workspaces/${uid}/config/discountRules`,
        payload: {
          ownerId: uid,
          kind: 'discountRules',
          items: stripUndefined(data.discountRules),
          updatedAt: serverTimestamp(),
        },
      },
    ];

    const pushCollection = <T extends { id: string }>(
      colName: SubCollectionName,
      items: T[],
      maxItems: number
    ) => {
      for (const item of items.slice(0, maxItems)) {
        const docId = sanitizeDocId(item.id);
        ops.push({
          path: `workspaces/${uid}/${colName}/${docId}`,
          payload: {
            ...stripUndefined(item as unknown as Record<string, unknown>),
            id: docId,
            ownerId: uid,
            updatedAt: serverTimestamp(),
          },
        });
      }
    };

    pushCollection('menuItems', data.menuItems, 1500);
    pushCollection('tables', data.tables, 100);
    pushCollection('customers', data.customers, 200);
    pushCollection('shifts', data.shifts, 60);
    pushCollection('orders', data.orders, 200);
    pushCollection('orderHistory', data.orderHistory, 250);
    pushCollection('reservations', data.reservations, 200);
    pushCollection('waitlist', data.waitlist, 100);
    pushCollection('stockLog', data.stockLog, 150);
    if (Array.isArray(data.deliveryNotes) && data.deliveryNotes.length > 0) {
      pushCollection('deliveryNotes', data.deliveryNotes, 200);
    }
    if (Array.isArray(data.attendance) && data.attendance.length > 0) {
      pushCollection('attendance', data.attendance, 1500);
    }
    if (Array.isArray(data.workTimeEntries) && data.workTimeEntries.length > 0) {
      pushCollection('workTimeEntries', data.workTimeEntries, 1500);
    }

    const CHUNK = 350;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK)) {
        batch.set(doc(db, op.path), op.payload);
      }
      await batch.commit();
    }
  } catch (err) {
    noteCloudWriteFailed();
    handleFirestoreError(err, OperationType.WRITE, rootPath);
  }
}

/** Preveri, ali uporabnikov delovni prostor že obstaja; če ne, ga inicializira. */
export async function ensureWorkspaceExists(
  uid: string,
  initialData: WorkspaceSeedData
): Promise<boolean> {
  const path = `workspaces/${uid}`;
  let exists = false;
  try {
    const snap = await getDoc(workspaceDocRef(uid));
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (exists) {
    return false;
  }
  await seedWorkspaceData(uid, initialData);
  return true;
}

/** Shrani konfiguracijski dokument (nastavitve, operaterji, kategorije, dodatki, popusti). */
export async function saveConfigDoc(
  uid: string,
  kind: ConfigKind,
  value: RestaurantSettings | unknown[]
): Promise<void> {
  const path = `workspaces/${uid}/config/${kind}`;
  noteCloudWriteStarted();
  try {
    const payload =
      kind === 'settings'
        ? {
            ownerId: uid,
            kind,
            data: stripUndefined(value),
            updatedAt: serverTimestamp(),
          }
        : {
            ownerId: uid,
            kind,
            items: stripUndefined(value),
            updatedAt: serverTimestamp(),
          };
    await setDoc(configDocRef(uid, kind), payload);
  } catch (err) {
    noteCloudWriteFailed();
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/** Shrani posamezen dokument v podzbirki delovnega prostora. */
export async function upsertWorkspaceDoc<T extends { id: string }>(
  uid: string,
  colName: SubCollectionName,
  item: T
): Promise<void> {
  const docId = sanitizeDocId(item.id);
  const path = `workspaces/${uid}/${colName}/${docId}`;
  noteCloudWriteStarted();
  try {
    await setDoc(doc(db, path), {
      ...stripUndefined(item as unknown as Record<string, unknown>),
      id: docId,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    noteCloudWriteFailed();
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/** Shrani več dokumentov iste podzbirke v enem atomičnem zapisu. */
export async function upsertWorkspaceBatch<T extends { id: string }>(
  uid: string,
  colName: SubCollectionName,
  items: T[]
): Promise<void> {
  if (items.length === 0) return;
  const colPath = `workspaces/${uid}/${colName}`;
  noteCloudWriteStarted();
  try {
    const CHUNK = 350;
    for (let i = 0; i < items.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + CHUNK)) {
        const docId = sanitizeDocId(item.id);
        batch.set(doc(db, colPath, docId), {
          ...stripUndefined(item as unknown as Record<string, unknown>),
          id: docId,
          ownerId: uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    noteCloudWriteFailed();
    handleFirestoreError(err, OperationType.WRITE, colPath);
  }
}

/** Izbriše dokument iz podzbirke (če je potreben reset). */
export async function deleteWorkspaceDoc(
  uid: string,
  colName: SubCollectionName,
  id: string
): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `workspaces/${uid}/${colName}/${docId}`;
  noteCloudWriteStarted();
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    noteCloudWriteFailed();
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/** Izbriše vse obstoječe dokumente v podzbirki in znova zapiše demo seme. */
export async function resetWorkspaceInCloud(
  uid: string,
  seed: WorkspaceSeedData
): Promise<void> {
  const colNames: SubCollectionName[] = [
    'menuItems',
    'tables',
    'orders',
    'orderHistory',
    'shifts',
    'customers',
    'reservations',
    'waitlist',
    'stockLog',
    'deliveryNotes',
    'attendance',
    'workTimeEntries',
  ];
  noteCloudWriteStarted();
  try {
    for (const colName of colNames) {
      const q = query(subColRef(uid, colName), where('ownerId', '==', uid), limit(1500));
      const snap = await getDocs(q);
      if (snap.empty) continue;
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 350) {
        const batch = writeBatch(db);
        for (const d of docs.slice(i, i + 350)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
    }
    await seedWorkspaceData(uid, seed);
  } catch (err) {
    noteCloudWriteFailed();
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${uid}`);
  }
}

/** Naroči se na sprotno sinhronizacijo delovnega prostora med vsemi napravami. */
export function subscribeWorkspace(
  uid: string,
  callbacks: WorkspaceCallbacks,
  onSyncError?: (err: Error) => void
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const reportError = (err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      if (onSyncError && wrapped instanceof Error) {
        onSyncError(wrapped);
      }
    }
  };

  // Konfiguracijski dokumenti
  const cfgPath = `workspaces/${uid}/config`;
  const cfgQuery = query(collection(db, cfgPath), where('ownerId', '==', uid), limit(10));
  unsubs.push(
    onSnapshot(
      cfgQuery,
      (snap) => {
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (docSnap.id === 'settings' && d.data) {
            callbacks.onSettings(d.data as RestaurantSettings);
          } else if (docSnap.id === 'operators' && Array.isArray(d.items)) {
            callbacks.onOperators(d.items as Operator[]);
          } else if (docSnap.id === 'categories' && Array.isArray(d.items)) {
            callbacks.onCategories(d.items as Category[]);
          } else if (docSnap.id === 'modifierGroups' && Array.isArray(d.items)) {
            callbacks.onModifierGroups(d.items as ModifierGroup[]);
          } else if (docSnap.id === 'discountRules' && Array.isArray(d.items)) {
            callbacks.onDiscountRules(d.items as DiscountRule[]);
          }
        });
      },
      (err) => reportError(err, OperationType.LIST, cfgPath)
    )
  );

  // Sprotne operativne podzbirke
  const attachLive = <T>(
    colName: SubCollectionName,
    maxLimit: number,
    onData: (rows: T[]) => void
  ) => {
    const path = `workspaces/${uid}/${colName}`;
    const q = query(subColRef(uid, colName), where('ownerId', '==', uid), limit(maxLimit));
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => stripMeta<T>(d.data()));
          onData(rows);
        },
        (err) => reportError(err, OperationType.LIST, path)
      )
    );
  };

  attachLive<MenuItem>('menuItems', 1500, callbacks.onMenuItems);
  attachLive<RestaurantTable>('tables', 100, (rows) => {
    callbacks.onTables([...rows].sort((a, b) => a.number - b.number));
  });
  attachLive<Order>('orders', 200, (rows) => {
    callbacks.onOrders(
      [...rows].sort((a, b) => safeTimeMs(b.openedAt) - safeTimeMs(a.openedAt))
    );
  });
  attachLive<Shift>('shifts', 60, (rows) => {
    callbacks.onShifts(
      [...rows].sort((a, b) => safeTimeMs(b.openedAt) - safeTimeMs(a.openedAt))
    );
  });
  attachLive<Customer>('customers', 200, callbacks.onCustomers);
  attachLive<Reservation>('reservations', 200, callbacks.onReservations);
  attachLive<WaitlistEntry>('waitlist', 100, callbacks.onWaitlist);
  attachLive<StockLogEntry>('stockLog', 150, (rows) => {
    callbacks.onStockLog(
      [...rows].sort((a, b) => safeTimeMs(b.timestamp) - safeTimeMs(a.timestamp))
    );
  });
  if (callbacks.onDeliveryNotes) {
    const cb = callbacks.onDeliveryNotes;
    attachLive<DeliveryNote>('deliveryNotes', 200, (rows) => {
      cb(
        [...rows].sort((a, b) => safeTimeMs(b.receivedAt) - safeTimeMs(a.receivedAt))
      );
    });
  }
  if (callbacks.onAttendance) {
    const cb = callbacks.onAttendance;
    attachLive<AttendanceRecord>('attendance', 1500, (rows) => {
      cb(
        [...rows].sort((a, b) => safeTimeMs(b.clockIn) - safeTimeMs(a.clockIn))
      );
    });
  }
  if (callbacks.onWorkTimeEntries) {
    const cb = callbacks.onWorkTimeEntries;
    attachLive<WorkTimeEntry>('workTimeEntries', 1500, (rows) => {
      cb(
        [...rows].sort(
          (a, b) =>
            (b.date || '').localeCompare(a.date || '') ||
            (b.createdAt || '').localeCompare(a.createdAt || '')
        )
      );
    });
  }

  // Zgodovina naročil (enkratno branje za poročila — varčuje s kvoto)
  const histPath = `workspaces/${uid}/orderHistory`;
  getDocs(query(subColRef(uid, 'orderHistory'), where('ownerId', '==', uid), limit(250)))
    .then((snap) => {
      const rows = snap.docs.map((d) => stripMeta<Order>(d.data()));
      callbacks.onOrderHistory(
        [...rows].sort((a, b) => safeTimeMs(b.openedAt) - safeTimeMs(a.openedAt))
      );
    })
    .catch((err) => reportError(err, OperationType.LIST, histPath));

  return () => {
    for (const u of unsubs) u();
  };
}

/** Pokliče onSynced vsakič, ko so vsi lokalni zapiri potrjeni s strani strežnika. */
export function subscribeServerSync(onSynced: () => void): Unsubscribe {
  return onSnapshotsInSync(db, () => onSynced());
}
