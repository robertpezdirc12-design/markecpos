import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { map: Record<string, string>; expiresAt: number } | null = null;
let cachedProjectId: string | null = null;
let cachedDatabaseId: string | null = null;

function readAppletConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
  } catch {
    return {};
  }
}

export function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const envId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envId) {
    cachedProjectId = envId;
    return cachedProjectId;
  }
  const parsed = readAppletConfig();
  if (parsed.projectId) {
    cachedProjectId = parsed.projectId;
    return cachedProjectId;
  }
  // Public fallback matching firebase-applet-config.json (used when the file is not bundled)
  cachedProjectId = 'gen-lang-client-0922424526';
  return cachedProjectId;
}

export function getFirestoreDatabaseId(): string {
  if (cachedDatabaseId) return cachedDatabaseId;
  const envId = (process.env.FIRESTORE_DATABASE_ID || '').trim();
  if (envId) {
    cachedDatabaseId = envId;
    return cachedDatabaseId;
  }
  const parsed = readAppletConfig();
  cachedDatabaseId = parsed.firestoreDatabaseId || '(default)';
  return cachedDatabaseId;
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCerts.expiresAt) {
    return cachedCerts.map;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public certificates.');
  }
  const map = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Math.max(60, Math.min(86400, Number(match[1]))) : 3600;
  cachedCerts = { map, expiresAt: now + maxAgeSec * 1000 };
  return map;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const json = Buffer.from(normalized + pad, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

export async function verifyFirebaseIdToken(token: string | null): Promise<VerifiedFirebaseUser | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await fetchGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();

    const sigNorm = sigB64.replace(/-/g, '+').replace(/_/g, '/');
    const sigPad = sigNorm.length % 4 === 0 ? '' : '='.repeat(4 - (sigNorm.length % 4));
    const validSig = verifier.verify(pem, Buffer.from(sigNorm + sigPad, 'base64'));
    if (!validSig) return null;

    const payload = decodeBase64UrlJson<{
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    }>(payloadB64);

    const projectId = getFirebaseProjectId();
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (payload.email_verified !== true) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

export async function verifyFirebaseBearerToken(req: {
  headers?: Record<string, string | string[] | undefined>;
}): Promise<VerifiedFirebaseUser | null> {
  const raw = req.headers?.authorization;
  const authHeader = Array.isArray(raw) ? raw[0] || '' : raw || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
}
