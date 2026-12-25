import { useState, useEffect } from 'react';
import { Order, Shift, Operator, RestaurantSettings, PaymentRecord, SettlementKind } from '../types';
import { formatCents } from '../storage';
import { parseEurToCents } from '../lib/totals';
import { validateB2bBuyerName } from '../lib/b2b';
import { cashShortfallMessage } from '../lib/paymentMessages';
import { CreditCard, Banknote, Split, CheckCircle2, AlertTriangle, Printer, X, Building2, FileText, Lock } from 'lucide-react';
import { getFiscalCountry, validateTaxId } from '../lib/fiscal';
import { getOperatorPermissions, type PermissionKey } from '../lib/permissions';
import { ManagerPinDialog } from './ManagerPinDialog';

interface BuyerDetails {
  isB2bInvoice: boolean;
  buyerCompanyName: string | null;
  buyerTaxId: string | null;
  buyerAddress: string | null;
}

type NonFiscalKind = Exclude<SettlementKind, 'sale'>;

interface PaymentDialogProps {
  isOpen: boolean;
  order: Order | null;
  currentShift: Shift | undefined;
  operators: Operator[];
  activeOperator: Operator;
  settings: RestaurantSettings;
  onClose: () => void;
  onRecordPayment: (payments: PaymentRecord[], buyerDetails?: BuyerDetails) => Order;
  onIssueNonFiscalDocument?: (
    kind: NonFiscalKind,
    recipientNote: string,
    buyerDetails?: BuyerDetails,
    approvedBy?: string | null
  ) => Order | null;
  onIssuePurchaseOrder?: (buyerDetails: BuyerDetails, purchaseOrderNumber: string) => Order;
  onOpenReceipt: (order: Order) => void;
}

type PaymentTab = 'cash' | 'card_demo' | 'split';

const NON_FISCAL_OPTIONS: Array<{
  kind: NonFiscalKind;
  label: string;
  desc: string;
  requiresPermission: boolean;
  placeholder: string;
}> = [
  {
    kind: 'internal_consumption',
    label: 'Interna poraba (osebje)',
    desc: 'Malica in pijača osebja · odšteje zalogo, brez FURS/CIS potrditve',
    requiresPermission: true,
    placeholder: 'npr. malica osebja — Maja, Luka',
  },
  {
    kind: 'representation',
    label: 'Reprezentanca',
    desc: 'Pogostitev poslovnih partnerjev / hiše · odšteje zalogo, brez plačila',
    requiresPermission: true,
    placeholder: 'npr. pogostitev dobavitelja / partnerja',
  },
  {
    kind: 'delivery_note',
    label: 'Dobavnica kupcu',
    desc: 'Odprema na dobavnico brez gotovinskega plačila · odšteje zalogo',
    requiresPermission: true,
    placeholder: 'npr. prevzel Janez Novak, naročilnica #45',
  },
];

const NON_FISCAL_PERMISSION: Record<NonFiscalKind, PermissionKey> = {
  internal_consumption: 'internalConsumption',
  representation: 'representation',
  delivery_note: 'deliveryNotes',
};

const MAX_CASH_TENDERED_CENTS = 500000;
const MAX_TIP_CENTS = 100000;

