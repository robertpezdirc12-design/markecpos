import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestFiscalSign } from '../src/lib/fiscalClient';
import { dateKey } from '../src/lib/time';
import { getFiscalLocalDateParts } from '../api/_lib/fiscalApiHandlers';
import { makeOrder } from './fixtures';
import type { RestaurantSettings } from '../src/types';

vi.mock('../src/firebase', () => ({
  auth: { currentUser: null },
}));

describe('fiscalClient error parsing and local dateKey', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extracts human-readable JSON error messages from requestFiscalSign', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, error: 'Vaše potrdilo je poteklo.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const order = makeOrder({ orderNumber: 'RAC-100', totalDueCents: 1200 });
    const settings = {
      name: 'Test Bistro',
      fiscalCountry: 'SI',
      receiptTaxId: 'SI12345678',
      businessPremiseId: 'PROSTOR-1',
      deviceId: 'BLAG-1',
      taxRatePercent: 22,
      taxRateReducedPercent: 9.5,
      fiscalEnv: 'sandbox',
    } as unknown as RestaurantSettings;

    await expect(requestFiscalSign(order, settings)).rejects.toThrow(
      'Vaše potrdilo je poteklo.'
    );
  });

  it('formats local calendar dateKey without UTC shift after midnight', () => {
    // Local 2026-12-31 00:30:00 should always return 2026-12-31 regardless of UTC offset
    const localAfterMidnight = new Date(2026, 11, 31, 0, 30, 0);
    expect(dateKey(localAfterMidnight)).toBe('2026-12-31');
  });

  it('formats FURS/CIS fiscal timestamps in Europe/Ljubljana and Europe/Zagreb (CET/CEST and midnight)', () => {
    // 2026-01-15T23:30:45Z is 2026-01-16 00:30:45 in CET (+01:00)
    const winter = getFiscalLocalDateParts(new Date('2026-01-15T23:30:45Z'), 'SI');
    expect(winter).toEqual({
      year: '2026',
      month: '01',
      day: '16',
      hour: '00',
      minute: '30',
      second: '45',
    });

    // 2026-07-15T22:05:09Z is 2026-07-16 00:05:09 in CEST (+02:00)
    const summer = getFiscalLocalDateParts(new Date('2026-07-15T22:05:09Z'), 'HR');
    expect(summer).toEqual({
      year: '2026',
      month: '07',
      day: '16',
      hour: '00',
      minute: '05',
      second: '09',
    });
  });
});
