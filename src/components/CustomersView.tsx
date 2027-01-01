import { useEffect, useState, useMemo } from 'react';
import { Customer, DeliveryNote, Order } from '../types';
import { formatCents, formatDateTime } from '../storage';
import { SuppliersTab } from './office/SuppliersTab';
import { CustomerEInvoicePanel } from './office/CustomerEInvoicePanel';
import { validateCustomerDraft } from '../lib/customerValidation';
import { matchesFoldedSearch } from '../lib/search';
import { 
  Search, 
  Plus, 
  User, 
  Phone, 
  Mail, 
  Calendar, 
  DollarSign, 
  ShoppingBag, 
  FileText, 
  Pencil, 
  ExternalLink,
  ChevronRight
} from 'lucide-react';

interface CustomersViewProps {
  customers: Customer[];
  orders: Order[];
  deliveryNotes?: DeliveryNote[];
  onSaveCustomer: (customer: Customer) => void;
  onStartOrderForCustomer: (customer: Customer) => void;
  onViewOrderDetail: (order: Order) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function CustomersView({
  customers,
  orders,
  deliveryNotes = [],
  onSaveCustomer,
  onStartOrderForCustomer,
  onViewOrderDetail,
  onShowToast,
}: CustomersViewProps) {
  const [partnerTab, setPartnerTab] = useState<'customers' | 'suppliers'>('customers');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customers.length > 0 ? customers[0].id : ''
  );

  // Customer Edit/Add Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  // Selected customer
  const selectedCustomer = useMemo(() => {
    return customers.find((c) => c.id === selectedCustomerId) || customers[0] || null;
  }, [customers, selectedCustomerId]);

