import { afterEach, describe, expect, it } from 'vitest';
import { generateReportCSV, sanitizeCsvValue } from '../src/lib/reports';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  OFFICE_KEYS,
  loadChartOfAccounts,
  loadItemAccountMap,
  loadSuppliers,
  loadVkrEntries,
} from '../src/lib/officeStore';
import {
  loadCustomerEInvoiceMap,
  loadEInvoiceLog,
  loadIssuerEInvoiceSettings,
} from '../src/lib/eInvoiceStore';

describe('sanitizeCsvValue and officeStore/eInvoiceStore JSON shape guards', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('neutralizes formula-injection prefixes while preserving negative numeric strings', () => {
    expect(sanitizeCsvValue('=HYPERLINK("https://evil.example")')).toBe(
      '\'=HYPERLINK("https://evil.example")'
    );
    expect(sanitizeCsvValue('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvValue('@cmd')).toBe("'@cmd");
    expect(sanitizeCsvValue('-12.50')).toBe('-12.50');
    expect(sanitizeCsvValue('-12,50')).toBe('-12,50');
    expect(sanitizeCsvValue('Janez Novak')).toBe('Janez Novak');
  });

  it('returns safe defaults when localStorage contains malformed or wrong-shaped JSON', () => {
    window.localStorage.setItem(OFFICE_KEYS.VKR, '{"not":"an array"}');
    window.localStorage.setItem(OFFICE_KEYS.SUPPLIERS, '"string"');
    window.localStorage.setItem(OFFICE_KEYS.ACCOUNTS, '123');
    window.localStorage.setItem(OFFICE_KEYS.ITEM_ACCOUNTS, '["array"]');
    window.localStorage.setItem('markecpos_office_einvoice_issuer_v1', '["bad"]');
    window.localStorage.setItem('markecpos_office_customer_einvoice_v1', '42');
    window.localStorage.setItem('markecpos_office_einvoice_log_v1', '{"bad":true}');

    expect(loadVkrEntries()).toEqual([]);
    expect(loadSuppliers()).toEqual([]);
    expect(loadChartOfAccounts()).toEqual(DEFAULT_CHART_OF_ACCOUNTS);
    expect(loadItemAccountMap()).toEqual({});
    expect(loadIssuerEInvoiceSettings().country).toBe('SI');
    expect(loadCustomerEInvoiceMap()).toEqual({});
    expect(loadEInvoiceLog()).toEqual([]);
  });

  it('generateReportCSV returns only header row for invalid date bounds', () => {
    const csv = generateReportCSV([], 'invalid-date', '2026-12-31', [], []);
    expect(csv.split('\n')).toHaveLength(1);
    expect(csv).toContain('Datum');
  });
});
