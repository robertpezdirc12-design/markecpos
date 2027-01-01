import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { verifyFirebaseIdToken } from './serverFirebaseAuth.js';
import {
  deleteTenantCertificate,
  getTenantCertBundle,
  getTenantCertificateMetadata,
  isVaultKeyPersistent,
  saveTenantCertificate,
  signWithTenantCertificate,
  testTenantCertificate,
} from './serverFiscalVault.js';
import {
  buildEchoSoapXml,
  buildPremiseRegistrationSoapXml,
  buildXmlDsigFragment,
  extractXmlTagValue,
  OFFICIAL_ENDPOINTS,
  postSoapWithMutualTls,
  type PremisePayload,
} from './serverFiscalSoap.js';

interface FiscalPayload {
  country: 'SI' | 'HR';
  fiscalReceiptNumber: string;
  orderNumber: string;
  documentType: 'invoice' | 'credit_note';
  originalOrderNumber?: string;
  originalZoi?: string;
  issuedAtIso: string;
  companyName: string;
  companyTaxId: string;
  businessPremiseId: string;
  deviceId: string;
  operatorName: string;
  operatorTaxId: string;
  paymentCode: 'G' | 'K' | 'T' | 'O';
  taxRateReducedPercent: number;
  taxRateStandardPercent: number;
  taxReducedBaseCents: number;
  taxReducedCents: number;
  taxStandardBaseCents: number;
  taxStandardCents: number;
  totalDueCents: number;
  zoi?: string;
}

export interface FiscalHttpRequest {
  method: string;
  path: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface FiscalHttpResponse {
  status: number;
  body: Record<string, unknown>;
}

const CERTS_BASE_DIR = path.resolve(process.cwd(), 'certs');

function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function safeInt(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-100000000, Math.min(100000000, Math.round(n)));
}

function safeRate(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0 || n > 100) return fallback;
  return Math.round(n * 100) / 100;
}

function parseFiscalPayload(body: unknown): FiscalPayload | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const country = b.country === 'HR' ? 'HR' : b.country === 'SI' ? 'SI' : null;
  if (!country) return null;

  const fiscalReceiptNumber = safeStr(b.fiscalReceiptNumber, 80);
  const orderNumber = safeStr(b.orderNumber, 64);
  if (!fiscalReceiptNumber || !orderNumber) return null;

  const rawDate = safeStr(b.issuedAtIso, 40, new Date().toISOString());
  const parsedDate = Number.isNaN(Date.parse(rawDate))
    ? new Date().toISOString()
    : new Date(rawDate).toISOString();

  const paymentCodeRaw = safeStr(b.paymentCode, 1, 'G');
  const paymentCode = (
    paymentCodeRaw === 'K' || paymentCodeRaw === 'T' || paymentCodeRaw === 'O'
      ? paymentCodeRaw
      : 'G'
  ) as 'G' | 'K' | 'T' | 'O';

  return {
    country,
    fiscalReceiptNumber,
    orderNumber,
    documentType: b.documentType === 'credit_note' ? 'credit_note' : 'invoice',
    originalOrderNumber: safeStr(b.originalOrderNumber, 80) || undefined,
    originalZoi: safeStr(b.originalZoi, 128) || undefined,
    issuedAtIso: parsedDate,
    companyName: safeStr(b.companyName, 160),
    companyTaxId: safeStr(b.companyTaxId, 32),
    businessPremiseId: safeStr(b.businessPremiseId, 40, country === 'HR' ? 'POSL1' : 'PROSTOR-1'),
    deviceId: safeStr(b.deviceId, 40, country === 'HR' ? '1' : 'BLAG-1'),
    operatorName: safeStr(b.operatorName, 120),
    operatorTaxId: safeStr(b.operatorTaxId, 32),
    paymentCode,
    taxRateReducedPercent: safeRate(b.taxRateReducedPercent, country === 'HR' ? 13 : 9.5),
    taxRateStandardPercent: safeRate(b.taxRateStandardPercent, country === 'HR' ? 25 : 22),
    taxReducedBaseCents: safeInt(b.taxReducedBaseCents, 0),
    taxReducedCents: safeInt(b.taxReducedCents, 0),
    taxStandardBaseCents: safeInt(b.taxStandardBaseCents, 0),
    taxStandardCents: safeInt(b.taxStandardCents, 0),
    totalDueCents: safeInt(b.totalDueCents, 0),
    zoi: safeStr(b.zoi, 128) || undefined,
  };
}

function centsToAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}

function isCertificateConfigured(): boolean {
  const certPathEnv = (process.env.FISCAL_CERT_PATH || '').trim();
  const certPassEnv = (process.env.FISCAL_CERT_PASSWORD || '').trim();
  if (!certPathEnv || !certPassEnv) return false;

  // Confine filesystem lookup strictly to the /certs directory
  const resolved = path.resolve(CERTS_BASE_DIR, path.basename(certPathEnv));
  if (!resolved.startsWith(CERTS_BASE_DIR + path.sep)) return false;
  return fs.existsSync(resolved);
}

function computeServerProtectedCode(payload: FiscalPayload): string {
  const material = [
    payload.country,
    payload.companyTaxId,
    payload.issuedAtIso,
    payload.fiscalReceiptNumber,
    centsToAmount(payload.totalDueCents),
  ].join('|');
  return crypto.createHash('sha256').update(material).digest('hex').slice(0, 32);
}

function hexToDecimal39(hex: string): string {
  const clean = hex.replace(/[^a-fA-F0-9]/g, '').slice(0, 32) || '0';
  return BigInt(`0x${clean}`).toString(10).padStart(39, '0').slice(-39);
}

export function getFiscalLocalDateParts(
  date: Date,
  country: 'SI' | 'HR'
): { year: string; month: string; day: string; hour: string; minute: string; second: string } {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const timeZone = country === 'HR' ? 'Europe/Zagreb' : 'Europe/Ljubljana';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(safeDate);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
    second: pick('second'),
  };
}

function buildQrPayload(payload: FiscalPayload, zoi: string, eor: string): string {
  const d = new Date(payload.issuedAtIso);
  const p = getFiscalLocalDateParts(d, payload.country);
  if (payload.country === 'HR') {
    const datv = `${p.year}${p.month}${p.day}_${p.hour}${p.minute}`;
    const izn = centsToAmount(payload.totalDueCents);
    return `https://porezna.gov.hr/rn?jir=${encodeURIComponent(eor || zoi)}&datv=${datv}&izn=${izn}`;
  }
  const zoiDec = hexToDecimal39(zoi);
  const taxDigits = payload.companyTaxId.replace(/\D/g, '').padStart(8, '0').slice(-8);
  const yy = p.year.slice(-2);
  const ts = `${yy}${p.month}${p.day}${p.hour}${p.minute}${p.second}`;
  const base59 = `${zoiDec}${taxDigits}${ts}`.slice(0, 59).padEnd(59, '0');
  let sum = 0;
  for (let i = 0; i < base59.length; i++) {
    const code = base59.charCodeAt(i) - 48;
    if (code >= 0 && code <= 9) sum += code;
  }
  return `${base59}${sum % 10}`;
}

