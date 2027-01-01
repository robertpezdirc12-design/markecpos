import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import forge from 'node-forge';
import { getFirebaseProjectId, getFirestoreDatabaseId } from './serverFirebaseAuth.js';

export interface TenantCertMetadata {
  configured: true;
  country: 'SI' | 'HR';
  fileName: string;
  subjectName: string;
  issuerName: string;
  serialNumber: string;
  validFrom: string;
  validTo: string;
  daysUntilExpiry: number;
  expired: boolean;
  uploadedAt: string;
  algorithm: string;
}

interface EncryptedVaultRecord {
  version: 1;
  iv: string;
  tag: string;
  ciphertext: string;
  metadata: TenantCertMetadata;
}

interface DecryptedVaultPayload {
  p12Base64: string;
  password: string;
}

function resolveVaultDir(): string {
  const envDir = (process.env.FISCAL_VAULT_DIR || '').trim();
  if (envDir) return path.resolve(envDir);
  // Vercel serverless filesystem is read-only except /tmp
  if (process.env.VERCEL) return '/tmp/fiscal_vault';
  return path.resolve(process.cwd(), '.fiscal_vault');
}

const VAULT_DIR = resolveVaultDir();
const MAX_CERT_BYTES = 256 * 1024; // 256 KB max for .p12/.pfx uploads

// Ephemeral fallback key when FISCAL_VAULT_KEY is unset in dev; warns on first use.
let cachedVaultKey: Buffer | null = null;
let warnedMissingVaultKey = false;

export function isVaultKeyPersistent(): boolean {
  return Boolean((process.env.FISCAL_VAULT_KEY || '').trim());
}

function getVaultMasterKey(): Buffer {
  if (cachedVaultKey) return cachedVaultKey;
  const envKey = (process.env.FISCAL_VAULT_KEY || '').trim();
  if (envKey) {
    // Derive a fixed 32-byte key from any user-provided secret via SHA-256
    cachedVaultKey = crypto.createHash('sha256').update(envKey).digest();
    return cachedVaultKey;
  }
  if (!warnedMissingVaultKey) {
    warnedMissingVaultKey = true;
    console.warn(
      '[fiscal-vault] FISCAL_VAULT_KEY is not set; using an ephemeral in-memory key for this session. Set FISCAL_VAULT_KEY in production secrets for persistence across restarts.'
    );
  }
  cachedVaultKey = crypto.randomBytes(32);
  return cachedVaultKey;
}

function ensureVaultDir(): void {
  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true, mode: 0o700 });
  }
}

function getTenantVaultPath(uid: string): string {
  const safeHash = crypto.createHash('sha256').update(`tenant:${uid}`).digest('hex');
  const resolved = path.resolve(VAULT_DIR, `${safeHash}.vault.json`);
  if (!resolved.startsWith(VAULT_DIR + path.sep)) {
    throw new Error('Neveljavna pot trezorja.');
  }
  return resolved;
}

// ---- Optional Firestore REST vault backend (used on Vercel where /tmp is ephemeral) ----
// Stores only the AES-256-GCM encrypted record under fiscalVault/{uid}; access is restricted
// by Firestore rules to the signed-in owner (request.auth.uid == uid).

function shouldUseFirestoreVault(token?: string | null): boolean {
  if (!token) return false;
  return Boolean(process.env.VERCEL || process.env.FISCAL_VAULT_BACKEND === 'firestore');
}

function firestoreVaultDocUrl(uid: string): string {
  const projectId = getFirebaseProjectId();
  const dbId = encodeURIComponent(getFirestoreDatabaseId());
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbId}/documents/fiscalVault/${encodeURIComponent(uid)}`;
}

async function readVaultRecordFromFirestore(
  uid: string,
  token: string
): Promise<EncryptedVaultRecord | null> {
  const res = await fetch(firestoreVaultDocUrl(uid), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore vault read failed (HTTP ${res.status}).`);
  const doc = (await res.json()) as {
    fields?: { record?: { stringValue?: string } };
  };
  const raw = doc.fields?.record?.stringValue;
  if (!raw) return null;
  return JSON.parse(raw) as EncryptedVaultRecord;
}

async function writeVaultRecordToFirestore(
  uid: string,
  record: EncryptedVaultRecord,
  token: string
): Promise<void> {
  const url = `${firestoreVaultDocUrl(uid)}?updateMask.fieldPaths=record`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: { record: { stringValue: JSON.stringify(record) } },
    }),
  });
  if (!res.ok) throw new Error(`Firestore vault write failed (HTTP ${res.status}).`);
}

