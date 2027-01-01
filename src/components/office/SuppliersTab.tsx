import { useMemo, useState } from 'react';
import { Building2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { DeliveryNote } from '../../types';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  SupplierRecord,
  loadChartOfAccounts,
  loadSuppliers,
  mergeSuppliersFromDeliveries,
  saveSuppliers,
} from '../../lib/officeStore';
import { formatCents } from '../../lib/totals';
import { pluralDays } from '../../lib/plural';
import { foldSearchText, matchesFoldedSearch } from '../../lib/search';
import { formatDateKeySl } from '../../lib/time';
import { Modal } from '../Modal';

interface SuppliersTabProps {
  deliveryNotes: DeliveryNote[];
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function SuppliersTab({ deliveryNotes, onShowToast }: SuppliersTabProps) {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>(() =>
    mergeSuppliersFromDeliveries(loadSuppliers(), deliveryNotes)
  );
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formName, setFormName] = useState('');
  const [formTaxId, setFormTaxId] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formIban, setFormIban] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPayDays, setFormPayDays] = useState('14');
  const [formAccount, setFormAccount] = useState('4000');
  const [formNotes, setFormNotes] = useState('');

  const accounts = useMemo(() => {
    const loaded = loadChartOfAccounts();
    return loaded.length > 0 ? loaded : DEFAULT_CHART_OF_ACCOUNTS;
  }, []);

  const statsByName = useMemo(() => {
    const map = new Map<string, { count: number; totalCents: number; lastDate: string }>();
    for (const d of deliveryNotes) {
      const key = foldSearchText(d.supplier.trim());
      const prev = map.get(key) || { count: 0, totalCents: 0, lastDate: '' };
      map.set(key, {
        count: prev.count + 1,
        totalCents: prev.totalCents + (d.totalCostCents || 0),
        lastDate: d.docDate > prev.lastDate ? d.docDate : prev.lastDate,
      });
    }
    return map;
  }, [deliveryNotes]);

  const filtered = useMemo(() => {
    if (!search.trim()) return suppliers;
    return suppliers.filter((s) =>
      matchesFoldedSearch(search, s.name, s.taxId, s.email, s.address)
    );
  }, [suppliers, search]);

  const openModal = (s?: SupplierRecord) => {
    if (s) {
      setEditing(s);
      setFormName(s.name);
      setFormTaxId(s.taxId);
      setFormAddress(s.address);
      setFormIban(s.iban);
      setFormPhone(s.phone);
      setFormEmail(s.email);
      setFormPayDays(String(s.paymentDays || 14));
      setFormAccount(s.defaultAccount || '4000');
      setFormNotes(s.notes);
    } else {
      setEditing(null);
      setFormName('');
      setFormTaxId('');
      setFormAddress('');
      setFormIban('');
      setFormPhone('');
      setFormEmail('');
      setFormPayDays('14');
      setFormAccount('4000');
      setFormNotes('');
    }
    setIsModalOpen(true);
  };

  const handleSave = () => {
    if (!formName.trim()) {
      onShowToast('Naziv dobavitelja je obvezen.', 'error');
      return;
    }
    const nextRec: SupplierRecord = {
      id: editing?.id || `sup-${Date.now()}`,
      name: formName.trim(),
      taxId: formTaxId.trim(),
      address: formAddress.trim(),
      iban: formIban.trim(),
      phone: formPhone.trim(),
      email: formEmail.trim(),
      paymentDays: Math.max(0, Number.parseInt(formPayDays, 10) || 0),
      defaultAccount: formAccount || '4000',
      notes: formNotes.trim(),
      updatedAt: new Date().toISOString(),
    };
    const next = editing
      ? suppliers.map((s) => (s.id === editing.id ? nextRec : s))
      : [...suppliers, nextRec];
    next.sort((a, b) => a.name.localeCompare(b.name, 'sl'));
    setSuppliers(next);
    saveSuppliers(next);
    setIsModalOpen(false);
    onShowToast(editing ? 'Dobavitelj posodobljen.' : 'Nov dobavitelj dodan.', 'success');
  };

  const handleDelete = (id: string) => {
    const next = suppliers.filter((s) => s.id !== id);
    setSuppliers(next);
    saveSuppliers(next);
    onShowToast('Dobavitelj odstranjen iz šifranta.', 'info');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Išči dobavitelja"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Išči dobavitelja, DŠ ali e-pošto..."
            className="h-[40px] pl-9 pr-3 w-full rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          />
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="h-[40px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Nov dobavitelj
        </button>
      </div>

      <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-x-auto">
        <table className="w-full text-[13px] text-left border-collapse">
          <thead>
            <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[11px] uppercase tracking-wider text-[#63635D]">
              <th className="p-3">Dobavitelj</th>
              <th className="p-3">DŠ / IBAN</th>
              <th className="p-3">Kontakt</th>
              <th className="p-3">Konto / Valuta</th>
              <th className="p-3 text-right">Prevzemnice</th>
              <th className="p-3 text-right">Dejanja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DEDFD8]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#63635D]">
                  Šifrant dobaviteljev je prazen. Dobavitelji se ob vnosu dobavnice dodajo samodejno ali jih vnesete ročno.
                </td>
              </tr>
            ) : (
              filtered.map((s) => {
                const st = statsByName.get(foldSearchText(s.name.trim()));
                return (
                  <tr key={s.id} className="hover:bg-[#F7F6F3]">
                    <td className="p-3">
                      <div className="font-semibold text-[#282824] flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#3D580B] shrink-0" />
                        {s.name}
                      </div>
                      {s.address && <div className="text-[12px] text-[#63635D]">{s.address}</div>}
                    </td>
                    <td className="p-3 font-mono text-[12px]">
                      <div>{s.taxId || '—'}</div>
                      {s.iban && <div className="text-[#63635D]">{s.iban}</div>}
                    </td>
                    <td className="p-3 text-[12px]">
                      <div>{s.phone || '—'}</div>
                      <div className="text-[#63635D]">{s.email || '—'}</div>
                    </td>
                    <td className="p-3 text-[12px] tabular-nums">
                      <span className="font-mono font-semibold">{s.defaultAccount}</span> · {s.paymentDays} {pluralDays(s.paymentDays)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {st ? (
                        <>
                          <div className="font-semibold">{formatCents(st.totalCents)}</div>
                          <div className="text-[11px] text-[#63635D]">
                            {st.count} dob. · zadnja {formatDateKeySl(st.lastDate)}
                          </div>
                        </>
                      ) : (
                        <span className="text-[#63635D]">—</span>
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openModal(s)}
                        className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-white hover:bg-[#EDF3E4] mr-1.5 inline-flex items-center gap-1 text-[12px]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Uredi
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s.id)}
                        className="h-[32px] px-2 rounded border border-[#DEDFD8] bg-white text-[#AD3030] hover:bg-[#FDECEC] inline-flex items-center"
                        aria-label={`Izbriši dobavitelja ${s.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        titleId="supplier-modal-title"
        maxWidthClass="max-w-lg"
      >
        <div className="p-6 flex flex-col gap-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="supplier-modal-title" className="text-[17px] font-bold text-[#282824]">
                {editing ? 'Uredi dobavitelja' : 'Nov dobavitelj'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Zapri okno"
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-medium">Naziv podjetja *</span>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-[38px] px-3 rounded border border-[#DEDFD8]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">Davčna številka</span>
                <input
                  value={formTaxId}
                  onChange={(e) => setFormTaxId(e.target.value)}
                  placeholder="SI12345678"
                  className="h-[38px] px-3 rounded border border-[#DEDFD8] font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">IBAN / TRR</span>
                <input
                  value={formIban}
                  onChange={(e) => setFormIban(e.target.value)}
                  placeholder="SI56 ..."
                  className="h-[38px] px-3 rounded border border-[#DEDFD8] font-mono"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-medium">Naslov</span>
                <input
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="h-[38px] px-3 rounded border border-[#DEDFD8]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">Telefon</span>
                <input
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="h-[38px] px-3 rounded border border-[#DEDFD8]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">E-pošta</span>
                <input
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="h-[38px] px-3 rounded border border-[#DEDFD8]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">Rok plačila (dni)</span>
                <input
                  type="number"
                  min={0}
                  value={formPayDays}
                  onChange={(e) => setFormPayDays(e.target.value)}
                  className="h-[38px] px-3 rounded border border-[#DEDFD8] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">Privzeti konto nabave</span>
                <select
                  value={formAccount}
                  onChange={(e) => setFormAccount(e.target.value)}
                  className="h-[38px] px-2 rounded border border-[#DEDFD8] bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-medium">Opombe</span>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="p-2.5 rounded border border-[#DEDFD8]"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-[38px] px-4 rounded border border-[#DEDFD8] text-[13px]"
              >
                Prekliči
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="h-[38px] px-5 rounded bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609]"
              >
                Shrani
              </button>
            </div>
        </div>
      </Modal>
    </div>
  );
}
