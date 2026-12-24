import { useEffect, useMemo, useState } from 'react';
import { Order } from '../types';
import { formatCents } from '../storage';
import { Modal } from './Modal';
import { Minus, Plus, Split, X } from 'lucide-react';

interface SplitCheckModalProps {
  isOpen: boolean;
  order: Order;
  onClose: () => void;
  onConfirmSplit: (moveQtyByLineId: Record<string, number>) => void;
}

export function SplitCheckModal({
  isOpen,
  order,
  onClose,
  onConfirmSplit,
}: SplitCheckModalProps) {
  const activeLines = useMemo(
    () => order.lines.filter((l) => !l.voided && l.quantity > 0),
    [order.lines]
  );
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});

  useEffect(() => {
    if (isOpen) {
      setSelectedQty({});
    }
  }, [isOpen, order.id]);

  const totalUnitsInOrder = useMemo(
    () => activeLines.reduce((sum, l) => sum + l.quantity, 0),
    [activeLines]
  );

  const selectedUnitsCount = useMemo(
    () => Object.values(selectedQty).reduce<number>((sum, q) => sum + Number(q), 0),
    [selectedQty]
  );

  const splitTotalCents = useMemo(() => {
    let movedAfterLines = 0;
    let totalAfterLines = 0;
    for (const line of activeLines) {
      const netLine = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
      totalAfterLines += netLine;
      const moveQ = selectedQty[line.id] || 0;
      if (moveQ <= 0) continue;
      if (moveQ >= line.quantity) {
        movedAfterLines += netLine;
      } else {
        const movedDisc = Math.round((line.lineDiscountCents * moveQ) / line.quantity);
        movedAfterLines += Math.max(0, line.unitPriceCentsSnapshot * moveQ - movedDisc);
      }
    }
    if (movedAfterLines <= 0) return 0;

    let orderDiscountOnMoved = 0;
    if (order.orderDiscounts && order.orderDiscounts.length > 0 && totalAfterLines > 0) {
      const stayAfterLines = Math.max(0, totalAfterLines - movedAfterLines);
      let remStay = stayAfterLines;
      let stayDiscSum = 0;
      const sortedDiscounts = [...order.orderDiscounts].sort((a, b) =>
        a.appliedAt.localeCompare(b.appliedAt)
      );
      for (const od of sortedDiscounts) {
        const amtStay =
          od.kind === 'percent'
            ? Math.round((remStay * od.value) / 100)
            : Math.min(remStay, Math.round((od.value * stayAfterLines) / totalAfterLines));
        remStay = Math.max(0, remStay - amtStay);
        stayDiscSum += amtStay;
      }
      orderDiscountOnMoved = Math.max(0, order.orderDiscountCents - stayDiscSum);
    }

    const discountedMoved = Math.max(0, movedAfterLines - orderDiscountOnMoved);
    const stayTotalBeforeSc = Math.max(
      0,
      totalAfterLines - movedAfterLines - Math.max(0, order.orderDiscountCents - orderDiscountOnMoved)
    );
    const totalBeforeSc = stayTotalBeforeSc + discountedMoved;
    const scOnMoved =
      order.serviceChargeCents > 0 && totalBeforeSc > 0
        ? Math.round((order.serviceChargeCents * discountedMoved) / totalBeforeSc)
        : 0;
    return discountedMoved + scOnMoved;
  }, [activeLines, order.orderDiscountCents, order.orderDiscounts, order.serviceChargeCents, selectedQty]);

  const remainingUnitsCount = totalUnitsInOrder - selectedUnitsCount;
  const canConfirm = selectedUnitsCount > 0 && remainingUnitsCount > 0;

  const setLineQty = (lineId: string, maxQty: number, next: number) => {
    const clamped = Math.max(0, Math.min(maxQty, next));
    setSelectedQty((prev) => {
      const copy = { ...prev };
      if (clamped === 0) delete copy[lineId];
      else copy[lineId] = clamped;
      return copy;
    });
  };

  return (
    <Modal open={isOpen} onClose={onClose} titleId="split-check-title" maxWidthClass="max-w-[520px]">
      <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3]">
        <div className="flex items-center gap-2">
          <Split className="w-5 h-5 text-[#3D580B]" />
          <div>
            <h2 id="split-check-title" className="font-serif font-semibold text-[18px] text-[#282824]">
              Delitev računa po postavkah
            </h2>
            <p className="text-[12px] text-[#63635D]">
              Izberite postavke, ki jih prenesete na nov ločen račun ({order.orderNumber}).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zapri delitev računa"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-[#63635D] hover:bg-[#DEDFD8]/50"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 overflow-y-auto space-y-2.5 max-h-[55vh]">
        {activeLines.map((line) => {
          const moveQ = selectedQty[line.id] || 0;
          const netLine = Math.max(0, line.lineTotalCents - line.lineDiscountCents);
          return (
            <div
              key={line.id}
              className={`p-3 rounded-lg border flex items-center justify-between gap-3 transition-colors ${
                moveQ > 0 ? 'bg-[#EDF3E4]/60 border-[#3D580B]' : 'bg-white border-[#DEDFD8]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold text-[#282824] truncate">
                  {line.quantity}× {line.nameSnapshot}
                </div>
                <div className="text-[12px] text-[#63635D] tabular-nums">
                  Skupaj: {formatCents(netLine)}
                  {line.selectedModifiers.length > 0 &&
                    ` · ${line.selectedModifiers.map((m) => m.optionName).join(', ')}`}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setLineQty(line.id, line.quantity, moveQ - 1)}
                  disabled={moveQ <= 0}
                  className="w-9 h-9 rounded border border-[#DEDFD8] bg-white flex items-center justify-center disabled:opacity-35 hover:bg-[#F7F6F3]"
                  aria-label="Zmanjšaj količino za prenos"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-[14px] font-bold tabular-nums text-[#282824]">
                  {moveQ} / {line.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setLineQty(line.id, line.quantity, moveQ + 1)}
                  disabled={moveQ >= line.quantity}
                  className="w-9 h-9 rounded border border-[#DEDFD8] bg-white flex items-center justify-center disabled:opacity-35 hover:bg-[#F7F6F3]"
                  aria-label="Povečaj količino za prenos"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-4 border-t border-[#DEDFD8] bg-[#F7F6F3] space-y-3">
        <div className="grid grid-cols-2 gap-3 text-[13px]">
          <div className="p-2.5 rounded-md bg-white border border-[#DEDFD8]">
            <span className="text-[11px] uppercase font-semibold text-[#63635D] block">
              Ostane na {order.orderNumber}
            </span>
            <span className="text-[16px] font-bold tabular-nums text-[#282824]">
              {remainingUnitsCount} kos
            </span>
          </div>
          <div className="p-2.5 rounded-md bg-[#EDF3E4] border border-[#3D580B]/30">
            <span className="text-[11px] uppercase font-semibold text-[#3D580B] block">
              Nov račun ({selectedUnitsCount} kos)
            </span>
            <span className="text-[16px] font-bold tabular-nums text-[#3D580B]">
              ~ {formatCents(splitTotalCents)}
            </span>
          </div>
        </div>

        {selectedUnitsCount > 0 && remainingUnitsCount === 0 && (
          <p className="text-[12px] text-[#AD3030]">
            Na obstoječem računu mora ostati vsaj ena postavka.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-md border border-[#DEDFD8] bg-white text-[14px] font-medium"
          >
            Prekliči
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirmSplit(selectedQty)}
            className="h-11 px-5 rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] disabled:opacity-45"
          >
            Ustvari ločen račun
          </button>
        </div>
      </div>
    </Modal>
  );
}
