import crypto from 'node:crypto';
import https from 'node:https';
import forge from 'node-forge';

export type FiscalTransmissionEnv = 'sandbox' | 'test' | 'production';

export interface PremisePayload {
  country: 'SI' | 'HR';
  companyTaxId: string;
  businessPremiseId: string;
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
  // SI cadastral identifiers (ZDavPR)
  cadastralNumber: string;
  buildingNumber: string;
  buildingSectionNumber: string;
  // HR working hours
  workingHours: string;
  validityDate: string; // YYYY-MM-DD
  softwareTaxId?: string;
}

// Strict allowlist of official government SOAP endpoints (never accepted from client input)
export const OFFICIAL_ENDPOINTS: Record<'SI' | 'HR', Record<'test' | 'production', string>> = {
  SI: {
    test: 'https://blagajne-test.fu.gov.si:9002/v1/cash_registers',
    production: 'https://blagajne.fu.gov.si:9003/v1/cash_registers',
  },
  HR: {
    test: 'https://cistest.apis-it.hr:8449/FiskalizacijaServiceTest',
    production: 'https://cis.porezna-uprava.hr:8449/FiskalizacijaService',
  },
};

export function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getCertBase64(cert: forge.pki.Certificate): string {
  const derBytes = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  return Buffer.from(derBytes, 'binary').toString('base64');
}

/**
 * Signs an XML element payload with RSA-SHA256 XMLDSig (<ds:Signature>)
 * referencing the specified element Id.
 */
export function buildXmlDsigFragment(
  targetId: string,
  canonicalElementXml: string,
  cert: forge.pki.Certificate,
  privateKey: forge.pki.PrivateKey
): string {
  const digest = crypto.createHash('sha256').update(canonicalElementXml, 'utf8').digest('base64');
  const signedInfo = `<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><ds:Reference URI="#${escapeXml(targetId)}"><ds:Transforms><ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/><ds:Transform Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/></ds:Transforms><ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><ds:DigestValue>${digest}</ds:DigestValue></ds:Reference></ds:SignedInfo>`;

  const md = forge.md.sha256.create();
  md.update(signedInfo, 'utf8');
  const rsaKey = privateKey as forge.pki.rsa.PrivateKey;
  const sigBytes = rsaKey.sign(md);
  const sigValue = Buffer.from(sigBytes, 'binary').toString('base64');
  const certB64 = getCertBase64(cert);
  const issuerStr = cert.issuer.attributes
    .map((a) => `${a.shortName || a.name}=${a.value}`)
    .join(',');

  return `<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#">${signedInfo}<ds:SignatureValue>${sigValue}</ds:SignatureValue><ds:KeyInfo><ds:X509Data><ds:X509Certificate>${certB64}</ds:X509Certificate><ds:X509IssuerSerial><ds:X509IssuerName>${escapeXml(issuerStr)}</ds:X509IssuerName><ds:X509SerialNumber>${escapeXml(cert.serialNumber || '0')}</ds:X509SerialNumber></ds:X509IssuerSerial></ds:X509Data></ds:KeyInfo></ds:Signature>`;
}

export function wrapSoapEnvelope(bodyInnerXml: string, country: 'SI' | 'HR'): string {
  const ns =
    country === 'HR'
      ? 'xmlns:tns="http://www.apis-it.hr/fin/2012/types/f73"'
      : 'xmlns:fu="http://www.fu.gov.si/"';
  return `<?xml version="1.0" encoding="UTF-8"?>
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" ${ns}>
  <SOAP-ENV:Body>
    ${bodyInnerXml}
  </SOAP-ENV:Body>
</SOAP-ENV:Envelope>`;
}

export function buildEchoSoapXml(country: 'SI' | 'HR', message: string): string {
  const safeMsg = escapeXml(message.slice(0, 80) || 'POS echo test');
  if (country === 'HR') {
    return wrapSoapEnvelope(`<tns:EchoRequest>${safeMsg}</tns:EchoRequest>`, 'HR');
  }
  return wrapSoapEnvelope(`<fu:EchoRequest>${safeMsg}</fu:EchoRequest>`, 'SI');
}

