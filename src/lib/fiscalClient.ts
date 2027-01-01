import { auth } from '../firebase';
import { FiscalCountry, Order, RestaurantSettings } from '../types';
import { formatCountryFiscalNumber, getFiscalCountry, resolveOrderPaymentCode } from './fiscal';

export interface TenantCertMetadata {
  configured: true;
  country: FiscalCountry;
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

export interface FiscalServerStatus {
  online: boolean;
  env: 'test' | 'production';
  certConfigured: boolean;
  serverCertConfigured?: boolean;
  vaultKeyPersistent?: boolean;
  tenantCert?: TenantCertMetadata | null;
  fursEndpointConfigured: boolean;
  cisEndpointConfigured: boolean;
  mode: 'live_cert_ready' | 'sandbox_ready';
}

export interface FiscalSignResponse {
  ok: boolean;
  mode: 'demo' | 'live';
  signatureMode?: 'rsa_cert_signed' | 'sandbox_demo';
  country: FiscalCountry;
  fiscalReceiptNumber: string;
  zoi: string;
  eor: string;
  qrPayload: string;
  submittedAt: string;
  message?: string;
}

export interface FiscalXmlPreviewResponse {
  ok: boolean;
  country: FiscalCountry;
  schema: string;
  xml: string;
}

export interface TenantCertUploadResponse {
  ok: boolean;
  vaultKeyPersistent?: boolean;
  metadata?: TenantCertMetadata;
  message?: string;
  error?: string;
}

export interface TenantCertTestResponse {
  ok: boolean;
  signatureVerified: boolean;
  metadata?: TenantCertMetadata;
  message?: string;
  error?: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

function buildFiscalRequestPayload(order: Order, settings: RestaurantSettings) {
  const country = getFiscalCountry(settings);
  const fiscalReceiptNumber = order.fiscalReceiptNumber || formatCountryFiscalNumber(order.orderNumber, settings);
  return {
    country,
    fiscalReceiptNumber,
    orderNumber: order.orderNumber,
    documentType: order.documentType || 'invoice',
    originalOrderNumber: order.originalOrderNumber || undefined,
    originalZoi: order.originalZoi || undefined,
    issuedAtIso: order.closedAt || order.openedAt || new Date().toISOString(),
    companyName: settings.name,
    companyTaxId: settings.receiptTaxId || '',
    businessPremiseId: settings.businessPremiseId || (country === 'HR' ? 'POSL1' : 'PROSTOR-1'),
    deviceId: settings.deviceId || (country === 'HR' ? '1' : 'BLAG-1'),
    operatorName: order.operatorName,
    operatorTaxId: order.operatorTaxId || '',
    paymentCode: order.paymentCode || resolveOrderPaymentCode(order),
    taxRateReducedPercent: settings.taxRateReducedPercent ?? (country === 'HR' ? 13 : 9.5),
    taxRateStandardPercent: settings.taxRatePercent ?? (country === 'HR' ? 25 : 22),
    taxReducedBaseCents: order.taxReducedBaseCents ?? 0,
    taxReducedCents: order.taxReducedCents ?? 0,
    taxStandardBaseCents: order.taxStandardBaseCents ?? 0,
    taxStandardCents: order.taxStandardCents ?? 0,
    totalDueCents: order.totalDueCents,
    zoi: order.zoi || '',
    fiscalEnv: settings.fiscalEnv || 'sandbox',
  };
}

export interface BusinessPremiseInput {
  country: FiscalCountry;
  env: 'sandbox' | 'test' | 'production';
  companyTaxId: string;
  businessPremiseId: string;
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
  cadastralNumber: string;
  buildingNumber: string;
  buildingSectionNumber: string;
  workingHours: string;
  validityDate: string;
}

export async function sendFiscalEcho(
  country: FiscalCountry,
  env: 'test' | 'production'
): Promise<{ ok: boolean; endpoint?: string; echoReply?: string | null; message?: string; error?: string }> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/echo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ country, env }),
  });
  return (await res.json().catch(() => ({ ok: false, error: 'Napaka pri povezavi s strežnikom.' }))) as {
    ok: boolean;
    endpoint?: string;
    echoReply?: string | null;
    message?: string;
    error?: string;
  };
}

export async function previewBusinessPremiseXml(
  input: BusinessPremiseInput
): Promise<{ ok: boolean; signed?: boolean; schema?: string; xml?: string; error?: string }> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/premise/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(input),
  });
  return (await res.json().catch(() => ({ ok: false, error: 'Napaka pri pripravi XML.' }))) as {
    ok: boolean;
    signed?: boolean;
    schema?: string;
    xml?: string;
    error?: string;
  };
}

export async function registerBusinessPremise(
  input: BusinessPremiseInput
): Promise<{ ok: boolean; mode?: string; registeredAt?: string; message?: string; error?: string }> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/premise/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(input),
  });
  return (await res.json().catch(() => ({ ok: false, error: 'Napaka pri prijavi prostora.' }))) as {
    ok: boolean;
    mode?: string;
    registeredAt?: string;
    message?: string;
    error?: string;
  };
}

export async function fetchFiscalServerStatus(): Promise<FiscalServerStatus> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/fiscal/status', { headers });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()) as FiscalServerStatus;
  } catch {
    return {
      online: false,
      env: 'test',
      certConfigured: false,
      fursEndpointConfigured: false,
      cisEndpointConfigured: false,
      mode: 'sandbox_ready',
    };
  }
}

export async function uploadTenantCertificate(params: {
  country: FiscalCountry;
  fileName: string;
  fileBase64: string;
  password: string;
}): Promise<TenantCertUploadResponse> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/certificate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({ ok: false, error: 'Napaka strežnika.' }))) as TenantCertUploadResponse;
  if (!res.ok) {
    return { ok: false, error: data.error || `HTTP ${res.status}` };
  }
  return data;
}

export async function testTenantCertificateRemote(): Promise<TenantCertTestResponse> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/certificate/test', {
    method: 'POST',
    headers: { ...authHeaders },
  });
  const data = (await res.json().catch(() => ({
    ok: false,
    signatureVerified: false,
    error: 'Napaka strežnika.',
  }))) as TenantCertTestResponse;
  if (!res.ok && !data.error) {
    return { ok: false, signatureVerified: false, error: `HTTP ${res.status}` };
  }
  return data;
}

export async function deleteTenantCertificateRemote(): Promise<{ ok: boolean; error?: string }> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/certificate', {
    method: 'DELETE',
    headers: { ...authHeaders },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: data.error || `HTTP ${res.status}` };
  }
  return { ok: true };
}

async function extractApiError(res: Response, fallback: string): Promise<string> {
  const errText = await res.text().catch(() => '');
  if (!errText) return `${fallback} (HTTP ${res.status})`;
  try {
    const parsed = JSON.parse(errText) as { error?: unknown };
    if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim();
  } catch {
    // not JSON, fall back to raw text
  }
  return errText;
}

export async function requestFiscalSign(
  order: Order,
  settings: RestaurantSettings
): Promise<FiscalSignResponse> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(buildFiscalRequestPayload(order, settings)),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, 'Napaka strežnika'));
  }
  return (await res.json()) as FiscalSignResponse;
}

export async function requestFiscalXmlPreview(
  order: Order,
  settings: RestaurantSettings
): Promise<FiscalXmlPreviewResponse> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/fiscal/xml-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(buildFiscalRequestPayload(order, settings)),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, 'Napaka pri pripravi XML'));
  }
  return (await res.json()) as FiscalXmlPreviewResponse;
}
