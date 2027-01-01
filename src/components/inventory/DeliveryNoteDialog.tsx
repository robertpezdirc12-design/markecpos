import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Search, Trash2, X } from 'lucide-react';
import { Category, DeliveryNoteDraftInput, MenuItem } from '../../types';
import { StockScope, formatStockQty, isDrinkMenuItem, roundStockQty } from '../../lib/stock';
import { matchesFoldedSearch } from '../../lib/search';
import { formatCents, parseEurToCents } from '../../lib/totals';
import { dateKey } from '../../lib/time';
import { Modal } from '../Modal';

interface DeliveryNoteLine {
  menuItemId: string;
  qty: number;
  unitCostEur: string;
}

interface DeliveryNoteDialogProps {
  open: boolean;
  scope: StockScope;
  allItems: MenuItem[];
  categories?: Category[];
  prefillLines?: Array<{ menuItemId: string; qty: number }> | null;
  prefillSupplier?: string;
  onSubmitDeliveryNote: (draft: DeliveryNoteDraftInput) => void;
  onClose: () => void;
}

const SUPPLIER_PRESETS = [
  'Roto / Pivovarna Laško Union',
  'Velpro / Konzum Veleprodaja',
  'Mercator Cash & Carry',
  'Metro / Tuš Cash & Carry',
  'Kmetijska zadruga / Meso Kamnik',
  'Vinska klet / Lokalni vinar',
  'Pekarna / Slaščičarna',
];