function buildFursSoapXml(payload: FiscalPayload, zoi: string): string {
  const msgId = crypto.randomUUID();
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const issueIso = payload.issuedAtIso.replace(/\.\d{3}Z$/, 'Z');
  const taxDigits = payload.companyTaxId.replace(/\D/g, '').slice(0, 8);
  const opTaxDigits = payload.operatorTaxId.replace(/\D/g, '').slice(0, 8);
  const numPart = payload.orderNumber.replace(/^(RAC|ST|OSNUTEK)-/, '').replace(/^[A-Z]+-/, '');

  const refBlock =
    payload.documentType === 'credit_note' && payload.originalOrderNumber
      ? `
      <fu:ReferenceInvoice>
        <fu:ReferenceInvoiceIdentifier>
          <fu:BusinessPremiseID>${escapeXml(payload.businessPremiseId)}</fu:BusinessPremiseID>
          <fu:ElectronicDeviceID>${escapeXml(payload.deviceId)}</fu:ElectronicDeviceID>
          <fu:InvoiceNumber>${escapeXml(payload.originalOrderNumber)}</fu:InvoiceNumber>
        </fu:ReferenceInvoiceIdentifier>
      </fu:ReferenceInvoice>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/"
                   xmlns:fu="http://www.fu.gov.si/">
  <SOAP-ENV:Body>
    <fu:InvoiceRequest Id="data">
      <fu:Header>
        <fu:MessageID>${msgId}</fu:MessageID>
        <fu:DateTime>${nowIso}</fu:DateTime>
      </fu:Header>
      <fu:Invoice>
        <fu:TaxNumber>${escapeXml(taxDigits || '00000000')}</fu:TaxNumber>
        <fu:IssueDateTime>${escapeXml(issueIso)}</fu:IssueDateTime>
        <fu:NumberingStructure>B</fu:NumberingStructure>
        <fu:InvoiceIdentifier>
          <fu:BusinessPremiseID>${escapeXml(payload.businessPremiseId)}</fu:BusinessPremiseID>
          <fu:ElectronicDeviceID>${escapeXml(payload.deviceId)}</fu:ElectronicDeviceID>
          <fu:InvoiceNumber>${escapeXml(numPart)}</fu:InvoiceNumber>
        </fu:InvoiceIdentifier>
        <fu:InvoiceAmount>${centsToAmount(payload.totalDueCents)}</fu:InvoiceAmount>
        <fu:PaymentAmount>${centsToAmount(payload.totalDueCents)}</fu:PaymentAmount>
        <fu:TaxesPerSeller>
          <fu:VAT>
            <fu:TaxRate>${payload.taxRateReducedPercent.toFixed(2)}</fu:TaxRate>
            <fu:TaxableAmount>${centsToAmount(payload.taxReducedBaseCents)}</fu:TaxableAmount>
            <fu:TaxAmount>${centsToAmount(payload.taxReducedCents)}</fu:TaxAmount>
          </fu:VAT>
          <fu:VAT>
            <fu:TaxRate>${payload.taxRateStandardPercent.toFixed(2)}</fu:TaxRate>
            <fu:TaxableAmount>${centsToAmount(payload.taxStandardBaseCents)}</fu:TaxableAmount>
            <fu:TaxAmount>${centsToAmount(payload.taxStandardCents)}</fu:TaxAmount>
          </fu:VAT>
        </fu:TaxesPerSeller>
        <fu:OperatorTaxNumber>${escapeXml(opTaxDigits || '00000000')}</fu:OperatorTaxNumber>
        <fu:ProtectedID>${escapeXml(zoi)}</fu:ProtectedID>${refBlock}
      </fu:Invoice>
    </fu:InvoiceRequest>
  </SOAP-ENV:Body>
</SOAP-ENV:Envelope>`;
}

