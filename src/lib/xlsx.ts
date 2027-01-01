import * as XLSX from 'xlsx';

export type XlsxCell = string | number | null | undefined;

export interface XlsxSheet {
  name: string;
  rows: XlsxCell[][];
}

export function sanitizeSheetName(name: string | null | undefined): string {
  const cleaned = (name || '')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || 'List1';
}

export function sanitizeXlsxCell(cell: XlsxCell): XlsxCell {
  if (typeof cell !== 'string') return cell;
  if (/^-?\d+(?:[.,]\d+)?$/.test(cell.trim())) return cell;
  if (/^[=+\-@\t\r]/.test(cell)) return `'${cell}`;
  return cell;
}

/**
 * Prenese pravo Excel datoteko (.xlsx) z enim ali več delovnimi listi.
 */
export function downloadXlsx(filename: string, sheets: XlsxSheet[]): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const safeRows = sheet.rows.map((row) => row.map(sanitizeXlsxCell));
    const ws = XLSX.utils.aoa_to_sheet(safeRows);
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheet.name));
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

