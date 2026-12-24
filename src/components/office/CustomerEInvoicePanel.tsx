import { useEffect, useState } from 'react';
import { CheckCircle2, Landmark, Save } from 'lucide-react';
import {
  CustomerEInvoiceMeta,
  DEFAULT_CUSTOMER_EINVOICE_META,
  formatIbanDisplay,
  isValidIban,
  isValidRegistrationNumber,
  loadCustomerEInvoiceMap,
  saveCustomerEInvoiceMeta,
} from '../../lib/eInvoiceStore';

interface CustomerEInvoicePanelProps {
  customerId: string;
  customerName: string;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function CustomerEInvoicePanel({
  customerId,
  customerName,
  onShowToast,
}: CustomerEInvoicePanelProps) {
  const [meta, setMeta] = useState<CustomerEInvoiceMeta>(() => {
    const saved = loadCustomerEInvoiceMap()[customerId];
    return saved ? { ...DEFAULT_CUSTOMER_EINVOICE_META, ...saved } : { ...DEFAULT_CUSTOMER_EINVOICE_META };
  });

  useEffect(() => {
    const saved = loadCustomerEInvoiceMap()[customerId];
    setMeta(saved ? { ...DEFAULT_CUSTOMER_EINVOICE_META, ...saved } : { ...DEFAULT_CUSTOMER_EINVOICE_META });
  }, [customerId]);

  const regValid = isValidRegistrationNumber(meta.registrationNumber);
  const ibanValid = isValidIban(meta.iban);

  const handleSave = () => {
    if (!regValid) {
      onShowToast('Matična številka kupca mora vsebovati natančno 10 števk.', 'error');
      return;
    }
    if (!ibanValid) {
      onShowToast('IBAN kupca ni veljaven (MOD 97).', 'error');
      return;
    }
    const normalized: CustomerEInvoiceMeta = {
      ...meta,
      registrationNumber: meta.registrationNumber.replace(/\s+/g, ''),
      vatId: meta.vatId.trim().toUpperCase(),
      iban: formatIbanDisplay(meta.iban),
      bic: meta.bic.trim().toUpperCase(),
      defaultDiscountPercent: Math.max(0, Math.min(100, Number(meta.defaultDiscountPercent) || 0)),
      paymentDueDays:
        meta.paymentDueDays === null || meta.paymentDueDays === undefined
          ? null
          : Math.max(0, Math.min(180, Number(meta.paymentDueDays) || 0)),
    };
    saveCustomerEInvoiceMeta(customerId, normalized);
    setMeta(normalized);
    onShowToast(`B2B in eRačun podatki za »${customerName}« so shranjeni.`, 'success');
  };

  return (
    <div className="border border-[#DEDFD8] rounded-lg bg-[#F7F6F3]/60 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-[14px] font-bold text-[#282824] flex items-center gap-1.5">
            <Landmark className="w-4 h-4 text-[#3D580B]" />
            B2B in eRačun nastavitve kupca (Advantik 1.2)
          </h4>
          <p className="text-[11px] text-[#63635D]">
            Matična št., IBAN, rok plačila, dobavnice, reprezentanca in prejemanje eRačunov.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {meta.isBudgetUser && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FFF6E5] border border-[#B26A00]/30 text-[#8A5200] text-[11px] font-semibold">
              Proračunski uporabnik (UJP / e-pot)
            </span>
          )}
          {meta.receivesEInvoice && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EDF3E4] border border-[#3D580B]/30 text-[#3D580B] text-[11px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Prejema eRačune
            </span>
          )}
        </div>
      </div>

      {/* E-račun radio toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label
          className={`p-2.5 rounded-md border flex items-center gap-2 cursor-pointer text-[12px] ${
            !meta.receivesEInvoice
              ? 'border-[#282824] bg-white font-semibold text-[#282824]'
              : 'border-[#DEDFD8] bg-white/70 text-[#63635D]'
          }`}
        >
          <input
            type="radio"
            name={`einvoice-toggle-${customerId}`}
            checked={!meta.receivesEInvoice}
            onChange={() => setMeta((p) => ({ ...p, receivesEInvoice: false }))}
            className="accent-[#3D580B]"
          />
          Ne prejema eRačunov
        </label>
        <label
          className={`p-2.5 rounded-md border flex items-center gap-2 cursor-pointer text-[12px] ${
            meta.receivesEInvoice
              ? 'border-[#3D580B] bg-[#EDF3E4] font-semibold text-[#3D580B]'
              : 'border-[#DEDFD8] bg-white/70 text-[#63635D]'
          }`}
        >
          <input
            type="radio"
            name={`einvoice-toggle-${customerId}`}
            checked={meta.receivesEInvoice}
            onChange={() => setMeta((p) => ({ ...p, receivesEInvoice: true }))}
            className="accent-[#3D580B]"
          />
          Prejema eRačune prek ponudnika e-poti
        </label>
      </div>

      {/* Proračunski uporabnik */}
      <label className="p-2.5 rounded-md border border-[#DEDFD8] bg-white flex items-start gap-2.5 cursor-pointer text-[12px] text-[#282824]">
        <input
          type="checkbox"
          checked={meta.isBudgetUser}
          onChange={(e) => {
            const checked = e.target.checked;
            setMeta((p) => ({
              ...p,
              isBudgetUser: checked,
              receivesEInvoice: checked ? true : p.receivesEInvoice,
            }));
          }}
          className="w-4 h-4 mt-0.5 accent-[#3D580B]"
        />
        <span>
          <strong className="block">Proračunski uporabnik (obvezen eRačun ob plačilu na TRR)</strong>
          <span className="text-[11px] text-[#63635D]">
            Šole, vrtci, občine, ministrstva, zdravstvene ustanove, GZS/OZS. Ob plačilu na TRR je eRačun zakonsko obvezen; e-pošta ni veljavna pot.
          </span>
        </span>
      </label>