function buildHrCisSoapXml(payload: FiscalPayload, zki: string): string {
  const msgId = crypto.randomUUID();
  const d = new Date(payload.issuedAtIso);
  const p = getFiscalLocalDateParts(d, 'HR');
  const hrDateTime = `${p.day}.${p.month}.${p.year}T${p.hour}:${p.minute}:${p.second}`;
  const oib = payload.companyTaxId.replace(/\D/g, '').slice(0, 11);
  const opOib = payload.operatorTaxId.replace(/\D/g, '').slice(0, 11);
  const numPart = payload.orderNumber.replace(/^(RAC|ST|OSNUTEK)-/, '').replace(/^[A-Z]+-/, '');

  return `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"
               xmlns:tns="http://www.apis-it.hr/fin/2012/types/f73">
  <soap:Body>
    <tns:RacunZahtjev Id="zahtjev">
      <tns:Zaglavlje>
        <tns:IdPoruke>${msgId}</tns:IdPoruke>
        <tns:DatumVrijeme>${hrDateTime}</tns:DatumVrijeme>
      </tns:Zaglavlje>
      <tns:Racun>
        <tns:Oib>${escapeXml(oib || '00000000000')}</tns:Oib>
        <tns:USustPdv>true</tns:USustPdv>
        <tns:DatVrijeme>${hrDateTime}</tns:DatVrijeme>
        <tns:OznSlijed>P</tns:OznSlijed>
        <tns:BrRac>
          <tns:BrOznRac>${escapeXml(numPart)}</tns:BrOznRac>
          <tns:OznPosPr>${escapeXml(payload.businessPremiseId)}</tns:OznPosPr>
          <tns:OznNapUr>${escapeXml(payload.deviceId)}</tns:OznNapUr>
        </tns:BrRac>
        <tns:Pdv>
          <tns:Porez>
            <tns:Stopa>${payload.taxRateReducedPercent.toFixed(2)}</tns:Stopa>
            <tns:Osnovica>${centsToAmount(payload.taxReducedBaseCents)}</tns:Osnovica>
            <tns:Iznos>${centsToAmount(payload.taxReducedCents)}</tns:Iznos>
          </tns:Porez>
          <tns:Porez>
            <tns:Stopa>${payload.taxRateStandardPercent.toFixed(2)}</tns:Stopa>
            <tns:Osnovica>${centsToAmount(payload.taxStandardBaseCents)}</tns:Osnovica>
            <tns:Iznos>${centsToAmount(payload.taxStandardCents)}</tns:Iznos>
          </tns:Porez>
        </tns:Pdv>
        <tns:IznosUkupno>${centsToAmount(payload.totalDueCents)}</tns:IznosUkupno>
        <tns:NacinPlac>${escapeXml(payload.paymentCode)}</tns:NacinPlac>
        <tns:OibOper>${escapeXml(opOib || '00000000000')}</tns:OibOper>
        <tns:ZastKod>${escapeXml(zki)}</tns:ZastKod>
        <tns:NakDost>false</tns:NakDost>
      </tns:Racun>
    </tns:RacunZahtjev>
  </soap:Body>
</soap:Envelope>`;
}

function parsePremise(body: unknown): PremisePayload | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const country = b.country === 'HR' ? 'HR' : 'SI';
  const businessPremiseId = safeStr(b.businessPremiseId, 40);
  const companyTaxId = safeStr(b.companyTaxId, 32);
  const street = safeStr(b.street, 120);
  const houseNumber = safeStr(b.houseNumber, 20);
  const postalCode = safeStr(b.postalCode, 16);
  const city = safeStr(b.city, 80);
  if (!businessPremiseId || !companyTaxId || !street || !city) return null;
  return {
    country,
    companyTaxId,
    businessPremiseId,
    street,
    houseNumber,
    postalCode,
    city,
    cadastralNumber: safeStr(b.cadastralNumber, 20),
    buildingNumber: safeStr(b.buildingNumber, 20),
    buildingSectionNumber: safeStr(b.buildingSectionNumber, 20),
    workingHours: safeStr(b.workingHours, 160, 'Pon-Ned 08:00-22:00'),
    validityDate: safeStr(b.validityDate, 10, new Date().toISOString().slice(0, 10)),
    softwareTaxId: safeStr(b.softwareTaxId, 32) || undefined,
  };
}