export function DeliveryNoteDialog({
  open,
  scope,
  allItems,
  categories,
  prefillLines,
  prefillSupplier,
  onSubmitDeliveryNote,
  onClose,
}: DeliveryNoteDialogProps) {
  const [supplier, setSupplier] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [docDate, setDocDate] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [pickerFilter, setPickerFilter] = useState<'all' | 'raw' | 'below_par'>('all');
  const [lines, setLines] = useState<DeliveryNoteLine[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const today = dateKey(new Date());
    const randSuffix = String(Math.floor(100 + Math.random() * 900));
    setSupplier(prefillSupplier || '');
    setDocNumber(`DOB-${today.slice(0, 4)}-${randSuffix}`);
    setDocDate(today);
    setNote('');
    setSearch('');
    setPickerFilter('all');
    setLines(
      prefillLines && prefillLines.length > 0
        ? prefillLines.map((l) => ({
            menuItemId: l.menuItemId,
            qty: roundStockQty(Math.max(0.01, l.qty)),
            unitCostEur: '',
          }))
        : []
    );
    setError('');
  }, [open, prefillLines, prefillSupplier]);

  const itemMap = useMemo(() => new Map(allItems.map((m) => [m.id, m])), [allItems]);

  const scopedCatalog = useMemo(() => {
    return allItems.filter((m) => {
      if (m.archived) return false;
      if (scope === 'all') return true;
      const isDrink = isDrinkMenuItem(m, categories);
      return scope === 'drinks' ? isDrink : !isDrink;
    });
  }, [allItems, scope, categories]);

  const pickerResults = useMemo(() => {
    const list = scopedCatalog.filter((m) => {
      if (pickerFilter === 'raw' && m.category !== 'stock_raw') return false;
      if (pickerFilter === 'below_par' && (!m.trackStock || m.stockOnHand >= m.parLevel)) return false;
      return matchesFoldedSearch(search, m.name, m.code, m.description);
    });
    return list
      .sort((a, b) => {
        const aRaw = a.category === 'stock_raw' ? 0 : 1;
        const bRaw = b.category === 'stock_raw' ? 0 : 1;
        if (aRaw !== bRaw) return aRaw - bRaw;
        return a.name.localeCompare(b.name, 'sl');
      })
      .slice(0, 45);
  }, [scopedCatalog, search, pickerFilter]);

  const addLine = (item: MenuItem) => {
    setError('');
    setLines((prev) => {
      const existing = prev.find((l) => l.menuItemId === item.id);
      if (existing) {
        return prev.map((l) =>
          l.menuItemId === item.id ? { ...l, qty: roundStockQty(l.qty + 1) } : l
        );
      }
      const suggested =
        item.trackStock && item.parLevel > item.stockOnHand
          ? roundStockQty(item.parLevel - item.stockOnHand)
          : 1;
      return [...prev, { menuItemId: item.id, qty: suggested, unitCostEur: '' }];
    });
  };

  const handleLoadBelowPar = () => {
    const lowItems = scopedCatalog
      .filter((m) => m.trackStock && m.stockOnHand < m.parLevel)
      .slice(0, 40);
    if (lowItems.length === 0) {
      setError('V tem sklopu trenutno ni artiklov pod ciljno zalogo.');
      return;
    }
    setError('');
    setLines(
      lowItems.map((it) => ({
        menuItemId: it.id,
        qty: Math.max(1, roundStockQty(it.parLevel - it.stockOnHand)),
        unitCostEur: '',
      }))
    );
  };

  const totalCostCents = useMemo(() => {
    let sum = 0;
    for (const l of lines) {
      const unitCents = parseEurToCents(l.unitCostEur);
      if (Number.isFinite(unitCents) && unitCents > 0 && Number.isFinite(l.qty) && l.qty > 0) {
        sum += Math.round(unitCents * l.qty);
      }
    }
    return sum;
  }, [lines]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (lines.length === 0) {
      setError('Dodajte vsaj en artikel na dobavnico.');
      return;
    }
    const validLines = lines.filter((l) => Number.isFinite(l.qty) && l.qty > 0);
    if (validLines.length === 0) {
      setError('Količina mora biti večja od 0.');
      return;
    }

    const parsedLines = validLines.map((l) => {
      const parsedCostCents = parseEurToCents(l.unitCostEur);
      const unitCostCents =
        Number.isFinite(parsedCostCents) && parsedCostCents > 0 ? parsedCostCents : null;
      return {
        menuItemId: l.menuItemId,
        qty: roundStockQty(l.qty),
        unitCostCents,
      };
    });

    onSubmitDeliveryNote({
      docNumber: docNumber.trim() || 'DOB',
      supplier: supplier.trim() || 'Dobavitelj',
      docDate: docDate || dateKey(new Date()),
      scope,
      note: note.trim(),
      lines: parsedLines,
    });
  };

  const scopeTitle =
    scope === 'drinks'
      ? 'Pijača (Šank)'
      : scope === 'food'
      ? 'Hrana (Kuhinja)'
      : 'Vse skladišče';

  return (
    <Modal open={open} onClose={onClose} titleId="delivery-note-title" maxWidthClass="max-w-[960px]">
      <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
        <div>
          <h2 id="delivery-note-title" className="font-serif font-semibold text-[20px] text-[#282824] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#3D580B]" />
            Vnos dobavnice / prevzemnice · {scopeTitle}
          </h2>
          <p className="text-[12px] text-[#63635D] mt-0.5">
            Prevzem blaga od dobavitelja. Dokument se shrani v arhiv dobavnic (lokalno in v oblak), zaloga pa se takoj poveča.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zapri vnos dobavnice"
          className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D] hover:bg-[#F7F6F3]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-[#F7F6F3] p-3.5 rounded-lg border border-[#DEDFD8]">
          <div className="sm:col-span-2">
            <label htmlFor="dn-supplier" className="block text-[12px] font-semibold text-[#282824] mb-1">
              Dobavitelj
            </label>
            <input
              id="dn-supplier"
              list="dn-supplier-presets"
              type="text"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="npr. Roto, Metro, Mercator C&C..."
              className="w-full h-10 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
            />
            <datalist id="dn-supplier-presets">
              {SUPPLIER_PRESETS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="dn-number" className="block text-[12px] font-semibold text-[#282824] mb-1">
              Številka dobavnice / računa
            </label>
            <input
              id="dn-number"
              type="text"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              placeholder="npr. DOB-2026-014"
              className="w-full h-10 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px] tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="dn-date" className="block text-[12px] font-semibold text-[#282824] mb-1">
              Datum prevzema
            </label>
            <input
              id="dn-date"
              type="date"
              value={docDate}
              onChange={(e) => setDocDate(e.target.value)}
              className="w-full h-10 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="dn-note" className="block text-[12px] font-semibold text-[#282824] mb-1">
              Opomba prevzema (neobvezno)
            </label>
            <input
              id="dn-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="npr. Hladna veriga OK, vrnjena prazna embalaža 2 zaboja..."
              className="w-full h-9 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 flex flex-col gap-2.5 border border-[#DEDFD8] rounded-lg p-3 bg-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#63635D]">
                Dodaj artikle z dotikom
              </span>
              <button
                type="button"
                onClick={handleLoadBelowPar}
                className="text-[12px] font-semibold text-[#3D580B] hover:underline whitespace-nowrap"
              >
                + Vse pod ciljem
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#63635D] absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Išči artikel ali šifro..."
                className="w-full h-9 pl-8 pr-2.5 rounded-[6px] border border-[#DEDFD8] text-[13px]"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'all' as const, label: 'Vsi' },
                { key: 'raw' as const, label: 'Surovine / Normativi' },
                { key: 'below_par' as const, label: 'Pod ciljem' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setPickerFilter(t.key)}
                  className={`h-8 px-2.5 rounded text-[12px] font-semibold border whitespace-nowrap ${
                    pickerFilter === t.key
                      ? 'bg-[#282824] text-white border-[#282824]'
                      : 'bg-[#F7F6F3] text-[#63635D] border-[#DEDFD8]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="max-h-[280px] overflow-y-auto divide-y divide-[#DEDFD8] border-t border-[#DEDFD8]">
              {pickerResults.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-[#63635D]">
                  Ni ustreznih artiklov.
                </p>
              ) : (
                pickerResults.map((it) => {
                  const already = lines.some((l) => l.menuItemId === it.id);
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => addLine(it)}
                      className={`w-full py-2 px-2 text-left flex items-center justify-between gap-2 hover:bg-[#EDF3E4]/60 transition-colors ${
                        already ? 'bg-[#EDF3E4]/40' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#282824] truncate">
                          {it.name}
                        </div>
                        <div className="text-[11px] text-[#63635D] tabular-nums">
                          {it.code}
                          {it.trackStock
                            ? ` · Zaloga: ${formatStockQty(it.stockOnHand, it.stockUnit)}`
                            : ' · Brez sledenja'}
                        </div>
                      </div>
                      <span className="shrink-0 w-7 h-7 rounded bg-[#EDF3E4] text-[#3D580B] flex items-center justify-center">
                        <Plus className="w-4 h-4" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col border border-[#DEDFD8] rounded-lg bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#F7F6F3] border-b border-[#DEDFD8] flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#63635D]">
                Postavke na dobavnici ({lines.length})
              </span>
              {totalCostCents > 0 && (
                <span className="text-[13px] font-bold text-[#282824] tabular-nums">
                  Skupaj nabava: {formatCents(totalCostCents)}
                </span>
              )}
            </div>

            {lines.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#63635D] flex-1 flex flex-col items-center justify-center">
                <p>Kliknite artikle na levi strani za dodajanje na dobavnico.</p>
                <p className="mt-1 text-[12px]">
                  Lahko vnesete zaboje/kose (+6, +12, +24), kilograme ali litre ter nabavno ceno.
                </p>
              </div>
            ) : (
              <div className="max-h-[340px] overflow-y-auto divide-y divide-[#DEDFD8]">
                {lines.map((line) => {
                  const it = itemMap.get(line.menuItemId);
                  if (!it) return null;
                  const unit = it.stockUnit || 'kos';
                  const afterQty = roundStockQty(it.stockOnHand + Math.max(0, line.qty));
                  return (
                    <div key={line.menuItemId} className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[14px] font-semibold text-[#282824]">{it.name}</div>
                          <div className="text-[11px] text-[#63635D] tabular-nums">
                            Trenutno: {formatStockQty(it.stockOnHand, unit)} → Po prevzemu:{' '}
                            <strong className="text-[#256044]">
                              {formatStockQty(afterQty, unit)}
                            </strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((l) => l.menuItemId !== line.menuItemId))
                          }
                          aria-label={`Odstrani ${it.name}`}
                          className="p-1.5 text-[#AD3030] hover:bg-[#FDECEC] rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            aria-label={`Količina za ${it.name}`}
                            value={line.qty}
                            onChange={(e) => {
                              const rawNum = Number(e.target.value);
                              const v = Number.isFinite(rawNum) ? Math.max(0, rawNum) : 0;
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.menuItemId === line.menuItemId ? { ...l, qty: v } : l
                                )
                              );
                            }}
                            className="w-20 h-9 px-2 rounded border border-[#DEDFD8] text-right font-semibold text-[14px] tabular-nums"
                          />
                          <span className="text-[12px] text-[#63635D] min-w-[32px]">{unit}</span>
                        </div>

                        {[6, 12, 24].map((pack) => (
                          <button
                            key={pack}
                            type="button"
                            onClick={() =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.menuItemId === line.menuItemId
                                    ? { ...l, qty: roundStockQty(l.qty + pack) }
                                    : l
                                )
                              )
                            }
                            className="h-8 px-2 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-semibold text-[#282824] hover:bg-[#EAE8E1]"
                          >
                            +{pack}
                          </button>
                        ))}

                        <div className="ml-auto flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Nab. €/e"
                            aria-label={`Nabavna cena za ${it.name}`}
                            value={line.unitCostEur}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.menuItemId === line.menuItemId
                                    ? { ...l, unitCostEur: e.target.value }
                                    : l
                                )
                              )
                            }
                            className="w-24 h-9 px-2 rounded border border-[#DEDFD8] text-right text-[13px] tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {error && <p className="text-[13px] font-medium text-[#AD3030]">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#DEDFD8]">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[14px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
          >
            Prekliči
          </button>
          <button
            type="submit"
            disabled={lines.length === 0}
            className="h-11 px-5 rounded-lg bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] disabled:opacity-45 whitespace-nowrap"
          >
            Potrdi prevzem dobavnice ({lines.length})
          </button>
        </div>
      </form>
    </Modal>
  );
}