export function buildPremiseRegistrationSoapXml(
  premise: PremisePayload,
  signaturePair?: { cert: forge.pki.Certificate; privateKey: forge.pki.PrivateKey }
): string {
  const msgId = crypto.randomUUID();
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(premise.validityDate)
    ? premise.validityDate
    : new Date().toISOString().slice(0, 10);

  if (premise.country === 'HR') {
    const oib = premise.companyTaxId.replace(/\D/g, '').slice(0, 11) || '00000000000';
    const [yyyy, mm, dd] = validDate.split('-');
    const hrDate = `${dd}.${mm}.${yyyy}`;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const hrTs = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    const core = `<tns:PoslovniProstorZahtjev Id="zahtjev"><tns:Zaglavlje><tns:IdPoruke>${msgId}</tns:IdPoruke><tns:DatumVrijeme>${hrTs}</tns:DatumVrijeme></tns:Zaglavlje><tns:PoslovniProstor><tns:Oib>${escapeXml(oib)}</tns:Oib><tns:OznPoslProstora>${escapeXml(premise.businessPremiseId)}</tns:OznPoslProstora><tns:AdresniPodatak><tns:Adresa><tns:Ulica>${escapeXml(premise.street)}</tns:Ulica><tns:KucniBroj>${escapeXml(premise.houseNumber)}</tns:KucniBroj><tns:BrojPoste>${escapeXml(premise.postalCode)}</tns:BrojPoste><tns:Naselje>${escapeXml(premise.city)}</tns:Naselje></tns:Adresa></tns:AdresniPodatak><tns:RadnoVrijeme>${escapeXml(premise.workingHours || 'Pon-Ned 08:00-22:00')}</tns:RadnoVrijeme><tns:DatumPocetkaPrimjene>${hrDate}</tns:DatumPocetkaPrimjene></tns:PoslovniProstor></tns:PoslovniProstorZahtjev>`;

    const signed = signaturePair
      ? core.replace(
          '</tns:PoslovniProstorZahtjev>',
          `${buildXmlDsigFragment('zahtjev', core, signaturePair.cert, signaturePair.privateKey)}</tns:PoslovniProstorZahtjev>`
        )
      : core;

    return wrapSoapEnvelope(signed, 'HR');
  }

  const taxDigits = premise.companyTaxId.replace(/\D/g, '').slice(0, 8) || '00000000';
  const softTax = (premise.softwareTaxId || taxDigits).replace(/\D/g, '').slice(0, 8) || taxDigits;
  const core = `<fu:BusinessPremiseRequest Id="data"><fu:Header><fu:MessageID>${msgId}</fu:MessageID><fu:DateTime>${nowIso}</fu:DateTime></fu:Header><fu:BusinessPremise><fu:TaxNumber>${escapeXml(taxDigits)}</fu:TaxNumber><fu:BusinessPremiseID>${escapeXml(premise.businessPremiseId)}</fu:BusinessPremiseID><fu:BPIdentifier><fu:RealEstateBP><fu:PropertyID><fu:CadastralNumber>${escapeXml(premise.cadastralNumber || '0')}</fu:CadastralNumber><fu:BuildingNumber>${escapeXml(premise.buildingNumber || '0')}</fu:BuildingNumber><fu:BuildingSectionNumber>${escapeXml(premise.buildingSectionNumber || '0')}</fu:BuildingSectionNumber></fu:PropertyID><fu:Address><fu:Street>${escapeXml(premise.street)}</fu:Street><fu:HouseNumber>${escapeXml(premise.houseNumber)}</fu:HouseNumber><fu:Community>${escapeXml(premise.city)}</fu:Community><fu:City>${escapeXml(premise.city)}</fu:City><fu:PostalCode>${escapeXml(premise.postalCode)}</fu:PostalCode></fu:Address></fu:RealEstateBP></fu:BPIdentifier><fu:ValidityDate>${validDate}</fu:ValidityDate><fu:SoftwareSupplier><fu:TaxNumber>${escapeXml(softTax)}</fu:TaxNumber></fu:SoftwareSupplier></fu:BusinessPremise></fu:BusinessPremiseRequest>`;

  const signed = signaturePair
    ? core.replace(
        '</fu:BusinessPremiseRequest>',
        `${buildXmlDsigFragment('data', core, signaturePair.cert, signaturePair.privateKey)}</fu:BusinessPremiseRequest>`
      )
    : core;

  return wrapSoapEnvelope(signed, 'SI');
}

export function extractXmlTagValue(xml: string, tagNames: string[]): string | null {
  for (const tag of tagNames) {
    const regex = new RegExp(`<(?:[\\w-]+:)?${tag}[^>]*>([^<]+)</(?:[\\w-]+:)?${tag}>`, 'i');
    const match = xml.match(regex);
    if (match && match[1]) return match[1].trim();
  }
  return null;
}

/**
 * Posts signed SOAP XML to an official allowlisted FURS or Croatian CIS endpoint
 * using mutual TLS with the tenant's own PKCS#12 certificate.
 */
export function postSoapWithMutualTls(params: {
  country: 'SI' | 'HR';
  env: 'test' | 'production';
  soapXml: string;
  p12Buffer?: Buffer;
  passphrase?: string;
  soapAction?: string;
  timeoutMs?: number;
}): Promise<{ statusCode: number; body: string }> {
  const endpoint = OFFICIAL_ENDPOINTS[params.country][params.env];
  const url = new URL(endpoint);

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: url.hostname,
        port: Number(url.port) || 443,
        path: url.pathname + url.search,
        method: 'POST',
        timeout: params.timeoutMs ?? 12000,
        pfx: params.p12Buffer,
        passphrase: params.passphrase,
        headers: {
          'Content-Type': 'text/xml; charset=utf-8',
          'Content-Length': Buffer.byteLength(params.soapXml, 'utf8'),
          ...(params.soapAction ? { SOAPAction: params.soapAction } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Časovna omejitev povezave do ${url.hostname}.`));
    });
    req.on('error', (err) => reject(err));
    req.write(params.soapXml, 'utf8');
    req.end();
  });
}
