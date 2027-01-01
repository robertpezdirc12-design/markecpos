import { useState } from 'react';
import { BookOpenCheck, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { VkrEntry, loadVkrEntries, saveVkrEntries } from '../../lib/officeStore';
import { formatCents, parseEurToCents } from '../../lib/totals';
import { dateKey, formatDateKeySl } from '../../lib/time';

interface VkrRegisterSectionProps {
  defaultSerial: string;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function VkrRegisterSection({ defaultSerial, onShowToast }: VkrRegisterSectionProps) {
  const [entries, setEntries] = useState<VkrEntry[]>(() => loadVkrEntries());
  const [showForm, setShowForm] = useState(false);
  const [vkrSerial, setVkrSerial] = useState(defaultSerial || '');
  const [setNumber, setSetNumber] = useState('1');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [issuedAt, setIssuedAt] = useState(() => dateKey(new Date()));
  const [amountInput, setAmountInput] = useState('');
  const [buyerTaxId, setBuyerTaxId] = useState('');
  const [reason, setReason] = useState('Izpad blagajne / električne energije');

  const persist = (next: VkrEntry[]) => {
    setEntries(next);
    saveVkrEntries(next);
  };

  const handleAdd = () => {
    const cents = parseEurToCents(amountInput);
    if (!vkrSerial.trim() || !receiptNumber.trim() || !Number.isFinite(cents) || cents <= 0) {
      onShowToast('Vnesite serijsko številko VKR, številko računa in pozitiven znesek.', 'error');
      return;
    }
    const newEntry: VkrEntry = {
      id: `vkr-${Date.now()}`,
      vkrSerial: vkrSerial.trim(),
      setNumber: setNumber.trim() || '1',
      receiptNumber: receiptNumber.trim(),
      issuedAt,
      amountCents: cents,
      buyerTaxId: buyerTaxId.trim() || undefined,
      reason: reason.trim() || 'Izpad naprave',
      fiscalizedAt: null,
    };
    persist([newEntry, ...entries]);
    setReceiptNumber('');
    setAmountInput('');
    setBuyerTaxId('');
    setShowForm(false);
    onShowToast(
      'VKR račun vpisan. Pošljite ga v potrditev v 2 delovnih dneh (10. čl. ZDavPR) oz. do 10. v naslednjem mesecu pri trajni VKR (11. čl.).',
      'success'
    );
  };

  const toggleFiscalized = (id: string) => {
    const today = dateKey(new Date());
    persist(
      entries.map((e) =>
        e.id === id ? { ...e, fiscalizedAt: e.fiscalizedAt ? null : today } : e
      )
    );
  };

  const removeEntry = (id: string) => {
    persist(entries.filter((e) => e.id !== id));
    onShowToast('Zapis VKR odstranjen.', 'info');
  };

  const pendingCount = entries.filter((e) => !e.fiscalizedAt).length;

  return (
    <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DEDFD8]">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="w-5 h-5 text-[#3D580B]" />
          <h2 className="text-[17px] font-bold text-[#282824]">
            Evidenca vezane knjige računov (VKR)
          </h2>
          {pendingCount > 0 && (
            <span className="text-[12px] font-semibold text-[#825400]">
              · {pendingCount}{' '}
              {(() => {
                const m = Math.abs(Math.trunc(pendingCount)) % 100;
                if (m === 2) return 'čakata';
                if (m === 3 || m === 4) return 'čakajo';
                return 'čaka';
              })()}{' '}
              na potrditev (rok: 2 del. dneva ob okvari / 10. v naslednjem mesecu)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (!vkrSerial && defaultSerial) setVkrSerial(defaultSerial);
            setShowForm((v) => !v);
          }}
          className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4 text-[#3D580B]" />
          Vpiši VKR račun
        </button>
      </div>

      {showForm && (
        <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
          <input
            type="text"
            aria-label="Serijska številka VKR"
            placeholder="Serijska št. VKR *"
            value={vkrSerial}
            onChange={(e) => setVkrSerial(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white font-mono"
          />
          <input
            type="text"
            aria-label="Številka seta VKR"
            placeholder="Št. seta (npr. 1)"
            value={setNumber}
            onChange={(e) => setSetNumber(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white"
          />
          <input
            type="text"
            aria-label="Številka VKR računa"
            placeholder="Št. računa *"
            value={receiptNumber}
            onChange={(e) => setReceiptNumber(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white font-mono"
          />
          <input
            type="date"
            aria-label="Datum izdaje VKR računa"
            value={issuedAt}
            onChange={(e) => setIssuedAt(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white"
          />
          <input
            type="text"
            inputMode="decimal"
            aria-label="Znesek VKR računa v evrih"
            placeholder="Znesek (€) *"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white tabular-nums"
          />
          <input
            type="text"
            aria-label="Davčna številka kupca (neobvezno)"
            placeholder="DŠ kupca (neobvezno)"
            value={buyerTaxId}
            onChange={(e) => setBuyerTaxId(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white"
          />
          <input
            type="text"
            aria-label="Razlog izdaje preko VKR"
            placeholder="Razlog izdaje preko VKR"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white sm:col-span-2"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white text-[#63635D]"
            >
              Prekliči
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="h-[38px] px-4 rounded bg-[#3D580B] text-white font-semibold hover:bg-[#314609]"
            >
              Shrani
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="text-[13px] text-[#63635D]">
          Ni vpisanih VKR računov. Uporabite ta register samo ob daljšem izpadu blagajne ali povezave, ko račune izdajate iz vezane knjige računov.
        </p>
      ) : (
        <div className="overflow-x-auto border border-[#DEDFD8] rounded-lg">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F6F3] text-[#63635D] text-[11px] uppercase tracking-wider border-b border-[#DEDFD8]">
                <th className="p-2.5">Datum</th>
                <th className="p-2.5">Serijska št. / Set</th>
                <th className="p-2.5">Račun</th>
                <th className="p-2.5 text-right">Znesek</th>
                <th className="p-2.5">Razlog</th>
                <th className="p-2.5">Status potrditve</th>
                <th className="p-2.5 text-right">Dejanja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8]">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-[#F7F6F3]">
                  <td className="p-2.5 tabular-nums">{formatDateKeySl(e.issuedAt)}</td>
                  <td className="p-2.5 font-mono text-[12px]">
                    {e.vkrSerial} · set {e.setNumber}
                  </td>
                  <td className="p-2.5 font-mono font-semibold">{e.receiptNumber}</td>
                  <td className="p-2.5 text-right tabular-nums font-semibold">
                    {formatCents(e.amountCents)}
                  </td>
                  <td className="p-2.5 text-[#63635D]">{e.reason}</td>
                  <td className="p-2.5">
                    {e.fiscalizedAt ? (
                      <span className="text-[#256044] font-medium">
                        Potrjeno {formatDateKeySl(e.fiscalizedAt)}
                      </span>
                    ) : (
                      <span className="text-[#825400] font-medium">Čaka na potrditev</span>
                    )}
                  </td>
                  <td className="p-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleFiscalized(e.id)}
                      className="h-[30px] px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium hover:bg-[#EDF3E4] mr-1.5 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#3D580B]" />
                      {e.fiscalizedAt ? 'Odkleni' : 'Označi potrjeno'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEntry(e.id)}
                      className="h-[30px] px-2 rounded border border-[#DEDFD8] bg-white text-[#AD3030] hover:bg-[#FDECEC] inline-flex items-center"
                      aria-label={`Izbriši VKR račun ${e.receiptNumber}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
