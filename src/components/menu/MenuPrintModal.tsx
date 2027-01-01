import { useEffect } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { Category, MenuItem, RestaurantSettings } from '../../types';
import { formatCents, formatPercentSl } from '../../lib/totals';
import { downloadXlsx, type XlsxCell } from '../../lib/xlsx';
import { ArticleMeta, CategoryMeta } from '../../lib/articleMetaStore';
import { pluralArticles } from '../../lib/plural';
import { dateKey } from '../../lib/time';

interface MenuPrintModalProps {
  open: boolean;
  onClose: () => void;
  menuItems: MenuItem[];
  categories: Category[];
  settings: Pick<RestaurantSettings, 'name' | 'address'>;
  articleMetaMap: Record<string, ArticleMeta>;
  categoryMetaMap: Record<string, CategoryMeta>;
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function MenuPrintModal({
  open,
  onClose,
  menuItems,
  categories,
  settings,
  articleMetaMap,
  categoryMetaMap,
  onShowToast,
}: MenuPrintModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const grouped = sortedCategories
    .map((cat) => {
      const parentId = categoryMetaMap[cat.id]?.parentId;
      const parentName = parentId ? categories.find((c) => c.id === parentId)?.name : null;
      const items = menuItems
        .filter((m) => !m.archived && m.category === cat.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'sl'));
      return { cat, parentName, items, tempRemoved: Boolean(categoryMetaMap[cat.id]?.tempRemoved) };
    })
    .filter((g) => g.items.length > 0);

  const handleExportXlsx = () => {
    const rows: XlsxCell[][] = [
      [
        'Nadrejena skupina',
        'Skupina',
        'Šifra',
        'Naziv artikla',
        'Napis na tipki',
        'Cena z DDV (€)',
        'Izhodni DDV (%)',
        'Vhodni DDV (%)',
        'Maks. popust (%)',
        'Decimalna kol.',
        'Status',
      ],
    ];
    for (const g of grouped) {
      for (const it of g.items) {
        const meta = articleMetaMap[it.id] || {};
        const vat = it.taxCategory === 'exempt' ? 0 : it.taxCategory === 'standard' ? 22 : 9.5;
        rows.push([
          g.parentName || '',
          g.cat.name,
          it.code || '',
          it.name,
          meta.shortButtonLabel || '',
          Number((it.priceCents / 100).toFixed(2)),
          vat,
          meta.inputVatRate ?? '',
          meta.maxDiscountPercent ?? '',
          meta.allowDecimalQty ? 'Da' : 'Ne',
          it.available ? 'Aktiven' : 'Umaknjen / razprodan',
        ]);
      }
    }
    downloadXlsx(`cenik_artikli_${dateKey(new Date())}.xlsx`, [
      { name: 'Prodajni artikli', rows },
    ]);
    onShowToast('Seznam prodajnih artiklov izvožen v Excel (.xlsx).', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-print-title"
        className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex flex-wrap justify-between items-center gap-2 no-print">
          <h3 id="menu-print-title" className="font-bold text-[16px] text-[#282824]">
            Tiskanje prodajnih artiklov po skupinah (Advantik 1.3.9)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportXlsx}
              className="h-9 px-3 rounded border border-[#DEDFD8] bg-white text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#F7F6F3]"
            >
              <Download className="w-3.5 h-3.5" />
              Izvozi Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded bg-[#3D580B] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#314609]"
            >
              <Printer className="w-3.5 h-3.5" />
              Natisni / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded border border-[#DEDFD8] bg-white inline-flex items-center justify-center text-[#63635D]"
              aria-label="Zapri tiskanje menija"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-[13px]">
          <div className="pb-3 border-b border-[#282824] flex justify-between items-end">
            <div>
              <div className="text-[19px] font-bold text-[#282824]">{settings.name}</div>
              <div className="text-[#63635D] text-[12px]">{settings.address}</div>
            </div>
            <div className="text-right text-[12px] text-[#63635D]">
              <div className="font-semibold text-[#282824]">SEZNAM PRODAJNIH ARTIKLOV</div>
              <div>Datum: {new Date().toLocaleDateString('sl-SI')}</div>
            </div>
          </div>

          {grouped.map((g) => (
            <div key={g.cat.id} className="break-inside-avoid space-y-1.5">
              <div className="text-[14px] font-bold text-[#282824] border-b border-[#DEDFD8] pb-1 flex items-center justify-between">
                <span>
                  {g.parentName ? `${g.parentName} → ` : ''}
                  {g.cat.name}
                  {g.tempRemoved ? ' (začasno umaknjeno)' : ''}
                </span>
                <span className="text-[11px] font-normal text-[#63635D]">
                  {g.items.length} {pluralArticles(g.items.length)}
                </span>
              </div>
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="text-[#63635D]">
                  <tr>
                    <th className="py-1 w-24">Šifra</th>
                    <th className="py-1">Naziv artikla</th>
                    <th className="py-1 text-right w-20">DDV</th>
                    <th className="py-1 text-right w-24">Cena</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8]/60">
                  {g.items.map((it) => {
                    const vat = it.taxCategory === 'exempt' ? '0 %' : it.taxCategory === 'standard' ? '22 %' : '9,5 %';
                    const meta = articleMetaMap[it.id];
                    return (
                      <tr key={it.id} className={!it.available ? 'opacity-50 line-through' : ''}>
                        <td className="py-1 font-mono text-[#63635D]">{it.code}</td>
                        <td className="py-1 font-medium text-[#282824]">
                          {it.name}
                          {meta?.maxDiscountPercent !== undefined && meta.maxDiscountPercent !== null && (
                            <span className="ml-2 text-[10px] text-[#63635D]">
                              (maks. popust {formatPercentSl(meta.maxDiscountPercent)})
                            </span>
                          )}
                          {meta?.allowDecimalQty && (
                            <span className="ml-2 text-[10px] text-[#63635D]">(decimalna kol.)</span>
                          )}
                        </td>
                        <td className="py-1 text-right tabular-nums text-[#63635D]">{vat}</td>
                        <td className="py-1 text-right tabular-nums font-semibold text-[#282824]">
                          {meta?.priceAtSale ? 'ob prodaji' : formatCents(it.priceCents)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
