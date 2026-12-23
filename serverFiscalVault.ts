import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import forge from 'node-forge';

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

const VAULT_DIR = path.resolve(process.cwd(), '.fiscal_vault');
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

function formatDn(attrs: forge.pki.CertificateField[]): string {
  const cn = attrs.find((a) => a.shortName === 'CN')?.value;
  const org = attrs.find((a) => a.shortName === 'O')?.value;
  if (cn && org && cn !== org) return `${cn} (${org})`;
  if (cn) return String(cn);
  if (org) return String(org);
  return attrs
    .map((a) => `${a.shortName || a.name}=${a.value}`)
    .filter(Boolean)
    .join(', ')
    .slice(0, 180) || 'Neznani imetnik';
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

function encryptPayload(payload: DecryptedVaultPayload): { iv: string; tag: string; ciphertext: string } {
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
  const safeFileName = path.basename(fileName).replace(/[^\w.\- ]/g, '_').slice(0, 80) || 'potrdilo.p12';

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

export function saveTenantCertificate(params: {
  uid: string;
  country: 'SI' | 'HR';
  fileName: string;
  fileBase64: string;
  password: string;
}): TenantCertMetadata {
  const cleanBase64 = params.fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const p12Buffer = Buffer.from(cleanBase64, 'base64');
  const { cert, algorithm } = parseAndValidatePkcs12(p12Buffer, params.password);
  const metadata = buildMetadata(cert, params.country, params.fileName, algorithm);
  const encrypted = encryptPayload({
    p12Base64: p12Buffer.toString('base64'),
    password: params.password,
  });

  ensureVaultDir();
  const filePath = getTenantVaultPath(params.uid);
  const record: EncryptedVaultRecord = {
    version: 1,
    iv: encrypted.iv,
    tag: encrypted.tag,
    ciphertext: encrypted.ciphertext,
    metadata,
  };
  fs.writeFileSync(filePath, JSON.stringify(record), { mode: 0o600 });
  return metadata;
}

export function getTenantCertificateMetadata(uid: string): TenantCertMetadata | null {
  try {
    const filePath = getTenantVaultPath(uid);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const record = JSON.parse(raw) as EncryptedVaultRecord;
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

export function deleteTenantCertificate(uid: string): boolean {
  const filePath = getTenantVaultPath(uid);
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}

function loadDecryptedTenantCert(uid: string): {
  metadata: TenantCertMetadata;
  cert: forge.pki.Certificate;
  privateKey: forge.pki.PrivateKey;
} {
  const filePath = getTenantVaultPath(uid);
  if (!fs.existsSync(filePath)) {
    throw new Error('Potrdilo za ta račun še ni naloženo.');
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const record = JSON.parse(raw) as EncryptedVaultRecord;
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

export function testTenantCertificate(uid: string): {
  ok: boolean;
  metadata: TenantCertMetadata;
  signatureVerified: boolean;
  message: string;
} {
  const { metadata, cert, privateKey } = loadDecryptedTenantCert(uid);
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
      daysUntilExpiry: Math.ceil((cert.validity.notAfter.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
    },
    signatureVerified: verified,
    message: !verified
      ? 'Zasebni in javni ključ se ne ujemata.'
      : expired
      ? 'Potrdilo je poteklo! Pridobite novo potrdilo prek eDavkov / FINA.'
      : 'Potrdilo je veljavno — podpis RSA-SHA256 uspešno preverjen.',
  };
}

export function signWithTenantCertificate(uid: string, material: string): string {
  const { privateKey } = loadDecryptedTenantCert(uid);
  const md = forge.md.sha256.create();
  md.update(material, 'utf8');
  const rsaKey = privateKey as forge.pki.rsa.PrivateKey;
  const sigBytes = rsaKey.sign(md);
  return crypto.createHash('md5').update(Buffer.from(sigBytes, 'binary')).digest('hex');
}

export function getTenantCertBundle(uid: string): {
  metadata: TenantCertMetadata;
  p12Buffer: Buffer;
  password: string;
  cert: forge.pki.Certificate;
  privateKey: forge.pki.PrivateKey;
} {
  const filePath = getTenantVaultPath(uid);
  if (!fs.existsSync(filePath)) {
    throw new Error('Najprej naložite svoje digitalno potrdilo (.p12 / .pfx).');
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const record = JSON.parse(raw) as EncryptedVaultRecord;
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
