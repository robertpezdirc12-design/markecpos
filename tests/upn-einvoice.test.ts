import { describe, expect, it } from 'vitest';
import {
  buildUpnQrPayload,
  computeDueDateIso,
  isValidIban,
} from '../src/lib/eInvoiceStore';
import { buildUbl21InvoiceXml } from '../src/lib/ublInvoice';
import { makeLine, makeOrder, makeSettings } from './fixtures';

describe('Batch 12 UPN QR, eInvoice dates, IBAN, and UBL 2.1 XML', () => {
  it('buildUpnQrPayload emits 20 LF-terminated fields with matching checksum and guards NaN amounts', () => {
    const payload = buildUpnQrPayload({
      payerName: 'Gostilna & Bar',
      payerStreet: 'Glavna 1',
      payerCityPostal: '1000 Ljubljana',
      amountCents: Number.NaN,
      purpose: 'Racun 1',
      dueDateIso: '2026-06-15',
      recipientIban: 'SI56 2633 0001 2039 086',
      recipientReference: 'SI00 1-1-1',
      recipientName: 'Podjetje d.o.o.',
      recipientStreet: 'Cesta 2',
      recipientCityPostal: '1000 Ljubljana',
    });

    expect(payload.endsWith('\n')).toBe(true);
    const lines = payload.slice(0, -1).split('\n');
    expect(lines).toHaveLength(20);
    expect(lines[0]).toBe('UPNQR');
    expect(lines[8]).toBe('00000000000');
    const body = lines.slice(0, 19).join('\n') + '\n';
    expect(lines[19]).toBe(String(body.length).padStart(3, '0'));
  });

  it('computeDueDateIso handles NaN dueDays without throwing', () => {
    expect(computeDueDateIso('2026-06-10T12:00:00.000Z', Number.NaN)).toBe('2026-06-10');
    expect(computeDueDateIso('2026-06-10T12:00:00.000Z', 8)).toBe('2026-06-18');
  });

  it('isValidIban validates MOD 97 check digits', () => {
    expect(isValidIban('SI56 2633 0001 2039 086')).toBe(true);
    expect(isValidIban('SI56 2633 0001 2039 087')).toBe(false);
  });

  it('buildUbl21InvoiceXml escapes XML special characters and uses Slovenian pluralDays', () => {
    const order = makeOrder({
      buyerCompanyName: 'Kava & Čaj <Plus>',
      lines: [makeLine({ nameSnapshot: 'Riba "Na žaru"', lineTotalCents: 1200 })],
      subtotalCents: 1200,
      totalDueCents: 1200,
    });
    const xml = buildUbl21InvoiceXml(order, makeSettings(), [], { dueDaysOverride: 1 });
    expect(xml).toContain('Kava &amp; Čaj &lt;Plus&gt;');
    expect(xml).toContain('Riba &quot;Na žaru&quot;');
    expect(xml).toContain('Rok plačila: 1 dan');
  });
});
