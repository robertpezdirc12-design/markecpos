import { describe, expect, it, vi } from 'vitest';
import { sanitizeSheetName, sanitizeXlsxCell, type XlsxSheet } from '../src/lib/xlsx';

const mockDownload = vi.fn<(filename: string, sheets: XlsxSheet[]) => void>();

vi.mock('../src/lib/xlsx', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/xlsx')>();
  return {
    ...actual,
    downloadXlsx: (filename: string, sheets: XlsxSheet[]) => mockDownload(filename, sheets),
  };
});

import { exportReceivedDeliveriesForAccountingXlsx } from '../src/lib/accountingExports';
import type { DeliveryNote, MenuItem } from '../src/types';

describe('Batch 13 XLSX hardening and accounting journal balance', () => {
  it('sanitizeSheetName strips invalid Excel chars, trims, truncates, and falls back to List1', () => {
    expect(sanitizeSheetName('///???')).toBe('List1');
    expect(sanitizeSheetName('  Računi: 2026 [Q1] / SI  ')).toBe('Računi 2026 Q1 SI');
    expect(sanitizeSheetName('A'.repeat(45))).toHaveLength(31);
  });

  it('sanitizeXlsxCell neutralizes formula strings while preserving numeric values', () => {
    expect(sanitizeXlsxCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeXlsxCell('@cmd')).toBe("'@cmd");
    expect(sanitizeXlsxCell('-12,50')).toBe('-12,50');
    expect(sanitizeXlsxCell(-12.5)).toBe(-12.5);
    expect(sanitizeXlsxCell('Kava s smetano')).toBe('Kava s smetano');
  });

  it('exportReceivedDeliveriesForAccountingXlsx keeps debits equal to credits even for negative VAT returns', () => {
    mockDownload.mockClear();
    const delivery = {
      id: 'd1',
      docNumber: 'DOB-STORNO-1',
      docDate: '2026-06-10',
      receivedAt: '2026-06-10T10:00:00.000Z',
      supplier: 'Dobavitelj d.o.o.',
      scope: 'food',
      totalCostCents: -1000,
      lines: [
        {
          menuItemId: 'm1',
          itemName: 'Moka',
          qty: -2,
          unit: 'kg',
          unitCostCents: 500,
          lineTotalCents: -1000,
        },
      ],
    } as unknown as DeliveryNote;

    const menuItems = [
      { id: 'm1', name: 'Moka', category: 'Sestavine', taxCategory: 'reduced' },
    ] as MenuItem[];

    const count = exportReceivedDeliveriesForAccountingXlsx(
      [delivery],
      menuItems,
      {},
      'vasco',
      '2026-06-01',
      '2026-06-30'
    );
    expect(count).toBe(1);
    const sheets = mockDownload.mock.calls[0][1];
    const journalRows = sheets[1].rows.slice(1);
    const totalDebit = journalRows.reduce((s, r) => s + Number(r[5] || 0), 0);
    const totalCredit = journalRows.reduce((s, r) => s + Number(r[6] || 0), 0);
    expect(journalRows.some((r) => r[3] === '1600')).toBe(true);
    expect(Number(totalDebit.toFixed(2))).toBe(Number(totalCredit.toFixed(2)));
  });
});
