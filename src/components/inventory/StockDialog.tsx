import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { MenuItem, StockChange } from '../../types';
import { formatStockQty, roundStockQty } from '../../lib/stock';
import { DishImage } from '../DishImage';
import { Modal } from '../Modal';
import { pluralArticles } from '../../lib/plural';

export type StockDialogMode = 'restock' | 'count' | 'waste' | 'bulk_count';

interface StockDialogProps {
  open: boolean;
  mode: StockDialogMode;
  item: MenuItem | null;
  trackedItems: MenuItem[];
  scopeLabel?: string;
  onApply: (changes: StockChange[], toastMsg: string) => void;
  onClose: () => void;
}

export function StockDialog({
  open,
  mode,
  item,
  trackedItems,
  scopeLabel,
  onApply,
  onClose,
}: StockDialogProps) {
  const [amount, setAmount] = useState(1);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('Fizično štetje');
  const [bulkCounts, setBulkCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setNote('');
    if (mode === 'restock' && item) {
      setAmount(Math.max(1, roundStockQty(item.parLevel - item.stockOnHand)));
    } else if (mode === 'count' && item) {
      setAmount(item.stockOnHand);
      setReason('Fizično štetje');
    } else if (mode === 'waste' && item) {
      setAmount(Math.min(1, item.stockOnHand));
      setReason('Razlito / padlo');
    } else if (mode === 'bulk_count') {
      const map: Record<string, number> = {};
      for (const it of trackedItems) {
        map[it.id] = it.stockOnHand;
      }
      setBulkCounts(map);
    }
  }, [open, mode, item, trackedItems]);

  const title =
    mode === 'restock'
      ? 'Dopolni zalogo'
      : mode === 'count'
      ? 'Nastavi stanje zaloge'
      : mode === 'waste'
      ? 'Zabeleži odpadek'
      : scopeLabel
      ? `Inventura zaloge · ${scopeLabel}`
      : 'Inventura zaloge';

  const unitLabel = item?.stockUnit && item.stockUnit !== 'kos' ? item.stockUnit : 'kos';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'bulk_count') {
      const changes: StockChange[] = [];
      for (const it of trackedItems) {
        const rawVal = bulkCounts[it.id] ?? it.stockOnHand;
        const nextVal = Math.max(0, roundStockQty(rawVal));
        if (nextVal !== it.stockOnHand) {
          changes.push({
            menuItemId: it.id,
            setTo: nextVal,
            reason: 'count',
            note: scopeLabel ? `Inventura (${scopeLabel})` : 'Skupna inventura zaloge',
          });
        }
      }
      onApply(
        changes,
        changes.length > 0
          ? `Stanje posodobljeno za ${changes.length} ${pluralArticles(changes.length)}.`
          : 'Nobeno stanje ni bilo spremenjeno.'
      );
      return;
    }

    if (!item) return;

    const cleanAmount = roundStockQty(amount);

    if (mode === 'restock') {
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        setError('Vnesite količino večjo od 0.');
        return;
      }
      const nextOnHand = roundStockQty(item.stockOnHand + cleanAmount);
      onApply(
        [
          {
            menuItemId: item.id,
            change: cleanAmount,
            reason: 'restock',
            note: note.trim() || 'Dopolnjena zaloga',
          },
        ],
        `Dodano ${formatStockQty(cleanAmount, item.stockUnit)} × ${item.name}. Novo stanje: ${formatStockQty(nextOnHand, item.stockUnit)}.`
      );
      return;
    }

    if (mode === 'count') {
      if (!Number.isFinite(cleanAmount) || cleanAmount < 0) {
        setError('Stanje ne more biti negativno.');
        return;
      }
      onApply(
        [
          {
            menuItemId: item.id,
            setTo: cleanAmount,
            reason: 'count',
            note: note.trim() ? `${reason}: ${note.trim()}` : reason,
          },
        ],
        `Stanje za ${item.name} posodobljeno na ${formatStockQty(cleanAmount, item.stockUnit)}.`
      );
      return;
    }

    if (mode === 'waste') {
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > item.stockOnHand) {
        setError(`Vnesite med 0,01 in ${formatStockQty(item.stockOnHand, item.stockUnit)}.`);
        return;
      }
      onApply(
        [
          {
            menuItemId: item.id,
            change: -cleanAmount,
            reason: 'waste',
            note: note.trim() ? `${reason}: ${note.trim()}` : reason,
          },
        ],
        `Zabeležen odpadek: ${formatStockQty(cleanAmount, item.stockUnit)} × ${item.name}.`
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="stock-dialog-title"
      maxWidthClass={mode === 'bulk_count' ? 'max-w-[580px]' : 'max-w-[440px]'}
    >
      <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
        <h2 id="stock-dialog-title" className="font-serif font-semibold text-[20px] text-[#282824]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zapri okno za zalogo"
          className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D] hover:bg-[#F7F6F3]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
        {mode !== 'bulk_count' && item && (
          <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
            <DishImage
              item={item}
              variant="thumb"
              sizes="60px"
              rounded="rounded-[4px]"
              className="w-[60px] h-[40px] shrink-0"
            />
            <div className="min-w-0">
              <div className="font-serif font-semibold text-[15px] text-[#282824] truncate">
                {item.name}
              </div>
              <div className="text-[12px] text-[#63635D] tabular-nums">
                Trenutno na zalogi: {formatStockQty(item.stockOnHand, item.stockUnit)} · Cilj: {formatStockQty(item.parLevel, item.stockUnit)}
              </div>
            </div>
          </div>
        )}

        {mode === 'restock' && item && (
          <>
            <div>
              <label htmlFor="stock-amount" className="block text-[13px] font-semibold text-[#282824] mb-1">
                Dodaj količino ({unitLabel})
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="stock-amount"
                  type="number"
                  min={0.01}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                  className="w-28 h-11 px-3 rounded-[6px] border border-[#DEDFD8] font-semibold text-[15px] tabular-nums"
                />
                {[1, 5, 10].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => setAmount((a) => roundStockQty(a + inc))}
                    className="h-11 px-3 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
                  >
                    +{inc}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="stock-note" className="block text-[13px] font-semibold text-[#282824] mb-1">
                Opomba (neobvezno)
              </label>
              <input
                id="stock-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="npr. Dostava dobavitelja"
                className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] text-[14px]"
              />
            </div>

            <div className="text-[13px] font-semibold text-[#256044] tabular-nums">
              Stanje po dopolnitvi: {formatStockQty(roundStockQty(item.stockOnHand + Math.max(0, amount)), item.stockUnit)}
            </div>
          </>
        )}

        {mode === 'count' && item && (
          <>
            <div>
              <label htmlFor="stock-count" className="block text-[13px] font-semibold text-[#282824] mb-1">
                Prešteto na zalogi ({unitLabel})
              </label>
              <input
                id="stock-count"
                type="number"
                min={0}
                step="any"
                value={amount}
                onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] font-semibold text-[15px] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="count-reason" className="block text-[13px] font-semibold text-[#282824] mb-1">
                Razlog
              </label>
              <select
                id="count-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[14px]"
              >
                <option value="Fizično štetje">Fizično štetje</option>
                <option value="Popravek">Popravek</option>
              </select>
            </div>

            <div className="text-[13px] font-semibold text-[#282824] tabular-nums">
              Sprememba:{' '}
              {roundStockQty(amount - item.stockOnHand) >= 0
                ? `+${roundStockQty(amount - item.stockOnHand)}`
                : `−${Math.abs(roundStockQty(amount - item.stockOnHand))}`}
            </div>
          </>
        )}

        {mode === 'waste' && item && (
          <>
            <div>
              <label htmlFor="waste-amount" className="block text-[13px] font-semibold text-[#282824] mb-1">
                Odpisana količina ({unitLabel})
              </label>
              <input
                id="waste-amount"
                type="number"
                min={0.01}
                step="any"
                max={Math.max(0.01, item.stockOnHand)}
                value={amount}
                onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] font-semibold text-[15px] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="waste-reason" className="block text-[13px] font-semibold text-[#282824] mb-1">
                Razlog
              </label>
              <select
                id="waste-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full h-11 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[14px]"
              >
                <option value="Razlito / padlo">Razlito / padlo</option>
                <option value="Pokvarjeno">Pokvarjeno</option>
                <option value="Prekuhano">Prekuhano</option>
                <option value="Malica osebja">Malica osebja</option>
              </select>
            </div>
          </>
        )}

        {mode === 'bulk_count' && (
          <div className="border border-[#DEDFD8] rounded-lg overflow-hidden">
            {trackedItems.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-[#63635D]">
                V tem sklopu trenutno ni sledenih artiklov.
              </p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                  <tr>
                    <th className="py-2.5 px-3">Artikel</th>
                    <th className="py-2.5 px-3 text-right">Trenutno</th>
                    <th className="py-2.5 px-3 text-right">Prešteto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
                  {trackedItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-3 font-medium text-[#282824]">
                        {it.name}
                        {it.stockUnit && it.stockUnit !== 'kos' && (
                          <span className="ml-1.5 text-[11px] text-[#63635D]">({it.stockUnit})</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right text-[#63635D] tabular-nums">
                        {formatStockQty(it.stockOnHand, it.stockUnit)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          aria-label={`Prešteto na zalogi za ${it.name}`}
                          value={bulkCounts[it.id] ?? it.stockOnHand}
                          onChange={(e) =>
                            setBulkCounts((prev) => ({
                              ...prev,
                              [it.id]: Math.max(0, Number(e.target.value)),
                            }))
                          }
                          className="w-20 h-11 px-2 rounded-[6px] border border-[#DEDFD8] text-right font-semibold tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {error && <p className="text-[12px] text-[#AD3030]">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[14px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
          >
            Prekliči
          </button>
          <button
            type="submit"
            disabled={mode === 'bulk_count' && trackedItems.length === 0}
            className={`h-11 px-5 rounded-lg text-white text-[14px] font-semibold disabled:opacity-45 ${
              mode === 'waste'
                ? 'bg-[#AD3030] hover:bg-[#8f2626]'
                : 'bg-[#3D580B] hover:bg-[#314609]'
            }`}
          >
            {mode === 'restock'
              ? 'Dodaj zalogo'
              : mode === 'count'
              ? 'Shrani stanje'
              : mode === 'waste'
              ? 'Zabeleži odpadek'
              : 'Shrani stanja'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
