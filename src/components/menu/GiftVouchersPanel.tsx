import { useEffect, useMemo, useState } from 'react';
import { Gift, Plus, Printer, Trash2, Wallet } from 'lucide-react';
import { RestaurantSettings } from '../../types';
import { formatCents, formatFixedSl, parseEurToCents } from '../../lib/totals';
import { dateKey, formatDateKeySl } from '../../lib/time';
import {
  GiftVoucherRecord,
  generateVoucherCode,
  loadGiftVouchers,
  saveGiftVouchers,
} from '../../lib/articleMetaStore';

interface GiftVouchersPanelProps {
  settings: Pick<RestaurantSettings, 'name' | 'address'>;
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function GiftVouchersPanel({ settings, onShowToast }: GiftVouchersPanelProps) {
  const [vouchers, setVouchers] = useState<GiftVoucherRecord[]>(() => loadGiftVouchers());
  const [amountInput, setAmountInput] = useState('20');
  const [buyerName, setBuyerName] = useState('');
  const [taxRate, setTaxRate] = useState<9.5 | 22>(9.5);
  const [note, setNote] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'redeemed'>('all');

  const [redeemId, setRedeemId] = useState<string | null>(null);
  const [redeemAmount, setRedeemAmount] = useState('');
  const [redeemOrderRef, setRedeemOrderRef] = useState('');
  const [previewVoucher, setPreviewVoucher] = useState<GiftVoucherRecord | null>(null);

  useEffect(() => {
    if (!previewVoucher) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPreviewVoucher(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [previewVoucher]);

  const persist = (next: GiftVoucherRecord[]) => {
    setVouchers(next);
    saveGiftVouchers(next);
  };

  const handleIssue = () => {
    const cents = parseEurToCents(amountInput);
    if (!Number.isFinite(cents) || cents <= 0) {
      onShowToast('Vnesite veljaven znesek darilnega bona (več kot 0 €).', 'error');
      return;
    }
    const v: GiftVoucherRecord = {
      id: `gv-${Date.now()}`,
      code: generateVoucherCode(vouchers.length),
      issuedAt: dateKey(new Date()),
      initialCents: cents,
      redeemedCents: 0,
      status: 'active',
      buyerName: buyerName.trim(),
      taxRate,
      note: note.trim(),
      redemptions: [],
    };
    persist([v, ...vouchers]);
    setBuyerName('');
    setNote('');
    onShowToast(`Darilni bon ${v.code} (${formatCents(cents)}) je izdan.`, 'success');
  };

  const handleRedeem = (v: GiftVoucherRecord) => {
    const remaining = Math.max(0, v.initialCents - v.redeemedCents);
    const cents = redeemAmount.trim() ? parseEurToCents(redeemAmount) : remaining;
    if (!Number.isFinite(cents) || cents <= 0 || cents > remaining) {
      onShowToast(`Znesek vnovčenja mora biti med 0,01 € in ${formatCents(remaining)}.`, 'error');
      return;
    }
    const nextRedeemed = v.redeemedCents + cents;
    const nextStatus: GiftVoucherRecord['status'] =
      nextRedeemed >= v.initialCents ? 'redeemed' : 'partially_used';

    const updated = vouchers.map((item) =>
      item.id === v.id
        ? {
            ...item,
            redeemedCents: nextRedeemed,
            status: nextStatus,
            redemptions: [
              ...item.redemptions,
              {
                id: `red-${Date.now()}`,
                date: dateKey(new Date()),
                amountCents: cents,
                orderNumber: redeemOrderRef.trim() || undefined,
              },
            ],
          }
        : item
    );
    persist(updated);
    setRedeemId(null);
    setRedeemAmount('');
    setRedeemOrderRef('');
    onShowToast(`Vnovčenih ${formatCents(cents)} na bonu ${v.code}.`, 'success');
  };

  const stats = useMemo(() => {
    const valid = vouchers.filter((v) => v.status !== 'cancelled');
    const issued = valid.reduce((s, v) => s + v.initialCents, 0);
    const redeemed = valid.reduce((s, v) => s + v.redeemedCents, 0);
    const open = Math.max(0, issued - redeemed);
    return { count: valid.length, issued, redeemed, open };
  }, [vouchers]);

  const filtered = useMemo(() => {
    if (statusFilter === 'open') {
      return vouchers.filter((v) => v.status === 'active' || v.status === 'partially_used');
    }
    if (statusFilter === 'redeemed') {
      return vouchers.filter((v) => v.status === 'redeemed');
    }
    return vouchers;
  }, [vouchers, statusFilter]);

  return (
    <div className="my-4 space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[12px] text-[#63635D]">Izdani boni</div>
          <div className="text-[20px] font-bold text-[#282824] mt-0.5">{stats.count}</div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[12px] text-[#63635D]">Skupna izdana vrednost</div>
          <div className="text-[20px] font-bold text-[#282824] mt-0.5">
            {formatCents(stats.issued)}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[12px] text-[#63635D]">Vnovčeno</div>
          <div className="text-[20px] font-bold text-[#256044] mt-0.5">
            {formatCents(stats.redeemed)}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-[#DEDFD8]">
          <div className="text-[12px] text-[#63635D]">Odprta obveznost</div>
          <div className="text-[20px] font-bold text-[#825400] mt-0.5">
            {formatCents(stats.open)}
          </div>
        </div>
      </div>

      {/* Issue voucher form */}
      <div className="bg-white border border-[#DEDFD8] rounded-lg p-5 space-y-3 text-[13px]">
        <div>
          <h2 className="text-[16px] font-semibold text-[#282824] flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#3D580B]" />
            Izdaja in kontrola darilnih bonov (Advantik 1.4.3)
          </h2>
          <p className="text-[12px] text-[#63635D] mt-0.5">
            Evidenca izdanih in vnovčenih darilnih bonov za uskladitev inkasa ter DDV. Za prodajo bona na blagajni lahko uporabite tudi artikel z vklopljeno možnostjo »Cena se določa ob prodaji«.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-[#63635D]">Vrednost (€)</span>
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="h-10 px-3 rounded-md border border-[#DEDFD8] font-bold tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-[#63635D]">Predviden DDV</span>
            <select
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value) as 9.5 | 22)}
              className="h-10 px-3 rounded-md border border-[#DEDFD8] bg-white"
            >
              <option value={9.5}>9,5 % (gostinstvo)</option>
              <option value={22}>22 % (splošni)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-[#63635D]">Kupec / obdarovanec</span>
            <input
              type="text"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="neobvezno"
              className="h-10 px-3 rounded-md border border-[#DEDFD8]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-[#63635D]">Opomba</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="npr. št. računa ob izdaji"
              className="h-10 px-3 rounded-md border border-[#DEDFD8]"
            />
          </label>
          <button
            type="button"
            onClick={handleIssue}
            className="h-10 px-4 rounded-md bg-[#3D580B] text-white font-semibold hover:bg-[#314609] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Izdaj bon
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[12px] text-[#63635D] mr-1">Hitri zneski:</span>
          {['10', '20', '30', '50', '100'].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setAmountInput(val)}
              className="h-7 px-2.5 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[12px] font-semibold hover:bg-[#EAE9E3]"
            >
              {val} €
            </button>
          ))}
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: 'all', label: 'Vsi boni' },
            { id: 'open', label: 'Aktivni / delno vnovčeni' },
            { id: 'redeemed', label: 'Vnovčeni' },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={statusFilter === f.id}
            onClick={() => setStatusFilter(f.id)}
            className={`h-9 px-3 rounded-md border text-[12px] font-semibold ${
              statusFilter === f.id
                ? 'bg-[#282824] border-[#282824] text-white'
                : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white border border-[#DEDFD8] rounded-lg overflow-x-auto">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
            <tr>
              <th className="py-2.5 px-4">Koda bona</th>
              <th className="py-2.5 px-3">Datum izdaje</th>
              <th className="py-2.5 px-3">Kupec</th>
              <th className="py-2.5 px-3 text-right">Izdano</th>
              <th className="py-2.5 px-3 text-right">Vnovčeno</th>
              <th className="py-2.5 px-3 text-right">Preostanek</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-4 text-right">Dejanja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DEDFD8]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-[#63635D]">
                  Ni še izdanih darilnih bonov v tem pogledu.
                </td>
              </tr>
            ) : (
              filtered.map((v) => {
                const remaining = Math.max(0, v.initialCents - v.redeemedCents);
                return (
                  <tr key={v.id} className="hover:bg-[#F7F6F3]/60">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#282824]">
                      {v.code}
                      <div className="text-[11px] font-sans font-normal text-[#63635D]">
                        DDV {String(v.taxRate).replace('.', ',')} %
                      </div>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{v.issuedAt}</td>
                    <td className="py-2.5 px-3">
                      <div>{v.buyerName || '—'}</div>
                      {v.note && <div className="text-[11px] text-[#63635D]">{v.note}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatCents(v.initialCents)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#256044]">
                      {formatCents(v.redeemedCents)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#825400]">
                      {formatCents(remaining)}
                    </td>
                    <td className="py-2.5 px-3">
                      {v.status === 'redeemed' ? (
                        <span className="text-[#256044] font-semibold">Vnovčen</span>
                      ) : v.status === 'partially_used' ? (
                        <span className="text-[#825400] font-semibold">Delno vnovčen</span>
                      ) : (
                        <span className="text-[#3D580B] font-semibold">Aktiven</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {redeemId === v.id ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder={formatFixedSl(remaining / 100)}
                            value={redeemAmount}
                            onChange={(e) => setRedeemAmount(e.target.value)}
                            className="h-8 w-20 px-2 rounded border border-[#DEDFD8] text-right tabular-nums text-[12px]"
                          />
                          <input
                            type="text"
                            placeholder="Št. računa"
                            value={redeemOrderRef}
                            onChange={(e) => setRedeemOrderRef(e.target.value)}
                            className="h-8 w-24 px-2 rounded border border-[#DEDFD8] text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleRedeem(v)}
                            className="h-8 px-2.5 rounded bg-[#3D580B] text-white text-[12px] font-semibold"
                          >
                            Potrdi
                          </button>
                          <button
                            type="button"
                            onClick={() => setRedeemId(null)}
                            className="h-8 px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewVoucher(v)}
                            className="h-8 px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] mr-1 inline-flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Izpis
                          </button>
                          {remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRedeemId(v.id);
                                setRedeemAmount((remaining / 100).toFixed(2).replace('.', ','));
                              }}
                              className="h-8 px-2.5 rounded bg-[#3D580B] text-white text-[12px] font-semibold mr-1 inline-flex items-center gap-1"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              Vnovči
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => persist(vouchers.filter((x) => x.id !== v.id))}
                            className="h-8 px-2 rounded border border-[#DEDFD8] bg-white text-[#AD3030]"
                            aria-label="Izbriši bon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Printable voucher preview */}
      {previewVoucher && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewVoucher(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="voucher-preview-title"
            className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3 border-b border-[#DEDFD8] bg-[#F7F6F3] flex justify-between items-center no-print">
              <h3 id="voucher-preview-title" className="font-bold text-[15px]">Predogled darilnega bona</h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3 rounded bg-[#3D580B] text-white text-[12px] font-semibold"
                >
                  Natisni / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewVoucher(null)}
                  className="h-8 px-3 rounded border border-[#DEDFD8] bg-white text-[12px]"
                >
                  Zapri
                </button>
              </div>
            </div>
            <div className="p-6 text-center space-y-3 border-4 border-double border-[#3D580B]/40 m-4 rounded-lg">
              <div className="text-[11px] uppercase tracking-widest text-[#63635D]">
                {settings.name}
              </div>
              <div className="font-serif text-[26px] font-bold text-[#282824]">
                DARILNI BON
              </div>
              <div className="text-[36px] font-bold text-[#3D580B] tabular-nums">
                {formatCents(previewVoucher.initialCents)}
              </div>
              <div className="font-mono text-[14px] font-semibold bg-[#F7F6F3] py-1.5 px-3 rounded inline-block border border-[#DEDFD8]">
                {previewVoucher.code}
              </div>
              <div className="text-[12px] text-[#63635D] pt-2">
                Izdano: {formatDateKeySl(previewVoucher.issuedAt)}
                {previewVoucher.buyerName ? ` · ${previewVoucher.buyerName}` : ''}
              </div>
              <div className="text-[11px] text-[#63635D]">
                {settings.address}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
