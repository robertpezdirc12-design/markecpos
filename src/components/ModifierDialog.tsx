import { useState, useEffect } from 'react';
import { DiscountRule, MenuItem, ModifierGroup, OrderLineModifier, OrderLine } from '../types';
import { formatCents } from '../storage';
import { scheduledRuleBadgeText, scheduledRuleDiscountCents } from '../lib/discounts';
import { X, Plus, Minus, AlertCircle } from 'lucide-react';
import { loadQuickItemNotes, saveQuickItemNotes } from '../lib/waiterToolsStore';

interface ModifierDialogProps {
  isOpen: boolean;
  item: MenuItem | null;
  editingLine?: OrderLine | null;
  hhRule?: DiscountRule | null;
  maxQuantity?: number;
  modifierGroups: ModifierGroup[];
  onClose: () => void;
  onConfirm: (
    quantity: number,
    selectedModifiers: OrderLineModifier[],
    unitPriceCents: number,
    lineNote: string
  ) => void;
}

export function ModifierDialog({
  isOpen,
  item,
  editingLine,
  hhRule,
  maxQuantity = Infinity,
  modifierGroups,
  onClose,
  onConfirm,
}: ModifierDialogProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<Map<string, Set<string>>>(new Map());
  const [lineNote, setLineNote] = useState('');
  const [validationErrors, setValidationErrors] = useState<Map<string, string>>(new Map());

  // Available modifier groups for this item
  const itemGroups = modifierGroups.filter((g) => item?.modifierGroupIds.includes(g.id));

  useEffect(() => {
    if (!isOpen || !item) return;

    if (editingLine) {
      setQuantity(editingLine.quantity);
      setLineNote(editingLine.lineNote || '');
      const map = new Map<string, Set<string>>();
      for (const mod of editingLine.selectedModifiers) {
        if (!map.has(mod.groupId)) {
          map.set(mod.groupId, new Set());
        }
        map.get(mod.groupId)?.add(mod.optionId);
      }
      setSelectedOptions(map);
    } else {
      setQuantity(1);
      setLineNote('');
      // Pre-select first option for required single-choice groups if desired
      const map = new Map<string, Set<string>>();
      for (const grp of itemGroups) {
        if (grp.minRequired > 0 && grp.selectionType === 'single' && grp.options.length > 0) {
          map.set(grp.id, new Set([grp.options[0].id]));
        } else {
          map.set(grp.id, new Set());
        }
      }
      setSelectedOptions(map);
    }
    setValidationErrors(new Map());
  }, [isOpen, item, editingLine]);

  if (!isOpen || !item) return null;

  // Toggle option selection
  const handleToggleOption = (group: ModifierGroup, optionId: string) => {
    const nextMap = new Map<string, Set<string>>(selectedOptions);
    const existing = nextMap.get(group.id);
    const currentSet = new Set<string>(existing);

    if (group.selectionType === 'single') {
      currentSet.clear();
      currentSet.add(optionId);
    } else {
      // Multiple selection
      if (currentSet.has(optionId)) {
        currentSet.delete(optionId);
      } else {
        if (group.maxAllowed > 0 && currentSet.size >= group.maxAllowed) {
          // Reached limit
          return;
        }
        currentSet.add(optionId);
      }
    }
    nextMap.set(group.id, currentSet);
    setSelectedOptions(nextMap);

    // Clear error if now valid
    const errors = new Map(validationErrors);
    if (currentSet.size >= group.minRequired) {
      errors.delete(group.id);
      setValidationErrors(errors);
    }
  };

  // Calculate Unit Price
  let modifiersTotalDeltaCents = 0;
  const flatSelectedModifiers: OrderLineModifier[] = [];

  for (const group of itemGroups) {
    const selectedIds = selectedOptions.get(group.id) || new Set();
    for (const optId of selectedIds) {
      const opt = group.options.find((o) => o.id === optId);
      if (opt) {
        modifiersTotalDeltaCents += opt.priceDeltaCents;
        flatSelectedModifiers.push({
          groupId: group.id,
          groupName: group.name,
          optionId: opt.id,
          optionName: opt.name,
          priceDeltaCents: opt.priceDeltaCents,
        });
      }
    }
  }

  const unitPriceCents = item.priceCents + modifiersTotalDeltaCents;
  const lineTotalCents = unitPriceCents * quantity;
  const unitDiscountCents = hhRule ? scheduledRuleDiscountCents(hhRule, unitPriceCents) : 0;
  const lineNetCents = Math.max(0, lineTotalCents - unitDiscountCents * quantity);

  // Validate on submission
  const handleSubmit = () => {
    const errors = new Map<string, string>();
    for (const group of itemGroups) {
      const selectedIds = selectedOptions.get(group.id) || new Set();
      if (selectedIds.size < group.minRequired) {
        errors.set(group.id, `Obvezno: izberite vsaj ${group.minRequired}`);
      }
    }

    if (errors.size > 0) {
      setValidationErrors(errors);
      return;
    }

    onConfirm(quantity, flatSelectedModifiers, unitPriceCents, lineNote);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
      <div 
        className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-[520px] flex flex-col max-h-[90vh] overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3]">
          <div>
            <h3 className="font-semibold text-[17px] text-[#282824] leading-tight">
              {item.name}
            </h3>
            <p className="text-[13px] text-[#63635D] mt-0.5 flex items-center gap-2">
              {hhRule && unitDiscountCents > 0 ? (
                <>
                  <span>
                    Akcijska cena:{' '}
                    <strong className="text-[#3D580B] tabular-nums">
                      {formatCents(Math.max(0, item.priceCents - scheduledRuleDiscountCents(hhRule, item.priceCents)))}
                    </strong>
                  </span>
                  <span className="line-through tabular-nums">{formatCents(item.priceCents)}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#EDF3E4] text-[#3D580B] text-[11px] font-semibold">
                    {scheduledRuleBadgeText(hhRule)}
                  </span>
                </>
              ) : (
                <span>Osnovna cena: {formatCents(item.priceCents)}</span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
            aria-label="Zapri okno"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="p-6 overflow-y-auto flex flex-col gap-6">
          {/* Quantity Stepper */}
          <div className="flex items-center justify-between p-3 rounded-lg border border-[#DEDFD8] bg-[#F7F6F3]">
            <div>
              <span className="text-[14px] font-medium text-[#282824] block">Količina</span>
              {item.trackStock && Number.isFinite(maxQuantity) && (
                <span className="text-[12px] text-[#63635D]">Še {maxQuantity} na voljo</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-11 h-11 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] flex items-center justify-center text-[#282824] hover:bg-[#F7F6F3] active:bg-[#DEDFD8]"
                aria-label="Zmanjšaj količino"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-[16px] font-bold tabular-nums w-8 text-center">
                {quantity}
              </span>
              <button
                disabled={quantity >= maxQuantity}
                onClick={() => setQuantity(Math.min(maxQuantity, quantity + 1))}
                className="w-11 h-11 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] flex items-center justify-center text-[#282824] hover:bg-[#F7F6F3] active:bg-[#DEDFD8] disabled:opacity-40"
                aria-label="Povečaj količino"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Modifier Groups */}
          {itemGroups.map((group) => {
            const selectedIds = selectedOptions.get(group.id) || new Set();
            const error = validationErrors.get(group.id);

            return (
              <div key={group.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-[#282824]">
                    {group.name}
                    {group.minRequired > 0 && (
                      <span className="text-[#3D580B] text-[12px] ml-1.5 font-normal">
                        *(Obvezno)
                      </span>
                    )}
                  </span>
                  <span className="text-[12px] text-[#63635D]">
                    {group.selectionType === 'single'
                      ? 'Izberite 1'
                      : `Izberite do ${group.maxAllowed}`}
                  </span>
                </div>

                {error && (
                  <div className="flex items-center gap-1.5 text-[12px] text-[#AD3030] bg-[#FDECEC] p-2 rounded-md">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {group.options.map((option) => {
                    const isChecked = selectedIds.has(option.id);
                    return (
                      <label
                        key={option.id}
                        className={`flex items-center justify-between p-3 rounded-md border cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[#EDF3E4] border-[#3D580B] text-[#282824]'
                            : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type={group.selectionType === 'single' ? 'radio' : 'checkbox'}
                            name={`group-${group.id}`}
                            checked={isChecked}
                            onChange={() => handleToggleOption(group, option.id)}
                            className="text-[#3D580B] focus:ring-[#3D580B] h-4 w-4 rounded"
                          />
                          <span className="text-[14px] font-medium">{option.name}</span>
                        </div>
                        {option.priceDeltaCents > 0 && (
                          <span className="text-[13px] font-semibold text-[#63635D] tabular-nums">
                            +{formatCents(option.priceDeltaCents)}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Item Special Instructions / Note + Preset Quick Notes (Orderman 4.8) */}
          <div className="flex flex-col gap-2">
            <label className="text-[13px] font-medium text-[#282824]">
              Opomba postavke (navodilo za kuhinjo)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {loadQuickItemNotes().map((chip) => {
                const active = lineNote
                  .split(',')
                  .map((s) => s.trim().toLowerCase())
                  .includes(chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      const parts = lineNote
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const idx = parts.findIndex(
                        (s) => s.toLowerCase() === chip.toLowerCase()
                      );
                      if (idx >= 0) {
                        parts.splice(idx, 1);
                      } else {
                        parts.push(chip);
                      }
                      setLineNote(parts.join(', '));
                    }}
                    className={`px-2.5 py-1 rounded-md border text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                        : 'bg-[#F7F6F3] border-[#DEDFD8] text-[#282824] hover:bg-[#ecebe6]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={lineNote}
                onChange={(e) => setLineNote(e.target.value)}
                placeholder="npr. Omaka posebej, dodatni prtički"
                className="flex-1 h-[44px] px-3 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
              />
              {lineNote.trim() &&
                !lineNote.includes(',') &&
                !loadQuickItemNotes().some(
                  (n) => n.toLowerCase() === lineNote.trim().toLowerCase()
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      saveQuickItemNotes([...loadQuickItemNotes(), lineNote.trim()]);
                      setLineNote(lineNote.trim());
                    }}
                    className="h-[44px] px-3 rounded-md border border-[#3D580B]/40 bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold whitespace-nowrap hover:bg-[#dfe9cf]"
                    title="Shrani kot predvpisano hitro opombo"
                  >
                    + Shrani
                  </button>
                )}
            </div>
          </div>
        </div>

        {/* Footer with Updated Total and Actions */}
        <div className="px-6 py-4 border-t border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between gap-4">
          <div>
            <span className="text-[12px] text-[#63635D] block">Skupaj postavka</span>
            <div className="flex items-baseline gap-2">
              <span className="text-[18px] font-bold text-[#282824] tabular-nums">
                {formatCents(lineNetCents)}
              </span>
              {hhRule && lineNetCents < lineTotalCents && (
                <span className="text-[12px] text-[#63635D] line-through tabular-nums">
                  {formatCents(lineTotalCents)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="h-[44px] px-4 rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[14px] font-medium text-[#282824] hover:bg-[#F7F6F3] transition-colors"
            >
              Prekliči
            </button>
            <button
              onClick={handleSubmit}
              className="h-[44px] px-6 rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] transition-colors focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
            >
              {editingLine ? 'Posodobi postavko' : 'Dodaj postavko'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
