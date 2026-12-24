// Polna varnostna kopija in obnova vseh lokalnih podatkov blagajne (Advantik Pisarna 2.4)

export interface BackupEnvelope {
  format: 'markecpos-backup';
  version: 1;
  exportedAt: string;
  keyCount: number;
  data: Record<string, string>;
}

const BACKUP_PREFIX = 'markecpos_';

function isAppStorageKey(key: string): boolean {
  return key.startsWith(BACKUP_PREFIX) || key.startsWith('counter_pos_') || key.startsWith('bistro_lipa_');
}

export function buildFullBackupPayload(): BackupEnvelope {
  const data: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key || !isAppStorageKey(key)) continue;
    const val = window.localStorage.getItem(key);
    if (val !== null) {
      data[key] = val;
    }
  }
  return {
    format: 'markecpos-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    keyCount: Object.keys(data).length,
    data,
  };
}

export function downloadFullBackupJSON(): { keyCount: number; bytes: number; filename: string } {
  const payload = buildFullBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `markecpos_varnostna_kopija_${datePart}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { keyCount: payload.keyCount, bytes: blob.size, filename };
}

export function restoreFullBackupJSON(rawText: string): {
  restoredKeys: number;
  exportedAt: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Datoteka ni veljaven JSON zapis varnostne kopije.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Neveljavna struktura varnostne kopije.');
  }

  const obj = parsed as Partial<BackupEnvelope>;
  if (obj.format !== 'markecpos-backup' || !obj.data || typeof obj.data !== 'object') {
    throw new Error('Izbrana datoteka ni varnostna kopija markecpos.');
  }

  const entries = Object.entries(obj.data).filter(
    ([k, v]) => isAppStorageKey(k) && typeof v === 'string'
  );
  if (entries.length === 0) {
    throw new Error('Varnostna kopija ne vsebuje nobenih uporabnih zapisov.');
  }

  for (const [k, v] of entries) {
    window.localStorage.setItem(k, v);
  }

  return {
    restoredKeys: entries.length,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
  };
}
