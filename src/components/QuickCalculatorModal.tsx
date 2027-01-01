import { useEffect, useState } from 'react';
import { Calculator, Delete, X } from 'lucide-react';
import { formatCents } from '../lib/totals';

interface QuickCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderTotalCents?: number;
}

export function QuickCalculatorModal({
  isOpen,
  onClose,
  orderTotalCents = 0,
}: QuickCalculatorModalProps) {
  const [display, setDisplay] = useState('0');
  const [stored, setStored] = useState<number | null>(null);
  const [op, setOp] = useState<'+' | '-' | '*' | '/' | null>(null);
  const [freshInput, setFreshInput] = useState(true);
  const [splitPeople, setSplitPeople] = useState(2);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pressDigit(e.key);
      } else if (e.key === ',' || e.key === '.') {
        e.preventDefault();
        pressDigit(',');
      } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        pressOp(e.key);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        pressEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        pressBackspace();
      } else if (e.key === 'Delete' || e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        pressClear();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  if (!isOpen) return null;

  const parseDisplay = (val: string) => Number(val.replace(',', '.')) || 0;
  const fmt = (n: number) => {
    if (!Number.isFinite(n)) return 'Napaka';
    const rounded = Math.round(n * 10000) / 10000;
    return String(rounded).replace('.', ',');
  };

  const compute = (a: number, b: number, operator: '+' | '-' | '*' | '/'): number => {
    switch (operator) {
      case '+':
        return a + b;
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '/':
        return b === 0 ? NaN : a / b;
    }
  };

  const pressDigit = (d: string) => {
    if (display === 'Napaka') {
      setDisplay(d === ',' ? '0,' : d);
      setFreshInput(false);
      return;
    }
    if (freshInput) {
      setDisplay(d === ',' ? '0,' : d);
      setFreshInput(false);
      return;
    }
    if (d === ',' && display.includes(',')) return;
    if (display === '0' && d !== ',') {
      setDisplay(d);
    } else {
      setDisplay(display + d);
    }
  };

  const pressOp = (nextOp: '+' | '-' | '*' | '/') => {
    if (display === 'Napaka') {
      setDisplay('0');
      setStored(0);
      setOp(nextOp);
      setFreshInput(true);
      return;
    }
    const current = parseDisplay(display);
    if (stored !== null && op && !freshInput) {
      const res = compute(stored, current, op);
      setDisplay(fmt(res));
      setStored(Number.isFinite(res) ? res : null);
    } else {
      setStored(current);
    }
    setOp(nextOp);
    setFreshInput(true);
  };

  const pressEquals = () => {
    if (stored === null || !op) return;
    const current = parseDisplay(display);
    const res = compute(stored, current, op);
    setDisplay(fmt(res));
    setStored(null);
    setOp(null);
    setFreshInput(true);
  };

  const pressClear = () => {
    setDisplay('0');
    setStored(null);
    setOp(null);
    setFreshInput(true);
  };

  const pressBackspace = () => {
    if (freshInput || display.length <= 1 || display === 'Napaka') {
      setDisplay('0');
      setFreshInput(true);
      return;
    }
    const next = display.slice(0, -1);
    setDisplay(next === '-' || next === '' ? '0' : next);
  };

  const opLabel = op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : op;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-calculator-title"
        className="bg-[#FFFFFF] rounded-xl border border-[#DEDFD8] w-full max-w-[320px] overflow-hidden"
        style={{ boxShadow: '0 10px 30px rgba(35,30,20,0.2)' }}
      >
        <div className="px-4 py-3 border-b border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between">
          <div id="quick-calculator-title" className="flex items-center gap-2 font-semibold text-[14px] text-[#282824]">
            <Calculator className="w-4 h-4 text-[#3D580B]" />
            Kalkulator
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zapri kalkulator"
            className="p-1 rounded text-[#63635D] hover:bg-[#DEDFD8]/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Display */}
          <div className="rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] px-3 py-2.5 text-right">
            <div className="text-[11px] text-[#63635D] min-h-[16px] font-mono">
              {stored !== null && op ? `${fmt(stored)} ${opLabel}` : ''}
            </div>
            <div
              role="status"
              aria-live="polite"
              className="text-[28px] font-mono font-bold text-[#282824] tabular-nums truncate"
            >
              {display}
            </div>
          </div>

          {/* Keypad */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={pressClear}
              className="h-12 rounded-md bg-[#FDECEC] text-[#AD3030] font-bold text-[15px] hover:bg-[#fadada]"
            >
              C
            </button>
            <button
              type="button"
              onClick={pressBackspace}
              aria-label="Briši zadnjo številko"
              className="h-12 rounded-md border border-[#DEDFD8] bg-[#F7F6F3] text-[#282824] flex items-center justify-center hover:bg-[#ecebe6]"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => pressOp('/')}
              className="h-12 rounded-md border border-[#DEDFD8] bg-[#EDF3E4] text-[#3D580B] font-bold text-[18px] hover:bg-[#dfe9cf]"
            >
              ÷
            </button>
            <button
              type="button"
              onClick={() => pressOp('*')}
              className="h-12 rounded-md border border-[#DEDFD8] bg-[#EDF3E4] text-[#3D580B] font-bold text-[18px] hover:bg-[#dfe9cf]"
            >
              ×
            </button>

            {['7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="h-12 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold text-[17px] hover:bg-[#F7F6F3]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pressOp('-')}
              className="h-12 rounded-md border border-[#DEDFD8] bg-[#EDF3E4] text-[#3D580B] font-bold text-[18px] hover:bg-[#dfe9cf]"
            >
              −
            </button>

            {['4', '5', '6'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="h-12 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold text-[17px] hover:bg-[#F7F6F3]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pressOp('+')}
              className="h-12 rounded-md border border-[#DEDFD8] bg-[#EDF3E4] text-[#3D580B] font-bold text-[18px] hover:bg-[#dfe9cf]"
            >
              +
            </button>

            {['1', '2', '3'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="h-12 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold text-[17px] hover:bg-[#F7F6F3]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={pressEquals}
              className="row-span-2 rounded-md bg-[#3D580B] text-white font-bold text-[20px] hover:bg-[#314609]"
            >
              =
            </button>

            <button
              type="button"
              onClick={() => pressDigit('0')}
              className="col-span-2 h-12 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-semibold text-[17px] hover:bg-[#F7F6F3]"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => pressDigit(',')}
              className="h-12 rounded-md border border-[#DEDFD8] bg-white text-[#282824] font-bold text-[18px] hover:bg-[#F7F6F3]"
            >
              ,
            </button>
          </div>

          {/* Split current order total helper */}
          {orderTotalCents > 0 && (
            <div className="pt-2 border-t border-[#DEDFD8] space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#63635D]">Deli račun ({formatCents(orderTotalCents)}):</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Zmanjšaj število oseb"
                    onClick={() => setSplitPeople((p) => Math.max(2, p - 1))}
                    className="w-6 h-6 rounded border border-[#DEDFD8] bg-white text-[12px] font-bold"
                  >
                    −
                  </button>
                  <span className="w-7 text-center font-mono font-bold text-[#282824]">
                    {splitPeople}
                  </span>
                  <button
                    type="button"
                    aria-label="Povečaj število oseb"
                    onClick={() => setSplitPeople((p) => Math.min(30, p + 1))}
                    className="w-6 h-6 rounded border border-[#DEDFD8] bg-white text-[12px] font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const perPerson = orderTotalCents / splitPeople / 100;
                  setDisplay(perPerson.toFixed(2).replace('.', ','));
                  setStored(null);
                  setOp(null);
                  setFreshInput(true);
                }}
                className="w-full h-9 rounded-md border border-[#3D580B]/30 bg-[#EDF3E4] text-[#3D580B] text-[12px] font-semibold tabular-nums hover:bg-[#dfe9cf]"
              >
                Na osebo: {formatCents(Math.round(orderTotalCents / splitPeople))} (prenesi na zaslon)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
