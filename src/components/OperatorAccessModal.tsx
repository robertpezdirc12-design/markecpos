import { useEffect, useMemo, useState } from 'react';
import { LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Operator } from '../types';
import { findOperatorByPin } from '../lib/operatorAuth';

interface OperatorAccessModalProps {
  open: boolean;
  mode: 'lock' | 'switch';
  operators: Operator[];
  activeOperatorId: string;
  activeOperatorIds?: Set<string>;
  onApprove: (operator: Operator) => void;
  onCancel: () => void;
}

const ROLE_LABELS: Record<Operator['role'], string> = {
  manager: 'Vodja',
  cashier: 'Blagajnik',
  server: 'Natakar',
};

export function OperatorAccessModal({
  open,
  mode,
  operators,
  activeOperatorId,
  activeOperatorIds,
  onApprove,
  onCancel,
}: OperatorAccessModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    setSelectedId(null);
    setPin('');
    setError('');
    setShakeKey(0);
  }, [open, mode]);

  const sortedOperators = useMemo(() => {
    const active = new Set(activeOperatorIds ?? []);
    return [...operators]
      .filter((op) => op.active)
      .sort((a, b) => {
        const aActive = active.has(a.id) ? 0 : 1;
        const bActive = active.has(b.id) ? 0 : 1;
        if (aActive !== bActive) return aActive - bActive;
        return a.name.localeCompare(b.name, 'sl');
      });
  }, [operators, activeOperatorIds]);

  const submitPin = (value: string = pin) => {
    if (!selectedId) {
      setError('Najprej izberi uporabnika.');
      return;
    }
    const match = findOperatorByPin(operators, value, selectedId);
    if (!match) {
      setError('Napačna PIN koda.');
      setPin('');
      setShakeKey((k) => k + 1);
      return;
    }
    onApprove(match);
  };

  const appendDigit = (digit: string) => {
    if (pin.length >= 4) return;
    setError('');
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) submitPin(next);
  };

  const backspace = () => {
    setError('');
    setPin((p) => p.slice(0, -1));
  };

  const clear = () => {
    setError('');
    setPin('');
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mode === 'switch') {
        e.preventDefault();
        onCancel();
      } else if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter' && selectedId && pin.length === 4) {
        e.preventDefault();
        submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const selected = operators.find((op) => op.id === selectedId) ?? null;

  const selectOperator = (id: string) => {
    setSelectedId(id);
    setPin('');
    setError('');
  };

  const submit = () => submitPin(pin);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Back'];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="operator-access-title"
    >
      <div className="bg-[#FFFFFF] rounded-xl border border-[#DEDFD8] w-full max-w-[420px] max-h-[92vh] overflow-y-auto p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-lg bg-[#EDF3E4] text-[#3D580B]">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="operator-access-title"
                className="font-serif text-[19px] font-semibold text-[#282824]"
              >
                {mode === 'lock' ? 'Prijava na blagajno' : 'Zamenjaj uporabnika'}
              </h2>
              <p className="mt-1 text-[13px] text-[#63635D]">
                {mode === 'lock'
                  ? 'Izberi uporabnika in vnesi svojo 4-mestno PIN kodo.'
                  : 'Izberi uporabnika, ki ga želiš prijaviti, in vnesi njegov PIN.'}
              </p>
            </div>
          </div>
          {mode === 'switch' && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Zapri prijavo"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#63635D] hover:bg-[#F7F6F3]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {(activeOperatorIds?.size ?? 0) > 0 && (
          <div className="mt-4 rounded-lg border border-[#D8E3C8] bg-[#F4F8EE] p-2.5">
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-[#3D580B]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Hitra prijava
            </div>
            <p className="mb-2 text-[13px] leading-snug text-[#3D580B]/85">
              Uporabniki v delovnem času se prijavijo s klikom. Še vedno je potreben PIN.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sortedOperators
                .filter((op) => activeOperatorIds?.has(op.id))
                .map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => selectOperator(op.id)}
                    className={`rounded-md border px-2 py-1 text-[13px] font-semibold transition-colors ${
                      selectedId === op.id
                        ? 'border-[#3D580B] bg-[#3D580B] text-white'
                        : 'border-[#C9D6B8] bg-white text-[#282824] hover:bg-[#EDF3E4]'
                    }`}
                  >
                    {op.name}
                  </button>
                ))}
            </div>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-1.5">
          {sortedOperators.map((op) => {
            const isActive = activeOperatorId === op.id;
            const isSelected = selectedId === op.id;
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => selectOperator(op.id)}
                className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                  isSelected
                    ? 'border-[#3D580B] bg-[#EDF3E4]'
                    : 'border-[#DEDFD8] bg-white hover:bg-[#F7F6F3]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold ${
                      isActive ? 'bg-[#3D580B] text-white' : 'bg-[#EDEAE2] text-[#282824]'
                    }`}
                  >
                    {op.initials}
                  </span>
                  <span>
                    <span className="block text-[13px] font-semibold text-[#282824]">
                      {op.name}
                    </span>
                    <span className="block text-[12px] text-[#63635D]">
                      {ROLE_LABELS[op.role]}
                      {isActive ? ' · trenutno aktivno' : ''}
                    </span>
                  </span>
                </span>
                {activeOperatorIds?.has(op.id) && (
                  <span className="shrink-0 rounded-md bg-[#E4ECD9] px-1.5 py-0.5 text-[11px] font-semibold text-[#256044]">
                    delovni čas
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#282824]">PIN koda</span>
            <span className="text-[12px] text-[#63635D]">
              {selected ? selected.name : 'izberi uporabnika'}
            </span>
          </div>

          <motion.div
            key={shakeKey}
            animate={
              shakeKey > 0 && !shouldReduceMotion
                ? { x: [0, -6, 6, -6, 6, -3, 0] }
                : { x: 0 }
            }
            transition={{ duration: 0.3 }}
            className="mb-2 flex items-center justify-center gap-2"
          >
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`h-3 w-3 rounded-full border transition-colors ${
                  idx < pin.length
                    ? 'border-[#282824] bg-[#282824]'
                    : 'border-[#DEDFD8] bg-white'
                }`}
              />
            ))}
            <span className="ml-2 min-h-[16px] text-[13px] text-[#63635D]">
              {pin.length}/4
            </span>
          </motion.div>

          {error && (
            <p role="alert" className="mb-2 text-center text-[13px] font-medium text-[#AD3030]">
              {error}
            </p>
          )}

          <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-2">
            {keys.map((k) => {
              if (k === 'Clear') {
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={clear}
                    className="flex h-12 items-center justify-center rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] text-[14px] font-semibold text-[#282824] hover:bg-[#ECEAE4]"
                  >
                    Počisti
                  </button>
                );
              }
              if (k === 'Back') {
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={backspace}
                    aria-label="Briši"
                    className="flex h-12 items-center justify-center rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] text-[#282824] hover:bg-[#ECEAE4]"
                  >
                    <span className="text-lg leading-none">⌫</span>
                  </button>
                );
              }
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => appendDigit(k)}
                  className="flex h-12 items-center justify-center rounded-lg border border-[#DEDFD8] bg-white text-[18px] font-semibold text-[#282824] hover:bg-[#F7F6F3] active:bg-[#EDF3E4]"
                >
                  {k}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          {mode === 'switch' && (
            <button
              type="button"
              onClick={onCancel}
              className="h-10 flex-1 rounded-lg border border-[#DEDFD8] text-[14px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
            >
              Prekliči
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!selected || pin.length !== 4}
            className="h-10 flex-1 rounded-lg bg-[#3D580B] text-[14px] font-semibold text-white hover:bg-[#314609] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Prijava
          </button>
        </div>
      </div>
    </div>
  );
}