export function PaymentDialog({
  isOpen,
  order,
  currentShift,
  operators,
  activeOperator,
  settings,
  onClose,
  onRecordPayment,
  onIssueNonFiscalDocument,
  onIssuePurchaseOrder,
  onOpenReceipt,
}: PaymentDialogProps) {
  const [settlementMode, setSettlementMode] = useState<'fiscal' | 'non_fiscal'>('fiscal');
  const [nonFiscalKind, setNonFiscalKind] = useState<NonFiscalKind>('internal_consumption');
  const [isPurchaseOrder, setIsPurchaseOrder] = useState(false);
  const [purchaseOrderNumber, setPurchaseOrderNumber] = useState('');
  const [completedPurchaseOrder, setCompletedPurchaseOrder] = useState(false);
  const [recipientNote, setRecipientNote] = useState('');
  const [pinRequest, setPinRequest] = useState<{
    summary: string;
    onApprove: (managerName: string) => void;
  } | null>(null);
  const [completedNonFiscalKind, setCompletedNonFiscalKind] = useState<NonFiscalKind | null>(null);
  const operatorPerms = getOperatorPermissions(activeOperator);

  const [activeTab, setActiveTab] = useState<PaymentTab>('card_demo');
  const [tenderedCents, setTenderedCents] = useState<number>(0);
  const [tenderedInput, setTenderedInput] = useState<string>('');
  const [splitMethod, setSplitMethod] = useState<'cash' | 'card_demo'>('card_demo');
  const [splitAmountInput, setSplitAmountInput] = useState<string>('');
  const [pendingPayments, setPendingPayments] = useState<PaymentRecord[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [completedPaidCents, setCompletedPaidCents] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tipMode, setTipMode] = useState<'none' | '5' | '10' | '15' | 'custom'>('none');
  const [customTipEur, setCustomTipEur] = useState('');
  const [isB2b, setIsB2b] = useState(false);
  const [buyerCompanyName, setBuyerCompanyName] = useState('');
  const [buyerTaxId, setBuyerTaxId] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');

  const remainingBalanceCents = order
    ? Math.max(0, order.totalDueCents - order.amountPaidCents)
    : 0;

  const pendingPaidCents = pendingPayments.reduce((acc, p) => acc + p.amountCents, 0);
  const currentRemainingCents = Math.max(0, remainingBalanceCents - pendingPaidCents);

  useEffect(() => {
    if (isOpen && order && !isCompleted) {
      setSettlementMode('fiscal');
      setNonFiscalKind('internal_consumption');
      setRecipientNote('');
      setPinRequest(null);
      setCompletedNonFiscalKind(null);
      setIsPurchaseOrder(false);
      setPurchaseOrderNumber('');
      setCompletedPurchaseOrder(false);
      setActiveTab('card_demo');
      setTenderedCents(remainingBalanceCents);
      setTenderedInput((remainingBalanceCents / 100).toFixed(2).replace('.', ','));
      setSplitAmountInput((remainingBalanceCents / 100).toFixed(2).replace('.', ','));
      setPendingPayments([]);
      setCompletedOrder(null);
      setCompletedPaidCents(0);
      setErrorMessage(null);
      setTipMode('none');
      setCustomTipEur('');
      setIsB2b(Boolean(order.isB2bInvoice));
      setBuyerCompanyName(order.buyerCompanyName || '');
      setBuyerTaxId(order.buyerTaxId || '');
      setBuyerAddress(order.buyerAddress || '');
    }
    if (!isOpen) {
      setIsCompleted(false);
      setCompletedOrder(null);
      setCompletedNonFiscalKind(null);
      setPinRequest(null);
    }
  }, [isOpen, order?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pinRequest) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pinRequest, onClose]);

  if (!isOpen || !order) return null;

  const isShiftOpen = currentShift && currentShift.status === 'open';
  const fiscalCountry = getFiscalCountry(settings);

  const validateAndBuildBuyerDetails = (): { ok: true; details?: BuyerDetails } | { ok: false; error: string } => {
    if (!isB2b) {
      return {
        ok: true,
        details: order.isB2bInvoice
          ? { isB2bInvoice: false, buyerCompanyName: null, buyerTaxId: null, buyerAddress: null }
          : undefined,
      };
    }
    const cleanName = buyerCompanyName.trim();
        const nameError = validateB2bBuyerName(cleanName);
        if (nameError) {
          return { ok: false, error: nameError };
        }
            const taxCheck = validateTaxId(fiscalCountry, buyerTaxId);
    if (!taxCheck.valid) {
      return { ok: false, error: taxCheck.message };
    }
    return {
      ok: true,
      details: {
        isB2bInvoice: true,
        buyerCompanyName: cleanName,
        buyerTaxId: taxCheck.normalized,
        buyerAddress: buyerAddress.trim() || null,
      },
    };
  };

  const equalCentShares = (totalCents: number, parts: number): number[] => {
    if (parts <= 0 || totalCents <= 0) return [];
    const base = Math.floor(totalCents / parts);
    const rem = totalCents % parts;
    return Array.from({ length: parts }, (_, i) => base + (i < rem ? 1 : 0));
  };

  const applyEqualSplit = (parts: number) => {
    if (parts <= 0 || currentRemainingCents <= 0) return;
    if (splitMethod === 'cash' && !isShiftOpen) {
      setErrorMessage('Plačilo z gotovino ni mogoče: nobena izmena ni odprta.');
      return;
    }
    setErrorMessage(null);
    const shares = equalCentShares(currentRemainingCents, parts);
    const nowIso = new Date().toISOString();
    const baseIdx = pendingPayments.length;
    const generated: PaymentRecord[] = shares.map((amt, i) => ({
      id: `pay-${Date.now()}-${baseIdx + i}`,
      timestamp: nowIso,
      shiftId: currentShift?.id || null,
      method: splitMethod,
      amountCents: amt,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    }));
    setPendingPayments([...pendingPayments, ...generated]);
    setSplitAmountInput('0,00');
  };

  const quickAmounts = [
    { label: 'Točno', value: currentRemainingCents },
    { label: '20 €', value: 2000 },
    { label: '50 €', value: 5000 },
    { label: '100 €', value: 10000 },
    {
      label: `Naslednjih 5 € (${formatCents(Math.ceil(currentRemainingCents / 500) * 500)})`,
      value: Math.ceil(currentRemainingCents / 500) * 500,
    },
    {
      label: `Naslednjih 10 € (${formatCents(Math.ceil(currentRemainingCents / 1000) * 1000)})`,
      value: Math.ceil(currentRemainingCents / 1000) * 1000,
    },
  ].filter((a) => a.value >= currentRemainingCents);

  const handleProcessCash = () => {
    setErrorMessage(null);
    if (!isShiftOpen) {
      setErrorMessage(
        'Plačilo z gotovino ni mogoče: nobena izmena ni odprta. Najprej odprite izmeno v zavihku Izmene.'
      );
      return;
    }
    if (tenderedCents > MAX_CASH_TENDERED_CENTS) {
          setErrorMessage(
            `Znesek gotovine preseče zgornjo mejo ${formatCents(MAX_CASH_TENDERED_CENTS)}.`
          );
          return;
        }
        if (tipMode === 'custom' && (!Number.isFinite(parsedCustomTip) || parsedCustomTip < 0)) {
          setErrorMessage('Napačen znesek napitnine.');
          return;
        }
        if (tipMode === 'custom' && parsedCustomTip > MAX_TIP_CENTS) {
          setErrorMessage(
            `Napitnina preseče zgornjo mejo ${formatCents(MAX_TIP_CENTS)}.`
          );
          return;
        }
        if (tenderedCents < currentRemainingCents) {
          setErrorMessage(cashShortfallMessage(tenderedCents, currentRemainingCents));
          return;
        }

    const buyerCheck = validateAndBuildBuyerDetails();
    if (buyerCheck.ok === false) {
      setErrorMessage(buyerCheck.error);
      return;
    }

    const changeDue = tenderedCents - currentRemainingCents;
    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      timestamp: new Date().toISOString(),
      shiftId: currentShift.id,
      method: 'cash',
      amountCents: currentRemainingCents,
      tenderedCents,
      changeDueCents: changeDue,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    const saved = onRecordPayment([payment], buyerCheck.details);
    setCompletedOrder(saved);
    setCompletedPaidCents(currentRemainingCents);
    setIsCompleted(true);
  };

  const parsedCustomTip = parseEurToCents(customTipEur);
  const cardTipCents =
    tipMode === '5'
      ? Math.round(currentRemainingCents * 0.05)
      : tipMode === '10'
      ? Math.round(currentRemainingCents * 0.1)
      : tipMode === '15'
      ? Math.round(currentRemainingCents * 0.15)
      : tipMode === 'custom'
      ? Number.isFinite(parsedCustomTip) && parsedCustomTip > 0
        ? parsedCustomTip
        : 0
      : 0;

  const handleProcessCardDemo = () => {
      setErrorMessage(null);
      if (tipMode === 'custom' && (!Number.isFinite(parsedCustomTip) || parsedCustomTip < 0)) {
        setErrorMessage('Napačen znesek napitnine.');
        return;
      }
      if (tipMode === 'custom' && parsedCustomTip > MAX_TIP_CENTS) {
        setErrorMessage(
          `Napitnina preseče zgornjo mejo ${formatCents(MAX_TIP_CENTS)}.`
        );
        return;
      }
      if (cardTipCents > MAX_TIP_CENTS) {
        setErrorMessage(
          `Napitnina preseče zgornjo mejo ${formatCents(MAX_TIP_CENTS)}.`
        );
        return;
      }
      const buyerCheck = validateAndBuildBuyerDetails();
    if (buyerCheck.ok === false) {
      setErrorMessage(buyerCheck.error);
      return;
    }
    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      timestamp: new Date().toISOString(),
      shiftId: currentShift?.id || null,
      method: 'card_demo',
      amountCents: currentRemainingCents,
      tipCents: cardTipCents > 0 ? cardTipCents : undefined,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    const saved = onRecordPayment([payment], buyerCheck.details);
    setCompletedOrder(saved);
    setCompletedPaidCents(currentRemainingCents);
    setIsCompleted(true);
  };

  const handleAddSplitPayment = () => {
    setErrorMessage(null);
    const parsedAmount = parseEurToCents(splitAmountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Vnesite veljaven pozitiven znesek plačila.');
      return;
    }

    if (parsedAmount > currentRemainingCents) {
      setErrorMessage(
        `Znesek ne sme preseči preostanka ${formatCents(currentRemainingCents)}.`
      );
      return;
    }

    if (splitMethod === 'cash' && !isShiftOpen) {
      setErrorMessage('Plačilo z gotovino ni mogoče: nobena izmena ni odprta.');
      return;
    }

    const newPayment: PaymentRecord = {
      id: `pay-${Date.now()}-${pendingPayments.length}`,
      timestamp: new Date().toISOString(),
      shiftId: currentShift?.id || null,
      method: splitMethod,
      amountCents: parsedAmount,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    const updated = [...pendingPayments, newPayment];
    setPendingPayments(updated);

    const nextRemaining = currentRemainingCents - parsedAmount;
    setSplitAmountInput((nextRemaining / 100).toFixed(2).replace('.', ','));
  };

  const handleCommitSplitPayments = () => {
    setErrorMessage(null);
    if (currentRemainingCents > 0) {
      setErrorMessage(
        `Plačila ni mogoče zaključiti: manjka še ${formatCents(currentRemainingCents)}.`
      );
      return;
    }
    const buyerCheck = validateAndBuildBuyerDetails();
    if (buyerCheck.ok === false) {
      setErrorMessage(buyerCheck.error);
      return;
    }
    const totalSplit = pendingPayments.reduce((s, p) => s + p.amountCents, 0);
    const saved = onRecordPayment(pendingPayments, buyerCheck.details);
    setCompletedOrder(saved);
    setCompletedPaidCents(totalSplit);
    setIsCompleted(true);
  };

  const handleIssuePurchaseOrder = () => {
    setErrorMessage(null);
    if (!onIssuePurchaseOrder) return;
    if (!isB2b) {
      setErrorMessage('Naročilnica je možna le pri računu na podjetje (originalni račun).');
      return;
    }
    const buyerCheck = validateAndBuildBuyerDetails();
    if (buyerCheck.ok === false || !buyerCheck.details) {
      setErrorMessage(buyerCheck.ok === false ? buyerCheck.error : 'Vnesite podatke kupca.');
      return;
    }
    const saved = onIssuePurchaseOrder(buyerCheck.details, purchaseOrderNumber.trim());
    setCompletedOrder(saved);
    setCompletedPaidCents(0);
    setCompletedPurchaseOrder(true);
    setIsCompleted(true);
  };

  const selectedNonFiscalOpt =
    NON_FISCAL_OPTIONS.find((o) => o.kind === nonFiscalKind) || NON_FISCAL_OPTIONS[0];

  const handleIssueNonFiscal = () => {
    if (!onIssueNonFiscalDocument) return;
    setErrorMessage(null);

    let buyerDetailsArg: BuyerDetails | undefined;
    if (nonFiscalKind === 'delivery_note' && isB2b) {
      const buyerCheck = validateAndBuildBuyerDetails();
      if (buyerCheck.ok === false) {
        setErrorMessage(buyerCheck.error);
        return;
      }
      buyerDetailsArg = buyerCheck.details;
    }

    const executeIssue = (approvedBy?: string | null) => {
      const saved = onIssueNonFiscalDocument(
        nonFiscalKind,
        recipientNote.trim(),
        buyerDetailsArg,
        approvedBy ?? null
      );
      if (!saved) return;
      setCompletedOrder(saved);
      setCompletedPaidCents(0);
      setCompletedNonFiscalKind(nonFiscalKind);
      setIsCompleted(true);
    };

    const nonFiscalPermission = NON_FISCAL_PERMISSION[nonFiscalKind];
        const permissionGranted =
          Boolean(operatorPerms[nonFiscalPermission]) || activeOperator.role === 'manager';

        if (!permissionGranted) {
          setPinRequest({
            summary: `${selectedNonFiscalOpt.label} · ${formatCents(order.totalDueCents)}`,
            onApprove: (mgr) => {
              setPinRequest(null);
              executeIssue(mgr);
            },
          });
          return;
        }

        executeIssue(activeOperator.name);
  };

  const showB2bSection =
    settlementMode === 'fiscal' ||
    (settlementMode === 'non_fiscal' && nonFiscalKind === 'delivery_note');

  const b2bRequiredHere =
    isB2b && (settlementMode === 'fiscal' || (settlementMode === 'non_fiscal' && nonFiscalKind === 'delivery_note'));
  const liveBuyerCheck = validateAndBuildBuyerDetails();
  const b2bInvalid = b2bRequiredHere && !liveBuyerCheck.ok;
  const b2bErrorText = b2bRequiredHere && liveBuyerCheck.ok === false ? liveBuyerCheck.error : null;
  const liveTaxIdCheck = validateTaxId(fiscalCountry, buyerTaxId);

  return (
    <>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !pinRequest) {
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-[600px] max-h-[90vh] flex flex-col overflow-hidden"
          style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3] shrink-0">
            <div>
              <h3 className="font-semibold text-[17px] text-[#282824]">
                                  {isCompleted
                    ? completedPurchaseOrder
                      ? 'Račun z naročilnico izdan'
                      : completedNonFiscalKind
                      ? 'Dokument izdan'
                      : 'Plačilo zaključeno'
                    : 'Sprejem plačila ali dokumenta'}
              </h3>
              <p className="text-[13px] text-[#63635D]">
                Naročilo {(completedOrder || order).orderNumber} •{' '}
                {order.type === 'dine_in' ? `Miza ${order.tableNumber ?? '–'}` : 'Za s seboj'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 -mr-2 rounded-md flex items-center justify-center text-[#63635D] hover:bg-[#DEDFD8]/50"
              aria-label="Zapri okno za plačilo"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {isCompleted ? (
            <div className="p-8 flex-1 overflow-y-auto min-h-0 flex flex-col items-center text-center gap-5">
              <div className="w-14 h-14 rounded-full bg-[#EAF5EE] text-[#256044] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-[20px] font-bold text-[#282824]">
                  {completedPurchaseOrder
                    ? 'Račun na naročilnico izdan'
                    : completedNonFiscalKind
                    ? 'Negotovinski dokument izdan'
                    : 'Plačilo zabeleženo'}
                </h4>
                <p className="text-[14px] text-[#63635D] mt-1">
                  {completedPurchaseOrder
                    ? `Kasnejše plačilo · ${formatCents((completedOrder || order).totalDueCents)}${
                        (completedOrder || order).purchaseOrderNumber
                          ? ` · naročilnica ${(completedOrder || order).purchaseOrderNumber}`
                          : ''
                      }`
                    : completedNonFiscalKind
                    ? `${
                        NON_FISCAL_OPTIONS.find((o) => o.kind === completedNonFiscalKind)?.label ||
                        'Dokument'
                      } · ${formatCents((completedOrder || order).totalDueCents)}`
                    : `Plačano v tem koraku: ${formatCents(completedPaidCents)}`}
                </p>
              </div>

              <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] w-full max-w-sm text-left text-[13px] flex flex-col gap-1.5">
                <div className="flex justify-between">
                  <span className="text-[#63635D]">
                    {completedNonFiscalKind ? 'Št. dokumenta:' : 'Račun:'}
                  </span>
                  <span className="font-semibold">{(completedOrder || order).orderNumber}</span>
                </div>
                {completedNonFiscalKind && (completedOrder || order).recipientNote && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#63635D] shrink-0">Prejemnik / opomba:</span>
                    <span className="text-right font-medium text-[#282824]">
                      {(completedOrder || order).recipientNote}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#63635D]">Operater:</span>
                  <span>{activeOperator.name}</span>
                </div>
                {completedNonFiscalKind ? (
                  <div className="text-[11px] text-[#256044] mt-2 border-t border-[#DEDFD8] pt-2">
                    Zaloga je posodobljena, naročilo je zaključeno brez FURS/CIS davčne potrditve.
                  </div>
                ) : completedPurchaseOrder ? (
                  <div className="text-[11px] text-[#825400] mt-2 border-t border-[#DEDFD8] pt-2">
                    Račun je izdan. Plačilo lahko kasneje zabeležite v Naročilih (gumb »Zabeleži plačilo«).
                  </div>
                ) : (
                  <div className="text-[11px] text-[#825400] mt-2 border-t border-[#DEDFD8] pt-2">
                    * Opomba: Stanje mize in postrežbe ostane nespremenjeno, dokler naročila ne zaključite.
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 w-full max-w-sm">
                <button
                  onClick={() => onOpenReceipt(completedOrder || order)}
                  className="flex-1 h-[44px] rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[14px] font-medium text-[#282824] flex items-center justify-center gap-2 hover:bg-[#F7F6F3] transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  {completedNonFiscalKind ? 'Natisni dokument' : 'Natisni račun'}
                </button>
                <button
                  onClick={onClose}
                  className="flex-1 h-[44px] rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] transition-colors"
                >
                  Končaj
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 flex-1 overflow-y-auto min-h-0 flex flex-col gap-5">
              {onIssueNonFiscalDocument && order.amountPaidCents === 0 && (
                <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
                  <button
                    type="button"
                    onClick={() => {
                      setSettlementMode('fiscal');
                      setErrorMessage(null);
                    }}
                    className={`h-[38px] rounded-md text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      settlementMode === 'fiscal'
                        ? 'bg-[#FFFFFF] text-[#282824] shadow-sm border border-[#DEDFD8]'
                        : 'text-[#63635D] hover:text-[#282824]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-[#3D580B]" />
                    Davčni račun
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettlementMode('non_fiscal');
                      setErrorMessage(null);
                    }}
                    className={`h-[38px] rounded-md text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      settlementMode === 'non_fiscal'
                        ? 'bg-[#FFFFFF] text-[#282824] shadow-sm border border-[#DEDFD8]'
                        : 'text-[#63635D] hover:text-[#282824]'
                    }`}
                  >
                    <FileText className="w-4 h-4 text-[#825400]" />
                    Izdaj dokument
                  </button>
                </div>
              )}

              {/* Balance Card */}
              <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex items-center justify-between">
                <div>
                  <span className="text-[12px] text-[#63635D] block uppercase tracking-wider font-semibold">
                    {settlementMode === 'non_fiscal' ? 'Vrednost dokumenta (brez plačila)' : 'Za plačilo'}
                  </span>
                  <span className="text-[24px] font-bold text-[#282824] tabular-nums">
                    {formatCents(currentRemainingCents)}
                  </span>
                </div>
                {order.amountPaidCents > 0 && (
                  <div className="text-right text-[12px] text-[#63635D]">
                    <span>Prejšnja plačila: {formatCents(order.amountPaidCents)}</span>
                  </div>
                )}
              </div>

              {errorMessage && (
                <div className="p-3 rounded-md bg-[#FDECEC] border border-[#AD3030]/30 text-[#AD3030] text-[13px] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* R1 / Company Invoice Toggle (fiscal OR delivery note) */}
              {showB2bSection && (
                <div className="rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setIsB2b((prev) => {
                        const next = !prev;
                        if (!next) setIsPurchaseOrder(false);
                        return next;
                      })
                    }
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#ecebe6] transition-colors"
                    aria-expanded={isB2b}
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium text-[#282824]">
                      <Building2 className="w-4 h-4 text-[#3D580B]" />
                      {settlementMode === 'non_fiscal'
                        ? 'Podatki kupca / prejemnika dobavnice'
                        : fiscalCountry === 'HR'
                        ? 'R1 račun (pravna osoba)'
                        : 'Račun na podjetje (B2B)'}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        isB2b ? 'bg-[#3D580B] text-white' : 'bg-white border border-[#DEDFD8] text-[#63635D]'
                      }`}
                    >
                      {isB2b ? 'Vključeno' : 'Dodaj'}
                    </span>
                  </button>
                  {isB2b && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-[#DEDFD8] bg-white grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-medium text-[#63635D] block mb-1">
                          Naziv podjetja *
                        </label>
                        <input
                          type="text"
                          value={buyerCompanyName}
                          onChange={(e) => {
                            setBuyerCompanyName(e.target.value);
                            setErrorMessage(null);
                          }}
                          placeholder="npr. Primer d.o.o."
                          className={`h-[38px] px-3 w-full rounded-md border text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B] ${
                            !buyerCompanyName.trim() ? 'border-[#AD3030]/60' : 'border-[#DEDFD8]'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-[#63635D] block mb-1">
                          {fiscalCountry === 'HR' ? 'OIB kupca (11 števk) *' : 'ID za DDV / Davčna št. *'}
                        </label>
                        <input
                          type="text"
                          value={buyerTaxId}
                          onChange={(e) => {
                            setBuyerTaxId(e.target.value);
                            setErrorMessage(null);
                          }}
                          placeholder={fiscalCountry === 'HR' ? '12345678901' : 'SI12345678'}
                          className={`h-[38px] px-3 w-full rounded-md border text-[13px] font-mono focus:outline-none focus:ring-2 focus:ring-[#3D580B] ${
                            !liveTaxIdCheck.valid ? 'border-[#AD3030]/60' : 'border-[#DEDFD8]'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-[#63635D] block mb-1">
                          Naslov podjetja
                        </label>
                        <input
                          type="text"
                          value={buyerAddress}
                          onChange={(e) => setBuyerAddress(e.target.value)}
                          placeholder="Ulica, poštna št. in kraj"
                          className="h-[38px] px-3 w-full rounded-md border border-[#DEDFD8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                        />
                      </div>
                      {b2bErrorText && (
                        <div className="sm:col-span-2 p-2.5 rounded-md bg-[#FDECEC] border border-[#AD3030]/30 text-[#AD3030] text-[12px] flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{b2bErrorText}</span>
                        </div>
                      )}
                      {settlementMode === 'fiscal' && (
                        <div className="sm:col-span-2 mt-1 pt-2.5 border-t border-[#DEDFD8] flex flex-col gap-2">
                          <label className="flex items-start gap-2 text-[13px] font-medium text-[#282824] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isPurchaseOrder}
                              onChange={(e) => {
                                setIsPurchaseOrder(e.target.checked);
                                setErrorMessage(null);
                              }}
                              className="mt-0.5 accent-[#3D580B]"
                            />
                            <span>
                              Naročilnica (kasnejše plačilo)
                              <span className="block text-[11px] font-normal text-[#63635D]">
                                Račun se izda brez plačila; plačilo se zabeleži kasneje.
                              </span>
                            </span>
                          </label>
                          {isPurchaseOrder && (
                            <div>
                              <label className="text-[11px] font-medium text-[#63635D] block mb-1">
                                Številka naročilnice (neobvezno)
                              </label>
                              <input
                                type="text"
                                maxLength={64}
                                value={purchaseOrderNumber}
                                onChange={(e) => setPurchaseOrderNumber(e.target.value)}
                                placeholder="npr. NAR-2026-045"
                                className="h-[38px] px-3 w-full rounded-md border border-[#DEDFD8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {settlementMode === 'non_fiscal' ? (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    {NON_FISCAL_OPTIONS.map((opt) => {
                      const selected = nonFiscalKind === opt.kind;
                      return (
                        <button
                          key={opt.kind}
                          type="button"
                          onClick={() => {
                            setNonFiscalKind(opt.kind);
                            setErrorMessage(null);
                          }}
                          className={`p-3.5 rounded-lg border text-left transition-colors flex items-start justify-between gap-3 ${
                            selected
                              ? 'bg-[#EDF3E4] border-[#3D580B]'
                              : 'bg-white border-[#DEDFD8] hover:bg-[#F7F6F3]'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-[14px] text-[#282824]">
                              {opt.label}
                            </div>
                            <div className="text-[12px] text-[#63635D] mt-0.5">{opt.desc}</div>
                          </div>
                          {opt.requiresPermission &&
                                                      activeOperator.role !== 'manager' &&
                                                      !operatorPerms[NON_FISCAL_PERMISSION[opt.kind]] && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF2D1] border border-[#825400]/25 text-[#825400] text-[11px] font-semibold shrink-0">
                              <Lock className="w-3 h-3" />
                              PIN vodje
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="text-[12px] font-medium text-[#282824] block mb-1">
                      Prejemnik / opomba dokumenta
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={recipientNote}
                      onChange={(e) => setRecipientNote(e.target.value)}
                      placeholder={selectedNonFiscalOpt.placeholder}
                      className="h-[42px] px-3 w-full rounded-md border border-[#DEDFD8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={b2bInvalid}
                    onClick={handleIssueNonFiscal}
                    className="h-[48px] rounded-md bg-[#282824] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[15px] font-semibold hover:bg-black transition-colors flex items-center justify-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Izdaj dokument ({selectedNonFiscalOpt.label})</span>
                  </button>
                </div>
              ) : isPurchaseOrder ? (
                <div className="flex flex-col gap-4">
                  <div className="p-4 rounded-lg bg-[#FFF2D1] border border-[#825400]/25 text-[#825400] text-[13px] flex flex-col gap-1">
                    <span className="font-bold">Naročilnica — kasnejše plačilo</span>
                    <span>
                      Račun na podjetje se izda brez plačila. Znesek ostane neplačan in se
                      upošteva v prometu; plačilo zabeležite kasneje v Naročilih.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={b2bInvalid}
                    onClick={handleIssuePurchaseOrder}
                    className="h-[48px] rounded-md bg-[#3D580B] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    Izdaj račun z naročilnico ({formatCents(currentRemainingCents)})
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Payment Method Tabs */}
                  <div className="grid grid-cols-3 gap-2 border-b border-[#DEDFD8] pb-3">
                    <button
                      onClick={() => setActiveTab('card_demo')}
                      className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                        activeTab === 'card_demo'
                          ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                          : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      Kartica (demo)
                    </button>
                    <button
                      onClick={() => setActiveTab('cash')}
                      className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                        activeTab === 'cash'
                          ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                          : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                      }`}
                    >
                      <Banknote className="w-4 h-4" />
                      Gotovina
                    </button>
                    <button
                      onClick={() => setActiveTab('split')}
                      className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                        activeTab === 'split'
                          ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                          : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                      }`}
                    >
                      <Split className="w-4 h-4" />
                      Deljeno plačilo
                    </button>
                  </div>

                  {activeTab === 'card_demo' && (
                    <div className="flex flex-col gap-4 py-2">
                      <div className="p-4 rounded-lg bg-[#EAF5EE] border border-[#256044]/20 text-[#256044] text-[13px] flex flex-col gap-1">
                        <span className="font-bold">Simulirano plačilo — kartica ne bo bremenjena</span>
                        <span>
                          V demo načinu se kartične transakcije zabeležijo lokalno brez povezave s POS terminalom.
                        </span>
                      </div>

                      <div>
                        <span className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-[#63635D] mb-2">
                          Napitnina
                        </span>
                        <div className="grid grid-cols-5 gap-2">
                          {(
                            [
                              { id: '5', label: '5 %', sub: formatCents(Math.round(currentRemainingCents * 0.05)) },
                              { id: '10', label: '10 %', sub: formatCents(Math.round(currentRemainingCents * 0.1)) },
                              { id: '15', label: '15 %', sub: formatCents(Math.round(currentRemainingCents * 0.15)) },
                              { id: 'custom', label: 'Po meri', sub: 'Znesek' },
                              { id: 'none', label: 'Brez', sub: '0,00 €' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={tipMode === opt.id}
                              onClick={() => setTipMode(opt.id)}
                              className={`h-16 rounded-lg border px-1 flex flex-col items-center justify-center text-center transition-colors ${
                                tipMode === opt.id
                                  ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                                  : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                              }`}
                            >
                              <span className="text-[13px] font-semibold">{opt.label}</span>
                              <span className="text-[11px] opacity-80 tabular-nums">{opt.sub}</span>
                            </button>
                          ))}
                        </div>
                        {tipMode === 'custom' && (
                          <div className="mt-2 relative">
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#63635D]">€</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="Znesek napitnine"
                              value={customTipEur}
                              onChange={(e) => setCustomTipEur(e.target.value)}
                              placeholder="0,00"
                              className="w-full h-11 pl-3 pr-8 rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex justify-between items-center py-2 text-[15px]">
                        <span className="text-[#63635D]">
                          Znesek bremenitve{cardTipCents > 0 ? ' (z napitnino)' : ''}:
                        </span>
                        <span className="font-bold text-[#282824] tabular-nums text-[18px]">
                          {formatCents(currentRemainingCents + cardTipCents)}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={b2bInvalid}
                        onClick={handleProcessCardDemo}
                        className="h-[48px] rounded-md bg-[#3D580B] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                      >
                        <CreditCard className="w-5 h-5" />
                        Potrdi kartico (demo) ({formatCents(currentRemainingCents + cardTipCents)})
                      </button>
                    </div>
                  )}

                  {activeTab === 'cash' && (
                    <div className="flex flex-col gap-4">
                      {!isShiftOpen && (
                        <div className="p-3 rounded-md bg-[#FFF2D1] border border-[#825400]/30 text-[#825400] text-[13px] flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Plačila z gotovino so blokirana, ker nobena izmena ni odprta.</span>
                        </div>
                      )}

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[13px] font-medium text-[#282824]">
                          Prejeta gotovina (€)
                        </label>
                        <div className="relative">
                          <span className="absolute right-3 top-2.5 text-[#63635D] text-[16px]">€</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={!isShiftOpen}
                            value={tenderedInput}
                            onChange={(e) => {
                              setTenderedInput(e.target.value);
                              const val = parseEurToCents(e.target.value);
                              setTenderedCents(Number.isFinite(val) && val >= 0 ? val : 0);
                            }}
                            placeholder="0,00"
                            className="h-[44px] pl-3 pr-8 w-full rounded-md border border-[#DEDFD8] text-[16px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                          />
                        </div>
                      </div>

                      {tenderedCents > 0 && tenderedCents < currentRemainingCents && (
                        <p
                          aria-live="polite"
                          className="text-[13px] font-medium text-[#AD3030]"
                        >
                          {cashShortfallMessage(tenderedCents, currentRemainingCents)}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {quickAmounts.map((q, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={!isShiftOpen}
                            onClick={() => {
                              setTenderedCents(q.value);
                              setTenderedInput((q.value / 100).toFixed(2).replace('.', ','));
                            }}
                            className="h-[36px] px-3 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[13px] font-medium hover:bg-[#e8e7e1] transition-colors"
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>

                      <div className="p-3 rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] flex justify-between items-center">
                        <span className="text-[14px] font-medium text-[#282824]">Vračilo gostu:</span>
                        <span className="text-[18px] font-bold text-[#256044] tabular-nums">
                          {formatCents(Math.max(0, tenderedCents - currentRemainingCents))}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleProcessCash}
                        disabled={!isShiftOpen || tenderedCents < currentRemainingCents || b2bInvalid}
                        className="h-[48px] rounded-md bg-[#3D580B] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                      >
                        <Banknote className="w-5 h-5" />
                        Zabeleži plačilo z gotovino
                      </button>
                    </div>
                  )}

                  {activeTab === 'split' && (
                    <div className="flex flex-col gap-4">
                      <div className="text-[13px] text-[#63635D]">
                        Dodajajte posamezne dele plačila ali izberite enako delitev po osebah, dokler preostanek ne doseže 0,00 €.
                      </div>

                      {currentRemainingCents > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D] mr-1">
                            Enaka delitev:
                          </span>
                          {[2, 3, 4, 5].map((parts) => {
                            const shares = equalCentShares(currentRemainingCents, parts);
                            const allEqual = shares.every((s) => s === shares[0]);
                            const labelText = allEqual
                              ? formatCents(shares[0] ?? 0)
                              : `${formatCents(shares[0] ?? 0)} / ${formatCents(shares[shares.length - 1] ?? 0)}`;
                            return (
                              <button
                                key={parts}
                                type="button"
                                onClick={() => applyEqualSplit(parts)}
                                className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[12px] font-semibold text-[#282824] hover:bg-[#EDF3E4] hover:border-[#3D580B] transition-colors tabular-nums"
                              >
                                ÷ {parts} ({labelText})
                              </button>
                            );
                          })}
                          {order.guestCount > 1 && ![2, 3, 4, 5].includes(order.guestCount) && (
                            <button
                              type="button"
                              onClick={() => applyEqualSplit(order.guestCount)}
                              className="h-[32px] px-2.5 rounded border border-[#3D580B]/40 bg-[#EDF3E4] text-[12px] font-semibold text-[#3D580B] hover:bg-[#e1ebd0] transition-colors tabular-nums"
                            >
                              {(() => {
                                const shares = equalCentShares(currentRemainingCents, order.guestCount);
                                const allEqual = shares.every((s) => s === shares[0]);
                                return allEqual
                                  ? `Na gosta ÷ ${order.guestCount} (${formatCents(shares[0] ?? 0)})`
                                  : `Na gosta ÷ ${order.guestCount} (${formatCents(shares[0] ?? 0)} / ${formatCents(shares[shares.length - 1] ?? 0)})`;
                              })()}
                            </button>
                          )}
                        </div>
                      )}

                      {pendingPayments.length > 0 && (
                        <div className="flex flex-col gap-1.5 p-3 rounded-md border border-[#DEDFD8] bg-[#F7F6F3]">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D]">
                            Dodana plačila
                          </span>
                          {pendingPayments.map((p, i) => (
                            <div key={p.id} className="flex justify-between items-center text-[13px] gap-2">
                              <div className="flex items-center gap-2">
                                <span>{i + 1}.</span>
                                <select
                                  value={p.method}
                                  onChange={(e) => {
                                    const nextMethod = e.target.value as 'cash' | 'card_demo';
                                    if (nextMethod === 'cash' && !isShiftOpen) {
                                      setErrorMessage('Plačilo z gotovino ni mogoče: nobena izmena ni odprta.');
                                      return;
                                    }
                                    setPendingPayments((prev) =>
                                      prev.map((row, idx) => (idx === i ? { ...row, method: nextMethod } : row))
                                    );
                                  }}
                                  aria-label={`Način za del ${i + 1}`}
                                  className="h-7 px-2 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium"
                                >
                                  <option value="card_demo">Kartica (demo)</option>
                                  <option value="cash" disabled={!isShiftOpen}>Gotovina</option>
                                </select>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold tabular-nums">
                                  {formatCents(p.amountCents)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const filtered = pendingPayments.filter((_, idx) => idx !== i);
                                    setPendingPayments(filtered);
                                    const nextPaid = filtered.reduce((acc, item) => acc + item.amountCents, 0);
                                    const nextRem = Math.max(0, remainingBalanceCents - nextPaid);
                                    setSplitAmountInput((nextRem / 100).toFixed(2).replace('.', ','));
                                  }}
                                  className="text-[#AD3030] hover:underline text-[12px]"
                                >
                                  Odstrani
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {currentRemainingCents > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[12px] text-[#63635D] block mb-1">Način</label>
                            <select
                              value={splitMethod}
                              onChange={(e) => setSplitMethod(e.target.value as 'cash' | 'card_demo')}
                              className="h-[44px] px-3 w-full rounded-md border border-[#DEDFD8] text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                            >
                              <option value="card_demo">Kartica (demo)</option>
                              <option value="cash">Gotovina</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[12px] text-[#63635D] block mb-1">Znesek (€)</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={splitAmountInput}
                              onChange={(e) => setSplitAmountInput(e.target.value)}
                              placeholder="0,00"
                              className="h-[44px] px-3 w-full rounded-md border border-[#DEDFD8] text-[14px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                            />
                          </div>

                          <div className="flex items-end">
                            <button
                              onClick={handleAddSplitPayment}
                              className="h-[44px] w-full rounded-md border border-[#3D580B] text-[#3D580B] font-semibold text-[13px] hover:bg-[#EDF3E4]"
                            >
                              + Dodaj del
                            </button>
                          </div>
                        </div>
                      )}

                      {currentRemainingCents === 0 && (
                        <div className="p-3 rounded-md bg-[#EAF5EE] text-[#256044] text-[13px] font-medium flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Celoten znesek je razdeljen med plačila.</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleCommitSplitPayments}
                        disabled={currentRemainingCents > 0 || pendingPayments.length === 0 || b2bInvalid}
                        className="h-[48px] rounded-md bg-[#3D580B] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors"
                      >
                        Zaključi deljeno plačilo
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ManagerPinDialog
        open={Boolean(pinRequest)}
        actionSummary={pinRequest?.summary || ''}
        operators={operators}
        onApprove={(mgr) => pinRequest?.onApprove(mgr)}
        onCancel={() => setPinRequest(null)}
      />
    </>
  );
}

