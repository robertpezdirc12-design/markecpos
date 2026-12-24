import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { verifyFirebaseBearerToken } from './serverFirebaseAuth.ts';
import {
  deleteTenantCertificate,
  getTenantCertBundle,
  getTenantCertificateMetadata,
  isVaultKeyPersistent,
  saveTenantCertificate,
  signWithTenantCertificate,
  testTenantCertificate,
} from './serverFiscalVault.ts';
import {
  buildEchoSoapXml,
  buildPremiseRegistrationSoapXml,
  buildXmlDsigFragment,
  extractXmlTagValue,
  OFFICIAL_ENDPOINTS,
  postSoapWithMutualTls,
  type PremisePayload,
} from './serverFiscalSoap.ts';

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

const PORT = 3000;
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

function buildQrPayload(payload: FiscalPayload, zoi: string, eor: string): string {
  const d = new Date(payload.issuedAtIso);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (payload.country === 'HR') {
    const datv = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
    const izn = centsToAmount(payload.totalDueCents);
    return `https://porezna.gov.hr/rn?jir=${encodeURIComponent(eor || zoi)}&datv=${datv}&izn=${izn}`;
  }
  const zoiDec = hexToDecimal39(zoi);
  const taxDigits = payload.companyTaxId.replace(/\D/g, '').padStart(8, '0').slice(-8);
  const yy = String(d.getFullYear()).slice(-2);
  const ts = `${yy}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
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
  const pad = (n: number) => String(n).padStart(2, '0');
  const hrDateTime = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Public status endpoint: exposes boolean flags + caller's own cert metadata if signed in
  app.get('/api/fiscal/status', async (req: Request, res: Response) => {
    const certConfigured = isCertificateConfigured();
    const env = process.env.FISCAL_ENV === 'production' ? 'production' : 'test';
    const fursEndpointConfigured = Boolean((process.env.FURS_ENDPOINT_URL || '').trim());
    const cisEndpointConfigured = Boolean((process.env.CIS_ENDPOINT_URL || '').trim());
    const user = await verifyFirebaseBearerToken(req);
    const tenantCert = user ? getTenantCertificateMetadata(user.uid) : null;

    res.json({
      online: true,
      env,
      certConfigured: certConfigured || Boolean(tenantCert),
      serverCertConfigured: certConfigured,
      vaultKeyPersistent: isVaultKeyPersistent(),
      tenantCert,
      fursEndpointConfigured,
      cisEndpointConfigured,
      mode: certConfigured || tenantCert ? 'live_cert_ready' : 'sandbox_ready',
    });
  });

  // Per-tenant certificate metadata (requires verified Google/Firebase sign-in)
  app.get('/api/fiscal/certificate', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Za upravljanje potrdila se najprej prijavite z Google računom.' });
      return;
    }
    const metadata = getTenantCertificateMetadata(user.uid);
    res.json({
      ok: true,
      configured: Boolean(metadata),
      vaultKeyPersistent: isVaultKeyPersistent(),
      metadata,
    });
  });

  // Upload & validate tenant's own .p12 / .pfx certificate (encrypted at rest per uid)
  app.post('/api/fiscal/certificate', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Za nalaganje potrdila se najprej prijavite z Google računom.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const country = body.country === 'HR' ? 'HR' : 'SI';
    const fileName = safeStr(body.fileName, 120, 'potrdilo.p12');
    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!fileBase64) {
      res.status(400).json({ ok: false, error: 'Izberite datoteko .p12 ali .pfx.' });
      return;
    }
    if (!password) {
      res.status(400).json({ ok: false, error: 'Vnesite geslo digitalnega potrdila.' });
      return;
    }
    if (!/\.(p12|pfx)$/i.test(fileName)) {
      res.status(400).json({ ok: false, error: 'Dovoljene so le datoteke s končnico .p12 ali .pfx.' });
      return;
    }

    try {
      const metadata = saveTenantCertificate({
        uid: user.uid,
        country,
        fileName,
        fileBase64,
        password,
      });
      res.json({
        ok: true,
        vaultKeyPersistent: isVaultKeyPersistent(),
        metadata,
        message: 'Potrdilo je preverjeno in varno šifrirano shranjeno za vaš račun.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Napaka pri preverjanju potrdila.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  // Test tenant certificate (decrypts in memory, runs RSA-SHA256 sign/verify check, checks expiry)
  app.post('/api/fiscal/certificate/test', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Prijava z Google računom je obvezna.' });
      return;
    }
    try {
      const result = testTenantCertificate(user.uid);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Test potrdila ni uspel.';
      res.status(400).json({ ok: false, signatureVerified: false, error: message });
    }
  });

  // Remove tenant certificate from encrypted vault
  app.delete('/api/fiscal/certificate', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Prijava z Google računom je obvezna.' });
      return;
    }
    const deleted = deleteTenantCertificate(user.uid);
    res.json({ ok: true, deleted });
  });

  app.post('/api/fiscal/xml-preview', (req: Request, res: Response) => {
    const payload = parseFiscalPayload(req.body);
    if (!payload) {
      res.status(400).json({ ok: false, error: 'Neveljavni podatki za pripravo XML sporočila.' });
      return;
    }

    const zoi = payload.zoi || computeServerProtectedCode(payload);
    const xml =
      payload.country === 'HR' ? buildHrCisSoapXml(payload, zoi) : buildFursSoapXml(payload, zoi);
    const schema =
      payload.country === 'HR'
        ? 'Hrvaška · Porezna uprava CIS (RacunZahtjev SOAP XML)'
        : 'Slovenija · FURS ZDavPR (InvoiceRequest SOAP XML)';

    res.json({
      ok: true,
      country: payload.country,
      schema,
      xml,
    });
  });

  // Parse & validate business premise payload
  const parsePremise = (body: unknown): PremisePayload | null => {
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
  };

  // Official Echo ping to verify certificate + mTLS connection with FURS or CIS
  app.post('/api/fiscal/echo', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Prijava z Google računom je obvezna.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const country = body.country === 'HR' ? 'HR' : 'SI';
    const env = body.env === 'production' ? 'production' : 'test';
    const endpoint = OFFICIAL_ENDPOINTS[country][env];

    try {
      const bundle = getTenantCertBundle(user.uid);
      if (bundle.metadata.expired) {
        res.status(400).json({ ok: false, endpoint, error: 'Vaše potrdilo je poteklo.' });
        return;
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
      res.json({
        ok,
        endpoint,
        statusCode: resp.statusCode,
        echoReply,
        message: ok
          ? `Povezava z ${country === 'HR' ? 'Porezno upravo (CIS)' : 'FURS'} (${env}) uspešna!`
          : fault || `Strežnik je vrnil HTTP ${resp.statusCode}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Napaka pri povezavi s strežnikom.';
      res.status(502).json({ ok: false, endpoint, error: message });
    }
  });

  // Preview SOAP XML for business premise registration (signed with XMLDSig if cert uploaded)
  app.post('/api/fiscal/premise/preview', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Prijava z Google računom je obvezna.' });
      return;
    }
    const premise = parsePremise(req.body);
    if (!premise) {
      res.status(400).json({ ok: false, error: 'Izpolnite davčno št./OIB, oznako prostora, ulico in mesto.' });
      return;
    }
    let signed = false;
    let sigPair: { cert: any; privateKey: any } | undefined;
    try {
      const bundle = getTenantCertBundle(user.uid);
      sigPair = { cert: bundle.cert, privateKey: bundle.privateKey };
      signed = true;
    } catch {
      signed = false;
    }
    const xml = buildPremiseRegistrationSoapXml(premise, sigPair);
    res.json({
      ok: true,
      signed,
      schema:
        premise.country === 'HR'
          ? 'Hrvaška · Porezna uprava CIS (PoslovniProstorZahtjev SOAP XML)'
          : 'Slovenija · FURS ZDavPR (BusinessPremiseRequest SOAP XML)',
      xml,
    });
  });

  // Register business premise with FURS / CIS (mTLS + XMLDSig in test/production, or validated sandbox)
  app.post('/api/fiscal/premise/register', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Prijava z Google računom je obvezna.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const env = body.env === 'production' ? 'production' : body.env === 'test' ? 'test' : 'sandbox';
    const premise = parsePremise(body);
    if (!premise) {
      res.status(400).json({ ok: false, error: 'Izpolnite davčno št./OIB, oznako prostora, ulico in mesto.' });
      return;
    }

    if (env === 'sandbox') {
      res.json({
        ok: true,
        mode: 'sandbox',
        registeredAt: new Date().toISOString(),
        message: 'Podatki poslovnega prostora so preverjeni (sandbox simulacija). Za pravo prijavo izberite Test ali Produkcija z naloženim .p12 potrdilom.',
      });
      return;
    }

    try {
      const bundle = getTenantCertBundle(user.uid);
      if (bundle.metadata.expired) {
        res.status(400).json({ ok: false, error: 'Vaše potrdilo je poteklo.' });
        return;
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
        res.status(502).json({
          ok: false,
          mode: env,
          error: fault || `Davčni strežnik je zavrnil prijavo (HTTP ${resp.statusCode}).`,
        });
        return;
      }
      res.json({
        ok: true,
        mode: env,
        registeredAt: new Date().toISOString(),
        message: `Poslovni prostor ${premise.businessPremiseId} uspešno prijavljen (${premise.country} · ${env}).`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Napaka pri prijavi poslovnega prostora.';
      res.status(502).json({ ok: false, mode: env, error: message });
    }
  });

  app.post('/api/fiscal/sign', async (req: Request, res: Response) => {
    const payload = parseFiscalPayload(req.body);
    if (!payload) {
      res.status(400).json({ ok: false, error: 'Neveljavni podatki za fiskalizacijo.' });
      return;
    }
    const rawBody = (req.body || {}) as Record<string, unknown>;
    const reqEnv =
      rawBody.fiscalEnv === 'production'
        ? 'production'
        : rawBody.fiscalEnv === 'test'
        ? 'test'
        : 'sandbox';

    const user = await verifyFirebaseBearerToken(req);
    const tenantCert = user ? getTenantCertificateMetadata(user.uid) : null;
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
        const bundle = getTenantCertBundle(user.uid);
        zoi = signWithTenantCertificate(user.uid, signMaterial);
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
          res.json({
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
          });
          return;
        }
        res.status(502).json({
          ok: false,
          error: fault || `Davčni strežnik ni vrnil EOR/JIR (HTTP ${resp.statusCode}).`,
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Napaka pri prenosu na davčni strežnik.';
        res.status(502).json({ ok: false, error: msg });
        return;
      }
    }

    if (user && tenantCert && !tenantCert.expired) {
      try {
        zoi = signWithTenantCertificate(user.uid, signMaterial);
        signatureMode = 'rsa_cert_signed';
      } catch {
        signatureMode = 'sandbox_demo';
      }
    }

    const submittedAt = new Date().toISOString();
    const eor = crypto.randomUUID();
    const qrPayload = buildQrPayload(payload, zoi, eor);

    res.json({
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
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '127.0.0.1', () => {
    console.log(`POS server listening on http://localhost:${PORT}`);
  });
}

void startServer();