function getBearerToken(headers?: FiscalHttpRequest['headers']): string | null {
  const raw = headers?.authorization;
  const header = Array.isArray(raw) ? raw[0] || '' : raw || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function normalizeAction(rawPath: string): string {
  let p = (rawPath || '/').split('?')[0];
  p = p.replace(/^\/api\/fiscal/, '');
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p || '/';
}

export async function handleFiscalRequest(req: FiscalHttpRequest): Promise<FiscalHttpResponse> {
  const method = (req.method || 'GET').toUpperCase();
  const action = normalizeAction(req.path);
  const token = getBearerToken(req.headers);
  let body: unknown = req.body;
  if (typeof body === 'string' && body.trim()) {
    try {
      body = JSON.parse(body);
    } catch {
      // keep raw string; validators below reject it
    }
  }

  // Public status endpoint: exposes boolean flags + caller's own cert metadata if signed in
  if (method === 'GET' && action === '/status') {
    const certConfigured = isCertificateConfigured();
    const env = process.env.FISCAL_ENV === 'production' ? 'production' : 'test';
    const fursEndpointConfigured = Boolean((process.env.FURS_ENDPOINT_URL || '').trim());
    const cisEndpointConfigured = Boolean((process.env.CIS_ENDPOINT_URL || '').trim());
    const user = await verifyFirebaseIdToken(token);
    const tenantCert = user ? await getTenantCertificateMetadata(user.uid, token) : null;

    return {
      status: 200,
      body: {
        online: true,
        env,
        certConfigured: certConfigured || Boolean(tenantCert),
        serverCertConfigured: certConfigured,
        vaultKeyPersistent: isVaultKeyPersistent(),
        tenantCert,
        fursEndpointConfigured,
        cisEndpointConfigured,
        mode: certConfigured || tenantCert ? 'live_cert_ready' : 'sandbox_ready',
      },
    };
  }

  // Per-tenant certificate metadata (requires verified Google/Firebase sign-in)
  if (method === 'GET' && action === '/certificate') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return {
        status: 401,
        body: { ok: false, error: 'Za upravljanje potrdila se najprej prijavite z Google računom.' },
      };
    }
    const metadata = await getTenantCertificateMetadata(user.uid, token);
    return {
      status: 200,
      body: {
        ok: true,
        configured: Boolean(metadata),
        vaultKeyPersistent: isVaultKeyPersistent(),
        metadata,
      },
    };
  }

  // Upload & validate tenant's own .p12 / .pfx certificate (encrypted at rest per uid)
  if (method === 'POST' && action === '/certificate') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return {
        status: 401,
        body: { ok: false, error: 'Za nalaganje potrdila se najprej prijavite z Google računom.' },
      };
    }
    const b = (body || {}) as Record<string, unknown>;
    const country = b.country === 'HR' ? 'HR' : 'SI';
    const fileName = safeStr(b.fileName, 120, 'potrdilo.p12');
    const fileBase64 = typeof b.fileBase64 === 'string' ? b.fileBase64 : '';
    const password = typeof b.password === 'string' ? b.password : '';

    if (!fileBase64) {
      return { status: 400, body: { ok: false, error: 'Izberite datoteko .p12 ali .pfx.' } };
    }
    if (fileBase64.length > 400_000) {
      return { status: 400, body: { ok: false, error: 'Datoteka potrdila je prevelika (največ 256 KB).' } };
    }
    if (!password) {
      return { status: 400, body: { ok: false, error: 'Vnesite geslo digitalnega potrdila.' } };
    }
    if (password.length > 512) {
      return { status: 400, body: { ok: false, error: 'Geslo digitalnega potrdila je predolgo.' } };
    }
    if (!/\.(p12|pfx)$/i.test(fileName)) {
      return {
        status: 400,
        body: { ok: false, error: 'Dovoljene so le datoteke s končnico .p12 ali .pfx.' },
      };
    }

    try {
      const metadata = await saveTenantCertificate({
        uid: user.uid,
        country,
        fileName,
        fileBase64,
        password,
        token,
      });
      return {
        status: 200,
        body: {
          ok: true,
          vaultKeyPersistent: isVaultKeyPersistent(),
          metadata,
          message: 'Potrdilo je preverjeno in varno šifrirano shranjeno za vaš račun.',
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Napaka pri preverjanju potrdila.';
      return { status: 400, body: { ok: false, error: message } };
    }
  }

  // Test tenant certificate (decrypts in memory, runs RSA-SHA256 sign/verify check, checks expiry)
  if (method === 'POST' && action === '/certificate/test') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return {
        status: 401,
        body: { ok: false, error: 'Prijava z Google računom je obvezna.' },
      };
    }
    try {
      const result = await testTenantCertificate(user.uid, token);
      return { status: 200, body: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Test potrdila ni uspel.';
      return { status: 400, body: { ok: false, signatureVerified: false, error: message } };
    }
  }

  // Remove tenant certificate from encrypted vault
  if (method === 'DELETE' && action === '/certificate') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return {
        status: 401,
        body: { ok: false, error: 'Prijava z Google računom je obvezna.' },
      };
    }
    const deleted = await deleteTenantCertificate(user.uid, token);
    return { status: 200, body: { ok: true, deleted } };
  }

  if (method === 'POST' && action === '/xml-preview') {
    const payload = parseFiscalPayload(body);
    if (!payload) {
      return {
        status: 400,
        body: { ok: false, error: 'Neveljavni podatki za pripravo XML sporočila.' },
      };
    }

    const zoi = payload.zoi || computeServerProtectedCode(payload);
    const xml =
      payload.country === 'HR' ? buildHrCisSoapXml(payload, zoi) : buildFursSoapXml(payload, zoi);
    const schema =
      payload.country === 'HR'
        ? 'Hrvaška · Porezna uprava CIS (RacunZahtjev SOAP XML)'
        : 'Slovenija · FURS ZDavPR (InvoiceRequest SOAP XML)';

    return { status: 200, body: { ok: true, country: payload.country, schema, xml } };
  }

  // Official Echo ping to verify certificate + mTLS connection with FURS or CIS
  if (method === 'POST' && action === '/echo') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return { status: 401, body: { ok: false, error: 'Prijava z Google računom je obvezna.' } };
    }
    const b = (body || {}) as Record<string, unknown>;
    const country = b.country === 'HR' ? 'HR' : 'SI';
    const env = b.env === 'production' ? 'production' : 'test';
    const endpoint = OFFICIAL_ENDPOINTS[country][env];

    try {
      const bundle = await getTenantCertBundle(user.uid, token);
      if (bundle.metadata.expired) {
        return { status: 400, body: { ok: false, endpoint, error: 'Vaše potrdilo je poteklo.' } };
      }
      const echoXml = buildEchoSoapXml(country, `POS-Echo-${Date.now()}`);
      const resp = await postSoapWithMutualTls({
        country,
        env,
        soapXml: echoXml,
        p12Buffer: bundle.p12Buffer,
        passphrase: bundle.password,
      });
      const echoReply = extractXmlTagValue(resp.body, ['EchoResponse']);
      const fault = extractXmlTagValue(resp.body, ['faultstring', 'ErrorMessage', 'PorukaGreske']);
      const ok = resp.statusCode >= 200 && resp.statusCode < 300 && !fault;
      return {
        status: 200,
        body: {
          ok,
          endpoint,
          statusCode: resp.statusCode,
          echoReply,
          message: ok
            ? `Povezava z ${country === 'HR' ? 'Porezno upravo (CIS)' : 'FURS'} (${env}) uspešna!`
            : fault || `Strežnik je vrnil HTTP ${resp.statusCode}.`,
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Napaka pri povezavi s strežnikom.';
      return { status: 502, body: { ok: false, endpoint, error: message } };
    }
  }

  // Preview SOAP XML for business premise registration (signed with XMLDSig if cert uploaded)
  if (method === 'POST' && action === '/premise/preview') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return { status: 401, body: { ok: false, error: 'Prijava z Google računom je obvezna.' } };
    }
    const premise = parsePremise(body);
    if (!premise) {
      return {
        status: 400,
        body: { ok: false, error: 'Izpolnite davčno št./OIB, oznako prostora, ulico in mesto.' },
      };
    }
    let signed = false;
    let sigPair: { cert: any; privateKey: any } | undefined;
    try {
      const bundle = await getTenantCertBundle(user.uid, token);
      sigPair = { cert: bundle.cert, privateKey: bundle.privateKey };
      signed = true;
    } catch {
      signed = false;
    }
    const xml = buildPremiseRegistrationSoapXml(premise, sigPair);
    return {
      status: 200,
      body: {
        ok: true,
        signed,
        schema:
          premise.country === 'HR'
            ? 'Hrvaška · Porezna uprava CIS (PoslovniProstorZahtjev SOAP XML)'
            : 'Slovenija · FURS ZDavPR (BusinessPremiseRequest SOAP XML)',
        xml,
      },
    };
  }

  // Register business premise with FURS / CIS (mTLS + XMLDSig in test/production, or validated sandbox)
  if (method === 'POST' && action === '/premise/register') {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return { status: 401, body: { ok: false, error: 'Prijava z Google računom je obvezna.' } };
    }
    const b = (body || {}) as Record<string, unknown>;
    const env = b.env === 'production' ? 'production' : b.env === 'test' ? 'test' : 'sandbox';
    const premise = parsePremise(body);
    if (!premise) {
      return {
        status: 400,
        body: { ok: false, error: 'Izpolnite davčno št./OIB, oznako prostora, ulico in mesto.' },
      };
    }

    if (env === 'sandbox') {
      return {
        status: 200,
        body: {
          ok: true,
          mode: 'sandbox',
          registeredAt: new Date().toISOString(),
          message:
            'Podatki poslovnega prostora so preverjeni (sandbox simulacija). Za pravo prijavo izberite Test ali Produkcija z naloženim .p12 potrdilom.',
        },
      };
    }

    try {
      const bundle = await getTenantCertBundle(user.uid, token);
      if (bundle.metadata.expired) {
        return { status: 400, body: { ok: false, error: 'Vaše potrdilo je poteklo.' } };
      }
      const signedXml = buildPremiseRegistrationSoapXml(premise, {
        cert: bundle.cert,
        privateKey: bundle.privateKey,
      });
      const resp = await postSoapWithMutualTls({
        country: premise.country,
        env,
        soapXml: signedXml,
        p12Buffer: bundle.p12Buffer,
        passphrase: bundle.password,
      });
      const fault = extractXmlTagValue(resp.body, ['faultstring', 'ErrorMessage', 'PorukaGreske']);
      const ok = resp.statusCode >= 200 && resp.statusCode < 300 && !fault;
      if (!ok) {
        return {
          status: 502,
          body: {
            ok: false,
            mode: env,
            error: fault || `Davčni strežnik je zavrnil prijavo (HTTP ${resp.statusCode}).`,
          },
        };
      }
      return {
        status: 200,
        body: {
          ok: true,
          mode: env,
          registeredAt: new Date().toISOString(),
          message: `Poslovni prostor ${premise.businessPremiseId} uspešno prijavljen (${premise.country} · ${env}).`,
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Napaka pri prijavi poslovnega prostora.';
      return { status: 502, body: { ok: false, mode: env, error: message } };
    }
  }

  if (method === 'POST' && action === '/sign') {
    const payload = parseFiscalPayload(body);
    if (!payload) {
      return { status: 400, body: { ok: false, error: 'Neveljavni podatki za fiskalizacijo.' } };
    }
    const rawBody = (body || {}) as Record<string, unknown>;
    const reqEnv =
      rawBody.fiscalEnv === 'production'
        ? 'production'
        : rawBody.fiscalEnv === 'test'
        ? 'test'
        : 'sandbox';

    const user = await verifyFirebaseIdToken(token);
    const tenantCert = user ? await getTenantCertificateMetadata(user.uid, token) : null;
    const certConfigured = isCertificateConfigured() || Boolean(tenantCert);
    const signMaterial = [
      payload.country,
      payload.companyTaxId,
      payload.issuedAtIso,
      payload.fiscalReceiptNumber,
      centsToAmount(payload.totalDueCents),
    ].join('|');

    let zoi = payload.zoi || computeServerProtectedCode(payload);
    let signatureMode: 'rsa_cert_signed' | 'sandbox_demo' = 'sandbox_demo';

    // Real mTLS + XMLDSig SOAP transmission when user selects Test or Production with a valid certificate
    if (user && tenantCert && !tenantCert.expired && reqEnv !== 'sandbox') {
      try {
        const bundle = await getTenantCertBundle(user.uid, token);
        zoi = await signWithTenantCertificate(user.uid, signMaterial, token);
        signatureMode = 'rsa_cert_signed';

        const unsignedSoap =
          payload.country === 'HR' ? buildHrCisSoapXml(payload, zoi) : buildFursSoapXml(payload, zoi);
        const targetTag = payload.country === 'HR' ? 'tns:RacunZahtjev' : 'fu:InvoiceRequest';
        const targetId = payload.country === 'HR' ? 'zahtjev' : 'data';
        const match = unsignedSoap.match(new RegExp(`<${targetTag}[\\s\\S]*?</${targetTag}>`));
        const signedSoap = match
          ? unsignedSoap.replace(
              `</${targetTag}>`,
              `${buildXmlDsigFragment(targetId, match[0], bundle.cert, bundle.privateKey)}</${targetTag}>`
            )
          : unsignedSoap;

        const resp = await postSoapWithMutualTls({
          country: payload.country,
          env: reqEnv,
          soapXml: signedSoap,
          p12Buffer: bundle.p12Buffer,
          passphrase: bundle.password,
        });
        const liveEor = extractXmlTagValue(resp.body, ['UniqueInvoiceID', 'Jir']);
        const fault = extractXmlTagValue(resp.body, ['faultstring', 'ErrorMessage', 'PorukaGreske']);
        if (liveEor && !fault) {
          const submittedAt = new Date().toISOString();
          return {
            status: 200,
            body: {
              ok: true,
              mode: 'live',
              signatureMode,
              certDetected: true,
              country: payload.country,
              fiscalReceiptNumber: payload.fiscalReceiptNumber,
              zoi,
              eor: liveEor,
              qrPayload: buildQrPayload(payload, zoi, liveEor),
              submittedAt,
              message: `Potrjeno na ${payload.country === 'HR' ? 'Porezni upravi' : 'FURS'} (${reqEnv}).`,
            },
          };
        }
        return {
          status: 502,
          body: {
            ok: false,
            error: fault || `Davčni strežnik ni vrnil EOR/JIR (HTTP ${resp.statusCode}).`,
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Napaka pri prenosu na davčni strežnik.';
        return { status: 502, body: { ok: false, error: msg } };
      }
    }

    if (user && tenantCert && !tenantCert.expired) {
      try {
        zoi = await signWithTenantCertificate(user.uid, signMaterial, token);
        signatureMode = 'rsa_cert_signed';
      } catch {
        signatureMode = 'sandbox_demo';
      }
    }

    const submittedAt = new Date().toISOString();
    const eor = crypto.randomUUID();
    const qrPayload = buildQrPayload(payload, zoi, eor);

    return {
      status: 200,
      body: {
        ok: true,
        mode: 'demo',
        signatureMode,
        certDetected: certConfigured,
        country: payload.country,
        fiscalReceiptNumber: payload.fiscalReceiptNumber,
        zoi,
        eor,
        qrPayload,
        submittedAt,
        message:
          signatureMode === 'rsa_cert_signed'
            ? 'ZOI/ZKI kriptografsko podpisan z vašim .p12 potrdilom (sandbox način).'
            : 'Sandbox potrditev (izberite Test/Produkcija z naloženim .p12 potrdilom za prenos na FURS/CIS).',
      },
    };
  }

  return { status: 404, body: { ok: false, error: 'Neznana fiskalna pot.' } };
}