  // Customer orders
  const customerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders
      .filter((o) => o.customerId === selectedCustomer.id)
      .sort((a, b) => {
        const tb = Date.parse(b.openedAt);
        const ta = Date.parse(a.openedAt);
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });
  }, [orders, selectedCustomer]);

  // Filtered customer directory
  const filteredCustomers = useMemo(() => {
    if (!searchQuery.trim()) return customers;
    return customers.filter((c) =>
      matchesFoldedSearch(searchQuery, c.name, c.phone, c.email, c.serviceNotes)
    );
  }, [customers, searchQuery]);

  // Open modal
    const handleOpenModal = (c?: Customer) => {
      if (c) {
        setEditingCustomer(c);
        setFormName(c.name);
        setFormPhone(c.phone);
        setFormEmail(c.email);
        setFormNotes(c.serviceNotes);
      } else {
        setEditingCustomer(null);
        setFormName('');
        setFormPhone('');
        setFormEmail('');
        setFormNotes('');
      }
      setFormError('');
      setIsModalOpen(true);
    };

    // Save Customer
    const handleSave = () => {
      setFormError('');
      if (!formName.trim()) {
        setFormError('Ime stranke je obvezno.');
        return;
      }
      const email = formEmail.trim();
            const check = validateCustomerDraft(
              { name: formName, phone: formPhone, email, editingId: editingCustomer?.id },
              customers
            );
            if (!check.ok) {
              setFormError(check.error ?? 'Stranka ni veljavna.');
              return;
            }

            const now = new Date().toISOString();
            const customerToSave: Customer = {
      id: editingCustomer ? editingCustomer.id : `cust-${Date.now()}`,
      name: formName.trim(),
      phone: formPhone.trim(),
      email: formEmail.trim(),
      serviceNotes: formNotes.trim(),
      orderCount: editingCustomer ? (editingCustomer.orderCount ?? editingCustomer.totalOrdersCount ?? 0) : 0,
      totalOrdersCount: editingCustomer ? (editingCustomer.totalOrdersCount ?? editingCustomer.orderCount ?? 0) : 0,
      netPaidCents: editingCustomer ? (editingCustomer.netPaidCents ?? editingCustomer.totalSpendCents ?? 0) : 0,
      totalSpendCents: editingCustomer ? (editingCustomer.totalSpendCents ?? editingCustomer.netPaidCents ?? 0) : 0,
      lastVisit: editingCustomer ? (editingCustomer.lastVisit ?? editingCustomer.lastVisitAt ?? null) : null,
      lastVisitAt: editingCustomer ? (editingCustomer.lastVisitAt ?? editingCustomer.lastVisit ?? null) : null,
      createdAt: editingCustomer?.createdAt || now,
    };

    onSaveCustomer(customerToSave);
    setSelectedCustomerId(customerToSave.id);
    setIsModalOpen(false);
    onShowToast(`Stranka ${customerToSave.name} shranjena`, 'success');
  };

  // Quick save for service notes in profile panel
  const handleUpdateServiceNotes = (notes: string) => {
    if (!selectedCustomer) return;
    const updated: Customer = {
      ...selectedCustomer,
      serviceNotes: notes,
    };
    onSaveCustomer(updated);
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3 pb-4 border-b border-[#DEDFD8]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#282824] leading-tight">
            {partnerTab === 'customers' ? 'Stranke' : 'Dobavitelji'}
          </h1>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            {partnerTab === 'customers'
              ? 'Imenik strank, preference, alergeni in zgodovina obiskov'
              : 'Šifrant dobaviteljev, DŠ, IBAN, rok plačila in nabavni konto'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F3] border border-[#DEDFD8] rounded-lg">
            <button
              type="button"
              aria-pressed={partnerTab === 'customers'}
              onClick={() => setPartnerTab('customers')}
              className={`h-[34px] px-3 text-[13px] font-semibold rounded-md transition-colors ${
                partnerTab === 'customers'
                  ? 'bg-white text-[#282824] shadow-sm'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Stranke
            </button>
            <button
              type="button"
              aria-pressed={partnerTab === 'suppliers'}
              onClick={() => setPartnerTab('suppliers')}
              className={`h-[34px] px-3 text-[13px] font-semibold rounded-md transition-colors ${
                partnerTab === 'suppliers'
                  ? 'bg-white text-[#282824] shadow-sm'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              Dobavitelji
            </button>
          </div>

          {partnerTab === 'customers' && (
            <button
              onClick={() => handleOpenModal()}
              className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Dodaj stranko
            </button>
          )}
        </div>
      </div>

      {partnerTab === 'suppliers' ? (
        <div className="my-4">
          <SuppliersTab deliveryNotes={deliveryNotes} onShowToast={onShowToast} />
        </div>
      ) : (
      /* Two-Column Layout */
      <div className="flex flex-col md:flex-row gap-6 my-4 flex-1 overflow-hidden">
        {/* Left Column: Customer Directory (320px) */}
        <div className="w-full md:w-[320px] flex flex-col gap-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Išči ime, telefon, e-pošto..."
              aria-label="Išči stranko"
              className="h-[44px] pl-9 pr-3 w-full rounded-lg border border-[#DEDFD8] bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
            />
          </div>

          <div className="flex-1 overflow-y-auto bg-white rounded-lg border border-[#DEDFD8] divide-y divide-[#DEDFD8]">
            {filteredCustomers.length === 0 ? (
              <div className="p-6 text-center text-[#63635D] text-[13px]">
                Ni najdenih strank.
              </div>
            ) : (
              filteredCustomers.map((c) => {
                const isSelected = selectedCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`w-full p-3 text-left flex items-start justify-between transition-colors ${
                      isSelected
                        ? 'bg-[#EDF3E4] border-l-4 border-[#3D580B]'
                        : 'hover:bg-[#F7F6F3]'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-[14px] text-[#282824] block">
                        {c.name}
                      </span>
                      <span className="text-[12px] text-[#63635D] block">
                        {c.phone || c.email}
                      </span>
                      {c.serviceNotes && (
                        <span className="text-[11px] text-[#825400] italic line-clamp-1 mt-0.5">
                          "{c.serviceNotes}"
                        </span>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#63635D] mt-1 shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Customer Profile & Order History */}
        {selectedCustomer ? (
          <div className="flex-1 bg-white rounded-lg border border-[#DEDFD8] p-6 overflow-y-auto flex flex-col gap-6">
            {/* Profile Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#DEDFD8]">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-[22px] font-bold text-[#282824]">
                    {selectedCustomer.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleOpenModal(selectedCustomer)}
                    className="p-1 rounded text-[#63635D] hover:text-[#282824] hover:bg-[#F7F6F3]"
                    title="Uredi profil"
                    aria-label="Uredi profil stranke"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#63635D] mt-1">
                  {selectedCustomer.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {selectedCustomer.phone}
                    </span>
                  )}
                  {selectedCustomer.email && (
                    <span className="flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" />
                      {selectedCustomer.email}
                    </span>
                  )}
                </div>
              </div>

              {/* Start Order for Customer Button */}
              <button
                onClick={() => onStartOrderForCustomer(selectedCustomer)}
                className="h-[40px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                Odpri naročilo za stranko
              </button>
            </div>

            {/* Metrics Strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                  Skupna poraba
                </span>
                <span className="text-[20px] font-bold text-[#282824] tabular-nums">
                  {formatCents(selectedCustomer.netPaidCents ?? selectedCustomer.totalSpendCents ?? 0)}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                  Obiski / Naročila
                </span>
                <span className="text-[20px] font-bold text-[#282824] tabular-nums">
                  {selectedCustomer.orderCount ?? selectedCustomer.totalOrdersCount ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D] block">
                  Zadnji obisk
                </span>
                <span className="text-[14px] font-semibold text-[#282824] mt-1 block">
                  {selectedCustomer.lastVisit || selectedCustomer.lastVisitAt
                    ? formatDateTime((selectedCustomer.lastVisit || selectedCustomer.lastVisitAt)!)
                    : 'Še ni obiskal/a'}
                </span>
              </div>
            </div>

            {/* Service Notes Field (Distinct, auto-saved, preferences & allergens) */}
            <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#FFF2D1]/40 border border-[#825400]/20">
              <label htmlFor="customer-service-notes" className="text-[13px] font-bold text-[#825400] flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                Opombe strežbe (preference, alergije, miza)
              </label>
              <textarea
                id="customer-service-notes"
                rows={2}
                value={selectedCustomer.serviceNotes}
                onChange={(e) => handleUpdateServiceNotes(e.target.value)}
                placeholder="npr. alergija na oreščke, najraje miza v kotu na terasi, gazirana voda ob prihodu"
                className="p-2.5 rounded border border-[#DEDFD8] bg-white text-[13px] text-[#282824] focus:ring-1 focus:ring-[#3D580B]"
              />
              <span className="text-[11px] text-[#63635D]">
                Te opombe se ohranijo pri vseh obiskih in se prikažejo ob povezavi stranke z naročilom.
              </span>
            </div>

            <CustomerEInvoicePanel
              customerId={selectedCustomer.id}
              customerName={selectedCustomer.name}
              onShowToast={onShowToast}
            />

            {/* Order History */}
            <div className="flex flex-col gap-3">
              <h3 className="font-bold text-[16px] text-[#282824]">
                Zgodovina naročil ({customerOrders.length})
              </h3>

              {customerOrders.length === 0 ? (
                <div className="p-6 text-center text-[#63635D] border border-dashed border-[#DEDFD8] rounded-lg text-[13px]">
                  Za to stranko še ni zabeleženih naročil.
                </div>
              ) : (
                <div className="border border-[#DEDFD8] rounded-lg divide-y divide-[#DEDFD8]">
                  {customerOrders.map((ord) => {
                    const itemsSummary = ord.lines
                      .filter((l) => !l.voided)
                      .map((l) => `${l.quantity}x ${l.nameSnapshot}`)
                      .join(', ');

                    return (
                      <div
                        key={ord.id}
                        className="p-3.5 flex items-center justify-between hover:bg-[#F7F6F3] transition-colors"
                      >
                        <div className="flex-1 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[14px] text-[#282824]">
                              {ord.orderNumber}
                            </span>
                            <span className="text-[12px] text-[#63635D]">
                              • {formatDateTime(ord.openedAt)}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F7F6F3] text-[#63635D] border border-[#DEDFD8]">
                              {ord.type === 'dine_in' ? `Miza ${ord.tableNumber}` : 'Za s seboj'}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#63635D] mt-1 line-clamp-1">
                            {itemsSummary || 'Brez artiklov'}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-bold text-[15px] tabular-nums text-[#282824]">
                            {formatCents(ord.totalDueCents)}
                          </span>
                          <button
                            onClick={() => onViewOrderDetail(ord)}
                            className="h-[32px] px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Podrobnosti
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 p-12 text-center text-[#63635D] bg-white rounded-lg border border-[#DEDFD8]">
            Izberite stranko iz imenika za ogled podrobnosti.
          </div>
        )}
      </div>
      )}

      {/* Customer Create/Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-modal-title"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 id="customer-modal-title" className="font-semibold text-[17px] text-[#282824]">
                {editingCustomer ? 'Uredi stranko' : 'Nova stranka'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
                aria-label="Zapri okno"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label htmlFor="customer-form-name" className="font-medium text-[#282824] block mb-1">
                  Ime in priimek *
                </label>
                <input
                  id="customer-form-name"
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="npr. Maja Horvat"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="customer-form-phone" className="font-medium text-[#282824] block mb-1">
                  Telefonska številka
                </label>
                <input
                  id="customer-form-phone"
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="npr. 041 342 198"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="customer-form-email" className="font-medium text-[#282824] block mb-1">
                  E-poštni naslov
                </label>
                <input
                  id="customer-form-email"
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="npr. maja@primer.si"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="customer-form-notes" className="font-medium text-[#282824] block mb-1">
                  Opombe strežbe / Preference / Alergije
                </label>
                <textarea
                  id="customer-form-notes"
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="npr. alergija na pinjole, najraje miza 4"
                  className="p-2.5 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
                          {formError && (
                            <div className="mr-auto text-[12px] text-[#AD3030]" role="alert">
                              {formError}
                            </div>
                          )}
                          <button
                onClick={() => setIsModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleSave}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Shrani stranko
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