async function deleteVaultRecordFromFirestore(uid: string, token: string): Promise<boolean> {
  const res = await fetch(firestoreVaultDocUrl(uid), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Firestore vault delete failed (HTTP ${res.status}).`);
  return true;
}

async function readStoredRecord(
  uid: string,
  token?: string | null
): Promise<EncryptedVaultRecord | null> {
  if (shouldUseFirestoreVault(token) && token) {
    try {
      const rec = await readVaultRecordFromFirestore(uid, token);
      if (rec) return rec;
    } catch (err) {
      console.warn('[fiscal-vault] Firestore read failed, trying local vault:', err);
    }
  }
  try {
    const filePath = getTenantVaultPath(uid);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as EncryptedVaultRecord;
  } catch {
    return null;
  }
}

async function writeStoredRecord(
  uid: string,
  record: EncryptedVaultRecord,
  token?: string | null
): Promise<void> {
  if (shouldUseFirestoreVault(token) && token) {
    try {
      await writeVaultRecordToFirestore(uid, record, token);
      return;
    } catch (err) {
      console.warn('[fiscal-vault] Firestore write failed, falling back to local vault:', err);
    }
  }
  ensureVaultDir();
  fs.writeFileSync(getTenantVaultPath(uid), JSON.stringify(record), { mode: 0o600 });
}

async function deleteStoredRecord(uid: string, token?: string | null): Promise<boolean> {
  let deleted = false;
  if (shouldUseFirestoreVault(token) && token) {
    try {
      deleted = await deleteVaultRecordFromFirestore(uid, token);
    } catch (err) {
      console.warn('[fiscal-vault] Firestore delete failed:', err);
    }
  }
  try {
    const filePath = getTenantVaultPath(uid);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      deleted = true;
    }
  } catch {
    // ignore local cleanup errors
  }
  return deleted;
}

function formatDn(attrs: forge.pki.CertificateField[]): string {
  const cn = attrs.find((a) => a.shortName === 'CN')?.value;
  const org = attrs.find((a) => a.shortName === 'O')?.value;
  if (cn && org && cn !== org) return `${cn} (${org})`;
  if (cn) return String(cn);
  if (org) return String(org);
  return (
    attrs
      .map((a) => `${a.shortName || a.name}=${a.value}`)
      .filter(Boolean)
      .join(', ')
      .slice(0, 180) || 'Neznani imetnik'
  );
}

function parseAndValidatePkcs12(
  p12Buffer: Buffer,
  password: string
): {
  cert: forge.pki.Certificate;
  privateKey: forge.pki.PrivateKey;
  algorithm: string;
} {
  if (p12Buffer.length === 0) {
    throw new Error('Datoteka potrdila je prazna.');
  }
  if (p12Buffer.length > MAX_CERT_BYTES) {
    throw new Error('Datoteka potrdila je prevelika (največ 256 KB).');
  }

  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const der = forge.util.createBuffer(p12Buffer.toString('binary'));
    const asn1 = forge.asn1.fromDer(der);
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password);
  } catch {
    throw new Error('Napačno geslo ali neveljavna datoteka .p12 / .pfx.');
  }

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
  const certBag = certBags.find((b) => b.cert);
  if (!certBag?.cert) {
    throw new Error('Datoteka ne vsebuje javnega X.509 digitalnega potrdila.');
  }

  const shroudedBags =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
      forge.pki.oids.pkcs8ShroudedKeyBag
    ] || [];
  const keyBags = p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [];
  const keyBag = shroudedBags.find((b) => b.key) || keyBags.find((b) => b.key);
  if (!keyBag?.key) {
    throw new Error('Datoteka ne vsebuje zasebnega ključa za podpisovanje računov.');
  }

  return {
    cert: certBag.cert,
    privateKey: keyBag.key,
    algorithm: 'RSA-SHA256',
  };
}

function encryptPayload(payload: DecryptedVaultPayload): {
  iv: string;
  tag: string;
  ciphertext: string;
} {
  const key = getVaultMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptPayload(record: EncryptedVaultRecord): DecryptedVaultPayload {
  const key = getVaultMasterKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(record.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(record.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as DecryptedVaultPayload;
}

function buildMetadata(
  cert: forge.pki.Certificate,
  country: 'SI' | 'HR',
  fileName: string,
  algorithm: string
): TenantCertMetadata {
  const now = Date.now();
  const validToMs = cert.validity.notAfter.getTime();
  const daysUntilExpiry = Math.ceil((validToMs - now) / (1000 * 60 * 60 * 24));
  const safeFileName =
    path.basename(fileName).replace(/[^\w.\- ]/g, '_').slice(0, 80) || 'potrdilo.p12';

  return {
    configured: true,
    country,
    fileName: safeFileName,
    subjectName: formatDn(cert.subject.attributes),
    issuerName: formatDn(cert.issuer.attributes),
    serialNumber: (cert.serialNumber || '').toUpperCase().slice(0, 64),
    validFrom: cert.validity.notBefore.toISOString(),
    validTo: cert.validity.notAfter.toISOString(),
    daysUntilExpiry,
    expired: validToMs < now,
    uploadedAt: new Date().toISOString(),
    algorithm,
  };
}

export async function saveTenantCertificate(params: {
  uid: string;
  country: 'SI' | 'HR';
  fileName: string;
  fileBase64: string;
  password: string;
  token?: string | null;
}): Promise<TenantCertMetadata> {
  const cleanBase64 = params.fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const maxBase64Len = Math.ceil((MAX_CERT_BYTES * 4) / 3) + 16;
  if (cleanBase64.length > maxBase64Len) {
    throw new Error('Datoteka potrdila je prevelika (največ 256 KB).');
  }
  const p12Buffer = Buffer.from(cleanBase64, 'base64');
  const { cert, algorithm } = parseAndValidatePkcs12(p12Buffer, params.password);
  const metadata = buildMetadata(cert, params.country, params.fileName, algorithm);
  const encrypted = encryptPayload({
    p12Base64: p12Buffer.toString('base64'),
    password: params.password,
  });

  const record: EncryptedVaultRecord = {
    version: 1,
    iv: encrypted.iv,
    tag: encrypted.tag,
    ciphertext: encrypted.ciphertext,
    metadata,
  };
  await writeStoredRecord(params.uid, record, params.token);
  return metadata;
}

export async function getTenantCertificateMetadata(
  uid: string,
  token?: string | null
): Promise<TenantCertMetadata | null> {
  try {
    const record = await readStoredRecord(uid, token);
    if (!record) return null;
    const validToMs = Date.parse(record.metadata.validTo);
    const daysUntilExpiry = Number.isNaN(validToMs)
      ? record.metadata.daysUntilExpiry
      : Math.ceil((validToMs - Date.now()) / (1000 * 60 * 60 * 24));
    return {
      ...record.metadata,
      daysUntilExpiry,
      expired: !Number.isNaN(validToMs) && validToMs < Date.now(),
    };
  } catch {
    return null;
  }
}

export async function deleteTenantCertificate(
  uid: string,
  token?: string | null
): Promise<boolean> {
  return deleteStoredRecord(uid, token);
}

async function loadDecryptedTenantCert(
  uid: string,
  token?: string | null
): Promise<{
  metadata: TenantCertMetadata;
  cert: forge.pki.Certificate;
  privateKey: forge.pki.PrivateKey;
}> {
  const record = await readStoredRecord(uid, token);
  if (!record) {
    throw new Error('Potrdilo za ta račun še ni naloženo.');
  }
  let decrypted: DecryptedVaultPayload;
  try {
    decrypted = decryptPayload(record);
  } catch {
    throw new Error(
      'Shranjenega potrdila ni mogoče odkleniti (strežniški šifrirni ključ se je spremenil). Prosimo, naložite datoteko .p12 znova.'
    );
  }
  const p12Buffer = Buffer.from(decrypted.p12Base64, 'base64');
  const parsed = parseAndValidatePkcs12(p12Buffer, decrypted.password);
  return {
    metadata: record.metadata,
    cert: parsed.cert,
    privateKey: parsed.privateKey,
  };
}

export async function testTenantCertificate(
  uid: string,
  token?: string | null
): Promise<{
  ok: boolean;
  metadata: TenantCertMetadata;
  signatureVerified: boolean;
  message: string;
}> {
  const { metadata, cert, privateKey } = await loadDecryptedTenantCert(uid, token);
  const challenge = `POS-CHECK|${metadata.serialNumber}|${new Date().toISOString()}`;
  const md = forge.md.sha256.create();
  md.update(challenge, 'utf8');

  const rsaKey = privateKey as forge.pki.rsa.PrivateKey;
  const rsaPub = cert.publicKey as forge.pki.rsa.PublicKey;
  const signature = rsaKey.sign(md);
  const verified = rsaPub.verify(md.digest().bytes(), signature);

  const expired = cert.validity.notAfter.getTime() < Date.now();
  return {
    ok: verified && !expired,
    metadata: {
      ...metadata,
      expired,
      daysUntilExpiry: Math.ceil(
        (cert.validity.notAfter.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      ),
    },
    signatureVerified: verified,
    message: !verified
      ? 'Zasebni in javni ključ se ne ujemata.'
      : expired
      ? 'Potrdilo je poteklo! Pridobite novo potrdilo prek eDavkov / FINA.'
      : 'Potrdilo je veljavno — podpis RSA-SHA256 uspešno preverjen.',
  };
}

export async function signWithTenantCertificate(
  uid: string,
  material: string,
  token?: string | null
): Promise<string> {
  const { privateKey } = await loadDecryptedTenantCert(uid, token);
  const md = forge.md.sha256.create();
  md.update(material, 'utf8');
  const rsaKey = privateKey as forge.pki.rsa.PrivateKey;
  const sigBytes = rsaKey.sign(md);
  return crypto.createHash('md5').update(Buffer.from(sigBytes, 'binary')).digest('hex');
}

export async function getTenantCertBundle(
  uid: string,
  token?: string | null
): Promise<{
  metadata: TenantCertMetadata;
  p12Buffer: Buffer;
  password: string;
  cert: forge.pki.Certificate;
  privateKey: forge.pki.PrivateKey;
}> {
  const record = await readStoredRecord(uid, token);
  if (!record) {
    throw new Error('Najprej naložite svoje digitalno potrdilo (.p12 / .pfx).');
  }
  const decrypted = decryptPayload(record);
  const p12Buffer = Buffer.from(decrypted.p12Base64, 'base64');
  const parsed = parseAndValidatePkcs12(p12Buffer, decrypted.password);
  return {
    metadata: record.metadata,
    p12Buffer,
    password: decrypted.password,
    cert: parsed.cert,
    privateKey: parsed.privateKey,
  };
}