      {/* Davčna / matična */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Matična št. (10 mest)
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={meta.registrationNumber}
            onChange={(e) =>
              setMeta((p) => ({
                ...p,
                registrationNumber: e.target.value.replace(/\D/g, '').slice(0, 10),
              }))
            }
            placeholder="1234567000"
            className={`w-full h-[36px] px-2.5 rounded border text-[12px] font-mono bg-white ${
              !regValid ? 'border-[#AD3030]' : 'border-[#DEDFD8]'
            }`}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            ID za DDV
          </label>
          <input
            type="text"
            value={meta.vatId}
            onChange={(e) => setMeta((p) => ({ ...p, vatId: e.target.value }))}
            placeholder="SI88888888"
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] font-mono uppercase bg-white"
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#282824] cursor-pointer">
            <input
              type="checkbox"
              checked={meta.isVatPayer}
              onChange={(e) => setMeta((p) => ({ ...p, isVatPayer: e.target.checked }))}
              className="w-4 h-4 accent-[#3D580B]"
            />
            DDV zavezanec
          </label>
        </div>
      </div>

      {/* Naslov */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Ulica in hišna številka
          </label>
          <input
            type="text"
            value={meta.street}
            onChange={(e) => setMeta((p) => ({ ...p, street: e.target.value }))}
            placeholder="Slovenski trg 1"
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Poštna št.
          </label>
          <input
            type="text"
            value={meta.postalCode}
            onChange={(e) => setMeta((p) => ({ ...p, postalCode: e.target.value }))}
            placeholder="2000"
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] font-mono bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Kraj
          </label>
          <input
            type="text"
            value={meta.city}
            onChange={(e) => setMeta((p) => ({ ...p, city: e.target.value }))}
            placeholder="Maribor"
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white"
          />
        </div>
      </div>

      {/* Bančni račun */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            IBAN kupca
          </label>
          <input
            type="text"
            value={meta.iban}
            onChange={(e) => setMeta((p) => ({ ...p, iban: e.target.value }))}
            placeholder="SI56 6666 6666 6666 666"
            className={`w-full h-[36px] px-2.5 rounded border text-[12px] font-mono uppercase bg-white ${
              !ibanValid ? 'border-[#AD3030]' : 'border-[#DEDFD8]'
            }`}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Banka
          </label>
          <input
            type="text"
            value={meta.bankName}
            onChange={(e) => setMeta((p) => ({ ...p, bankName: e.target.value }))}
            placeholder="npr. Intesa Sanpaolo"
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Država
          </label>
          <select
            value={meta.country}
            onChange={(e) => setMeta((p) => ({ ...p, country: e.target.value }))}
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white"
          >
            <option value="SI">Slovenija (SI)</option>
            <option value="HR">Hrvaška (HR)</option>
            <option value="AT">Avstrija (AT)</option>
            <option value="DE">Nemčija (DE)</option>
            <option value="IT">Italija (IT)</option>
          </select>
        </div>
      </div>

      {/* Poslovni pogoji */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Privzeti popust (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={meta.defaultDiscountPercent}
            onChange={(e) =>
              setMeta((p) => ({ ...p, defaultDiscountPercent: Number(e.target.value) || 0 }))
            }
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#282824] mb-1">
            Rok plačila (dni, prazno = privzeto)
          </label>
          <input
            type="number"
            min={0}
            max={180}
            value={meta.paymentDueDays ?? ''}
            onChange={(e) =>
              setMeta((p) => ({
                ...p,
                paymentDueDays: e.target.value === '' ? null : Number(e.target.value) || 0,
              }))
            }
            placeholder="npr. 8, 15, 30"
            className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-[#282824]">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.allowDeliveryNotes}
            onChange={(e) => setMeta((p) => ({ ...p, allowDeliveryNotes: e.target.checked }))}
            className="w-4 h-4 accent-[#3D580B]"
          />
          Stranki lahko izdajamo dobavnice
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={meta.allowRepresentation}
            onChange={(e) => setMeta((p) => ({ ...p, allowRepresentation: e.target.checked }))}
            className="w-4 h-4 accent-[#3D580B]"
          />
          Stranka lahko prejema reprezentanco
        </label>
      </div>

      <div className="space-y-1.5">
        <label className="block text-[11px] font-semibold text-[#282824]">
          Stalna opomba za račun
        </label>
        <input
          type="text"
          value={meta.invoiceNote}
          onChange={(e) => setMeta((p) => ({ ...p, invoiceNote: e.target.value }))}
          placeholder="npr. Naročilo po pogodbi št. 12/2026"
          className="w-full h-[36px] px-2.5 rounded border border-[#DEDFD8] text-[12px] bg-white"
        />
        <label className="inline-flex items-center gap-2 text-[12px] text-[#63635D] cursor-pointer">
          <input
            type="checkbox"
            checked={meta.printInvoiceNote}
            onChange={(e) => setMeta((p) => ({ ...p, printInvoiceNote: e.target.checked }))}
            className="w-3.5 h-3.5 accent-[#3D580B]"
          />
          Natisni opombo na računu / eRačunu
        </label>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={handleSave}
          className="h-[36px] px-4 rounded-md bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          Shrani B2B / eRačun profil
        </button>
      </div>
    </div>
  );
}
