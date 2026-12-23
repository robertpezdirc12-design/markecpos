import { useMemo, useState } from 'react';
import { PackagePlus, Search } from 'lucide-react';
import { Category, MenuItem } from '../../types';
import { StockScope, formatStockQty, isDrinkMenuItem, stockStatus } from '../../lib/stock';
import { formatCents } from '../../lib/totals';

interface NormativesSectionProps {
  scope: StockScope;
  allItems: MenuItem[];
  categories?: Category[];
  onQuickRestock: (item: MenuItem) => void;
}

export function NormativesSection({
  scope,
  allItems,
  categories,
  onQuickRestock,
}: NormativesSectionProps) {
  const [subMode, setSubMode] = useState<'recipes' | 'raw'>('recipes');
  const [search, setSearch] = useState('');

  const itemMap = useMemo(() => new Map(allItems.map((m) => [m.id, m])), [allItems]);

  const scopedRawItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems
      .filter((m) => {
        if (m.archived || m.category !== 'stock_raw') return false;
        if (scope !== 'all') {
          const isDrink = isDrinkMenuItem(m, categories);
          if (scope === 'drinks' && !isDrink) return false;
          if (scope === 'food' && isDrink) return false;
        }
        if (q && !m.name.toLowerCase().includes(q) && !m.code.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allItems, scope, categories, search]);

  const scopedRecipeItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems
      .filter((m) => {
        if (m.archived || !Array.isArray(m.recipeIngredients) || m.recipeIngredients.length === 0) {
          return false;
        }
        if (scope !== 'all') {
          const isDrink = isDrinkMenuItem(m, categories);
          if (scope === 'drinks' && !isDrink) return false;
          if (scope === 'food' && isDrink) return false;
        }
        if (q) {
          const ingMatch = m.recipeIngredients.some((ing) =>
            ing.ingredientName.toLowerCase().includes(q)
          );
          if (!m.name.toLowerCase().includes(q) && !m.code.toLowerCase().includes(q) && !ingMatch) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allItems, scope, categories, search]);

  const computeMaxPortions = (item: MenuItem): number | null => {
    if (!item.recipeIngredients || item.recipeIngredients.length === 0) return null;
    let minPortions = Infinity;
    for (const ing of item.recipeIngredients) {
      const raw = itemMap.get(ing.ingredientItemId);
      if (!raw || !raw.trackStock || ing.quantityPerUnit <= 0) continue;
      const possible = Math.floor(raw.stockOnHand / ing.quantityPerUnit);
      if (possible < minPortions) minPortions = possible;
    }
    return minPortions === Infinity ? null : Math.max(0, minPortions);
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EAE9E3] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubMode('recipes')}
            className={`h-9 px-3.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${
              subMode === 'recipes'
                ? 'bg-white text-[#282824]'
                : 'text-[#63635D] hover:text-[#282824]'
            }`}
          >
            Jedi &amp; pijače z normativi ({scopedRecipeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setSubMode('raw')}
            className={`h-9 px-3.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${
              subMode === 'raw'
                ? 'bg-white text-[#282824]'
                : 'text-[#63635D] hover:text-[#282824]'
            }`}
          >
            Surovine v skladišču ({scopedRawItems.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Išči artikel ali surovino..."
            className="w-full h-10 pl-9 pr-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
          />
        </div>
      </div>

      {subMode === 'recipes' ? (
        <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-x-auto">
          {scopedRecipeItems.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-[#63635D]">
              V tem sklopu ni artiklov z normativi za ta iskalni niz.
            </p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                <tr>
                  <th className="py-3 px-4">Prodajni artikel</th>
                  <th className="py-3 px-3 text-right">Cena</th>
                  <th className="py-3 px-3">Odšteti normativi na 1 prodano enoto</th>
                  <th className="py-3 px-4 text-right">Možnih porcij iz zaloge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
                {scopedRecipeItems.map((it) => {
                  const maxPortions = computeMaxPortions(it);
                  return (
                    <tr key={it.id} className="hover:bg-[#F7F6F3]/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#282824]">{it.name}</div>
                        <div className="text-[11px] text-[#63635D]">{it.code}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-[#282824] tabular-nums">
                        {formatCents(it.priceCents)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="space-y-1">
                          {(it.recipeIngredients || []).map((ing) => {
                            const raw = itemMap.get(ing.ingredientItemId);
                            const st = raw ? stockStatus(raw) : 'untracked';
                            return (
                              <div
                                key={`${it.id}-${ing.ingredientItemId}`}
                                className="flex items-center justify-between gap-3 text-[12px]"
                              >
                                <span className="text-[#282824]">
                                  <strong className="tabular-nums">
                                    −{formatStockQty(ing.quantityPerUnit, ing.unit)}
                                  </strong>{' '}
                                  {raw ? raw.name : ing.ingredientName}
                                </span>
                                {raw && (
                                  <span
                                    className={`text-[11px] tabular-nums shrink-0 ${
                                      st === 'out'
                                        ? 'text-[#AD3030] font-semibold'
                                        : st === 'low'
                                        ? 'text-[#825400] font-semibold'
                                        : 'text-[#63635D]'
                                    }`}
                                  >
                                    Na zalogi: {formatStockQty(raw.stockOnHand, raw.stockUnit)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums">
                        {maxPortions === null ? (
                          <span className="text-[#63635D]">—</span>
                        ) : maxPortions === 0 ? (
                          <span className="text-[#AD3030]">0 porcij</span>
                        ) : maxPortions <= 10 ? (
                          <span className="text-[#825400]">{maxPortions} porcij</span>
                        ) : (
                          <span className="text-[#256044]">{maxPortions} porcij</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-x-auto">
          {scopedRawItems.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-[#63635D]">
              Ni ustreznih surovin.
            </p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                <tr>
                  <th className="py-3 px-4">Surovina / Sestavina</th>
                  <th className="py-3 px-3">Uporaba v recepturah</th>
                  <th className="py-3 px-3 text-right">Na zalogi</th>
                  <th className="py-3 px-3 text-right">Cilj</th>
                  <th className="py-3 px-4 text-right">Dejanje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
                {scopedRawItems.map((raw) => {
                  const st = stockStatus(raw);
                  return (
                    <tr key={raw.id} className="hover:bg-[#F7F6F3]/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#282824]">{raw.name}</div>
                        <div className="text-[11px] text-[#63635D]">{raw.code}</div>
                      </td>
                      <td className="py-3 px-3 text-[12px] text-[#63635D] max-w-[280px]">
                        {raw.description}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold tabular-nums ${
                          st === 'out'
                            ? 'text-[#AD3030]'
                            : st === 'low'
                            ? 'text-[#825400]'
                            : 'text-[#282824]'
                        }`}
                      >
                        {formatStockQty(raw.stockOnHand, raw.stockUnit)}
                      </td>
                      <td className="py-3 px-3 text-right text-[#63635D] tabular-nums">
                        {formatStockQty(raw.parLevel, raw.stockUnit)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onQuickRestock(raw)}
                          className="h-9 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3] inline-flex items-center gap-1.5"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          Dopolni
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
