import { describe, expect, it } from 'vitest';
import { computePeriodReport } from '../src/lib/reports';
import { mergeSuppliersFromDeliveries, suggestAccountForItem } from '../src/lib/officeStore';
import { checkArticleNamingWarnings } from '../src/lib/articleMetaStore';
import { formatFixedSl } from '../src/lib/totals';
import { makeLine, makeOrder } from './fixtures';
import type { DeliveryNote, MenuItem } from '../src/types';

describe('Batch 8 diacritics, formatting, and division guards', () => {
  it('computePeriodReport returns 0 tableTurns instead of Infinity when tableCount is 0', () => {
    const order = makeOrder({
      id: 'o1',
      type: 'dine_in',
      serviceStatus: 'closed',
      closedAt: '2026-05-10T12:00:00.000Z',
      openedAt: '2026-05-10T11:30:00.000Z',
      lines: [makeLine({ lineTotalCents: 1500 })],
      subtotalCents: 1500,
      totalDueCents: 1500,
      amountPaidCents: 1500,
    });
    const report = computePeriodReport([order], '2026-05-10', '2026-05-10', [], [], 0);
    expect(report.tableTurns).toBe(0);
    expect(Number.isFinite(report.tableTurns)).toBe(true);
    expect(report.hourly.every((h) => Number.isFinite(h.avgNetCents))).toBe(true);
  });

  it('mergeSuppliersFromDeliveries deduplicates suppliers ignoring Slovenian diacritics and case', () => {
    const existing = [
      {
        id: 'sup-1',
        name: 'Špehar d.o.o.',
        taxId: 'SI12345678',
        address: '',
        iban: '',
        phone: '',
        email: '',
        paymentDays: 14,
        defaultAccount: '4000',
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const deliveries = [
      { id: 'd1', supplier: 'spehar d.o.o.', scope: 'food' },
      { id: 'd2', supplier: 'Čebelica kmetija', scope: 'drinks' },
    ] as unknown as DeliveryNote[];

    const merged = mergeSuppliersFromDeliveries(existing, deliveries);
    expect(merged).toHaveLength(2);
    expect(merged.map((s) => s.name)).toContain('Špehar d.o.o.');
    expect(merged.map((s) => s.name)).toContain('Čebelica kmetija');
  });

  it('suggestAccountForItem routes Slovenian drink categories to 4010 and food to 4000', () => {
    const mk = (category: string) => ({ category } as MenuItem);
    expect(suggestAccountForItem(mk('Pijače'))).toBe('4010');
    expect(suggestAccountForItem(mk('Kava in čaj'))).toBe('4010');
    expect(suggestAccountForItem(mk('Vino'))).toBe('4010');
    expect(suggestAccountForItem(mk('Pivo'))).toBe('4010');
    expect(suggestAccountForItem(mk('Koktajli'))).toBe('4010');
    expect(suggestAccountForItem(mk('Glavne jedi'))).toBe('4000');
  });

  it('checkArticleNamingWarnings flags duplicate menu item names ignoring diacritics', () => {
    const warnings = checkArticleNamingWarnings(
      'cevapcici',
      [{ id: 'm1', name: 'Čevapčiči', archived: false }],
      null
    );
    expect(warnings.some((w) => w.includes('že obstaja'))).toBe(true);
  });

  it('formatFixedSl uses Slovenian decimal commas and handles non-finite inputs', () => {
    expect(formatFixedSl(12.5)).toBe('12,50');
    expect(formatFixedSl(33.333, 1)).toBe('33,3');
    expect(formatFixedSl(Number.NaN)).toBe('0,00');
    expect(formatFixedSl(Number.POSITIVE_INFINITY, 1)).toBe('0,0');
  });
});
