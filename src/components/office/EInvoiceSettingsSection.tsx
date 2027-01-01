import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  Landmark,
  Save,
} from 'lucide-react';
import { RestaurantSettings } from '../../types';
import { formatCents } from '../../lib/totals';
import { validateTaxId } from '../../lib/fiscal';
import {
  EINVOICE_PROVIDER_META,
  EInvoiceIssuerSettings,
  EInvoiceLogEntry,
  EInvoiceProvider,
  formatIbanDisplay,
  getUjpUsageStats,
  isValidIban,
  isValidRegistrationNumber,
  loadEInvoiceLog,
  loadIssuerEInvoiceSettings,
  saveIssuerEInvoiceSettings,
  updateEInvoiceLogStatus,
} from '../../lib/eInvoiceStore';

interface EInvoiceSettingsSectionProps {
  settings: RestaurantSettings;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

const SLOVENIAN_BANKS = [
  { name: 'NLB d.d.', bic: 'LJBASI2X' },
  { name: 'OTP banka d.d. (Nova KBM / SKB)', bic: 'KBMASI2X' },
  { name: 'Delavska hranilnica d.d.', bic: 'HDELSI22' },
  { name: 'Intesa Sanpaolo Bank d.d.', bic: 'BAKOSI2X' },
  { name: 'UniCredit Banka Slovenija d.d.', bic: 'BACXSI22' },
  { name: 'Gorenjska banka d.d.', bic: 'GORESI2X' },
  { name: 'Addiko Bank d.d.', bic: 'HAABSI22' },
  { name: 'Deželna banka Slovenije d.d.', bic: 'SZKBSI2X' },
  { name: 'Lon d.d.', bic: 'HLONSI22' },
  { name: 'Revolut / druga banka', bic: '' },
];

export function EInvoiceSettingsSection({
  settings,
  onShowToast,
}: EInvoiceSettingsSectionProps) {
  const [form, setForm] = useState<EInvoiceIssuerSettings>(() =>
    loadIssuerEInvoiceSettings(settings)
  );
  const [log, setLog] = useState<EInvoiceLogEntry[]>(() => loadEInvoiceLog());
  const ujpStats = getUjpUsageStats();

  const regDigits = form.registrationNumber.replace(/\s+/g, '');
  const regValid = Boolean(regDigits) && isValidRegistrationNumber(form.registrationNumber);
  const ibanClean = form.iban.replace(/\s+/g, '');
  const ibanValid = Boolean(ibanClean) && isValidIban(form.iban);
  const vatTrimmed = form.vatId.trim();
  const vatCheck = validateTaxId(form.country === 'HR' ? 'HR' : 'SI', vatTrimmed);
  const vatValid = Boolean(vatTrimmed) && vatCheck.valid;
  const showVatInvalid = (form.isVatPayer || Boolean(vatTrimmed)) && !vatValid;
  const hasCoreData = regValid && ibanValid && (!form.isVatPayer || vatValid);

  const handleSave = () => {
    if (!regValid) {
      onShowToast('Matična številka je obvezna in mora imeti natančno 10 števk.', 'error');
      return;
    }
    if (form.isVatPayer && !vatValid) {
      onShowToast(vatTrimmed ? vatCheck.message : 'Vnesite veljaven ID za DDV.', 'error');
      return;
    }
    if (!ibanValid) {
      onShowToast(
        ibanClean ? 'Vneseni IBAN ni veljaven (preverite kontrolno številko).' : 'IBAN bančnega računa je obvezen.',
        'error'
      );
      return;
    }
    const normalized: EInvoiceIssuerSettings = {
      ...form,
      registrationNumber: regDigits,
      iban: formatIbanDisplay(form.iban),
      bic: form.bic.trim().toUpperCase(),
      vatId: vatTrimmed.toUpperCase(),
      defaultPaymentDueDays: Math.max(0, Math.min(180, Number(form.defaultPaymentDueDays) || 0)),
    };
    saveIssuerEInvoiceSettings(normalized);
    setForm(normalized);
    onShowToast('Nastavitve izdajatelja za eRačune so shranjene.', 'success');
  };

  const handleLogStatusChange = (id: string, status: EInvoiceLogEntry['status']) => {
    const next = updateEInvoiceLogStatus(id, status);
    setLog(next);
  };

  return (
    <div className="bg-[#FFFFFF] border border-[#DEDFD8] rounded-xl p-5 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DEDFD8] pb-4">
        <div>
          <h3 className="font-serif text-[20px] font-semibold text-[#282824] flex items-center gap-2">
            <Landmark className="w-5 h-5 text-[#3D580B]" />
            eRačuni — nastavitve izdajatelja in e-poti
          </h3>
          <p className="text-[13px] text-[#63635D] mt-1">
            Podatki podjetja za pripravo eRačunov (Advantik 1.1: 10-mestna matična številka, IBAN, BIC in ponudnik e-poti).
          </p>
        </div>
        <div
          className={`px-3 py-1.5 rounded-md text-[12px] font-semibold flex items-center gap-1.5 border ${
            hasCoreData
              ? 'bg-[#EDF3E4] border-[#3D580B]/30 text-[#3D580B]'
              : 'bg-[#FFF6E5] border-[#B26A00]/30 text-[#8A5200]'
          }`}
        >
          {hasCoreData ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              Pripravljeno za eRačune
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4" />
              Manjkajo obvezni podatki izdajatelja
            </>
          )}
        </div>
      </div>

      {/* Ponudnik e-poti */}
      <div className="space-y-2">
        <label className="block text-[12px] font-semibold uppercase tracking-wide text-[#63635D]">
          Ponudnik spletne poti (e-pot)
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(Object.keys(EINVOICE_PROVIDER_META) as EInvoiceProvider[]).map((key) => {
            const meta = EINVOICE_PROVIDER_META[key];
            const selected = form.provider === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, provider: key }))}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  selected
                    ? 'border-[#3D580B] bg-[#EDF3E4]/60'
                    : 'border-[#DEDFD8] bg-[#FFFFFF] hover:bg-[#F7F6F3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#282824]">
                    {meta.shortLabel}
                  </span>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#F7F6F3] border border-[#DEDFD8] text-[#63635D]">
                    {meta.filesHint}
                  </span>
                </div>
                <p className="text-[11px] text-[#63635D] mt-1 leading-snug">
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>
        <div
          className={`p-2.5 rounded-md border text-[12px] flex flex-wrap items-center justify-between gap-2 ${
            ujpStats.monthlyExceeded || ujpStats.yearlyExceeded
              ? 'bg-[#FFF6E5] border-[#B26A00]/30 text-[#8A5200]'
              : 'bg-[#F7F6F3] border-[#DEDFD8] text-[#63635D]'
          }`}
        >
          <span>
            Za proračunske uporabnike je portal <span className="font-mono">ujp.gov.si</span> brezplačen do 5 računov/mesec (60/leto).
            {(ujpStats.monthlyExceeded || ujpStats.yearlyExceeded) &&
              ' Omejitve za UJP so dosežene — priporočamo M servis ali banko.'}
          </span>
          <span className="font-mono font-semibold text-[#282824]">
            UJP ta mesec: {ujpStats.monthlyCount}/{ujpStats.monthlyLimit} · letos: {ujpStats.yearlyCount}/{ujpStats.yearlyLimit}
          </span>
        </div>
      </div>

      {/* Osnovni podatki podjetja */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Matična številka (10 mest) *
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={form.registrationNumber}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                registrationNumber: e.target.value.replace(/\D/g, '').slice(0, 10),
              }))
            }
            placeholder="npr. 5555555000"
            className={`w-full h-[38px] px-3 rounded-md border text-[13px] font-mono ${
              !regValid ? 'border-[#AD3030] bg-[#FDECEC]/40' : 'border-[#DEDFD8] bg-white'
            }`}
          />
          {!regValid ? (
            <p className="text-[11px] text-[#AD3030] mt-1">
              {regDigits ? 'Mora vsebovati natančno 10 številk.' : 'Obvezno polje — vnesite 10-mestno matično številko.'}
            </p>
          ) : (
            <p className="text-[11px] text-[#256044] mt-1">Veljavna 10-mestna matična številka.</p>
          )}
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            ID za DDV {form.isVatPayer ? '*' : ''}
          </label>
          <input
            type="text"
            value={form.vatId}
            onChange={(e) => setForm((prev) => ({ ...prev, vatId: e.target.value }))}
            placeholder="SI10090282"
            className={`w-full h-[38px] px-3 rounded-md border text-[13px] font-mono uppercase ${
              showVatInvalid ? 'border-[#AD3030] bg-[#FDECEC]/40' : 'border-[#DEDFD8] bg-white'
            }`}
          />
          {showVatInvalid ? (
            <p className="text-[11px] text-[#AD3030] mt-1">
              {vatTrimmed ? vatCheck.message : 'Vnesite veljaven ID za DDV (prazno polje ni veljavno).'}
            </p>
          ) : vatValid ? (
            <p className="text-[11px] text-[#256044] mt-1">{vatCheck.message}</p>
          ) : (
            <p className="text-[11px] text-[#63635D] mt-1">Ni obvezno za nezavezance za DDV.</p>
          )}
        </div>

        <div className="flex items-end pb-1.5">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.isVatPayer}
              onChange={(e) => setForm((prev) => ({ ...prev, isVatPayer: e.target.checked }))}
              className="w-4 h-4 accent-[#3D580B]"
            />
            <span className="text-[13px] font-medium text-[#282824]">
              DDV zavezanec
            </span>
          </label>
        </div>
      </div>

      {/* Bančni račun */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            IBAN bančnega računa *
          </label>
          <input
            type="text"
            value={form.iban}
            onChange={(e) => setForm((prev) => ({ ...prev, iban: e.target.value }))}
            placeholder="SI56 1111 2222 3333 444"
            className={`w-full h-[38px] px-3 rounded-md border text-[13px] font-mono uppercase ${
              !ibanValid ? 'border-[#AD3030] bg-[#FDECEC]/40' : 'border-[#DEDFD8] bg-white'
            }`}
          />
          {!ibanValid ? (
            <p className="text-[11px] text-[#AD3030] mt-1">
              {ibanClean ? 'Neveljavna kontrolna vsota IBAN (MOD 97).' : 'Obvezno polje — vnesite IBAN.'}
            </p>
          ) : (
            <p className="text-[11px] text-[#256044] mt-1">Veljaven IBAN.</p>
          )}
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Banka / hranilnica
          </label>
          <select
            value={form.bankName}
            onChange={(e) => {
              const bank = SLOVENIAN_BANKS.find((b) => b.name === e.target.value);
              setForm((prev) => ({
                ...prev,
                bankName: e.target.value,
                bic: bank?.bic || prev.bic,
              }));
            }}
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          >
            <option value="">Izberite banko…</option>
            {SLOVENIAN_BANKS.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            BIC / SWIFT koda
          </label>
          <input
            type="text"
            value={form.bic}
            onChange={(e) => setForm((prev) => ({ ...prev, bic: e.target.value.toUpperCase() }))}
            placeholder="LJBASI2X"
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-mono uppercase"
          />
        </div>
      </div>

      {/* Naslov in plačilni pogoji */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2">
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Ulica in hišna številka
          </label>
          <input
            type="text"
            value={form.street}
            onChange={(e) => setForm((prev) => ({ ...prev, street: e.target.value }))}
            placeholder="Slovenska cesta 100"
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Poštna št.
          </label>
          <input
            type="text"
            value={form.postalCode}
            onChange={(e) => setForm((prev) => ({ ...prev, postalCode: e.target.value }))}
            placeholder="1000"
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-mono"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Kraj
          </label>
          <input
            type="text"
            value={form.city}
            onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
            placeholder="Ljubljana"
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Privzeti rok plačila (dni)
          </label>
          <input
            type="number"
            min={0}
            max={180}
            value={form.defaultPaymentDueDays}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                defaultPaymentDueDays: Number(e.target.value) || 0,
              }))
            }
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px] tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Model sklica
          </label>
          <select
            value={form.defaultRefModel}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                defaultRefModel: e.target.value === 'SI12' ? 'SI12' : 'SI00',
              }))
            }
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          >
            <option value="SI00">SI00 (brez kontrolne števke)</option>
            <option value="SI12">SI12 (s kontrolno števko MOD 11)</option>
          </select>
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            E-pošta za eRačune
          </label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="racunovodstvo@lokal.si"
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#282824] mb-1">
            Država
          </label>
          <select
            value={form.country}
            onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
            className="w-full h-[38px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          >
            <option value="SI">Slovenija (SI)</option>
            <option value="HR">Hrvaška (HR)</option>
            <option value="AT">Avstrija (AT)</option>
            <option value="DE">Nemčija (DE)</option>
            <option value="IT">Italija (IT)</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          className="h-[40px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          Shrani nastavitve eRačunov
        </button>
      </div>

      {/* Evidenca izvoženih eRačunov */}
      <div className="border-t border-[#DEDFD8] pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[14px] font-semibold text-[#282824] flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-[#3D580B]" />
            Evidenca pripravljenih eRačunov ({log.length})
          </h4>
        </div>
        {log.length === 0 ? (
          <p className="text-[12px] text-[#63635D]">
            Še ni izvoženih eRačunov. Odprite poljuben račun v zavihku Naročila in kliknite »Pripravi eRačun«.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[#DEDFD8] rounded-lg">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#F7F6F3] text-[#63635D] border-b border-[#DEDFD8]">
                <tr>
                  <th className="p-2.5">Št. računa</th>
                  <th className="p-2.5">Kupec</th>
                  <th className="p-2.5">Standard / pot</th>
                  <th className="p-2.5">Zapadlost</th>
                  <th className="p-2.5 text-right">Znesek</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {log.slice(0, 20).map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F7F6F3]/60">
                    <td className="p-2.5 font-mono font-semibold text-[#282824]">
                      {entry.orderNumber}
                    </td>
                    <td className="p-2.5 text-[#282824]">{entry.buyerName}</td>
                    <td className="p-2.5 text-[#63635D]">
                      {entry.format === 'eslog20' ? 'e-SLOG 2.0' : 'UBL 2.1'} ·{' '}
                      {EINVOICE_PROVIDER_META[entry.provider]?.shortLabel || entry.provider}
                    </td>
                    <td className="p-2.5 font-mono text-[#63635D]">{entry.dueDate}</td>
                    <td className="p-2.5 text-right font-mono font-semibold tabular-nums text-[#282824]">
                      {formatCents(entry.totalCents)}
                    </td>
                    <td className="p-2.5">
                      <select
                        value={entry.status}
                        onChange={(e) =>
                          handleLogStatusChange(
                            entry.id,
                            e.target.value as EInvoiceLogEntry['status']
                          )
                        }
                        className="h-[28px] px-2 rounded border border-[#DEDFD8] bg-white text-[11px] font-medium"
                      >
                        <option value="prepared">Pripravljen</option>
                        <option value="sent">Poslan</option>
                        <option value="paid">Plačan</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
