import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Download,
  FileSpreadsheet,
  ShieldCheck,
} from 'lucide-react';
import { DeliveryNote, MenuItem, Order, RestaurantSettings } from '../../types';
import { pluralDeliveryNotes, pluralInvoices } from '../../lib/plural';
import {
  ACCOUNTING_PRESET_LABELS,
  type AccountingPreset,
  exportFursArchiveXlsx,
  exportIssuedInvoicesForAccountingXlsx,
  exportReceivedDeliveriesForAccountingXlsx,
  filterDeliveriesForAccounting,
  filterOrdersForAccounting,
} from '../../lib/accountingExports';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  loadChartOfAccounts,
  loadItemAccountMap,
  saveItemAccountMap,
  suggestAccountForItem,
} from '../../lib/officeStore';
import { formatCents } from '../../lib/totals';
import { dateKey } from '../../lib/time';

interface AccountingExportsSectionProps {
  orders: Order[];
  deliveryNotes: DeliveryNote[];
  menuItems: MenuItem[];
  settings: RestaurantSettings;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function AccountingExportsSection({
  orders,
  deliveryNotes,
  menuItems,
  settings,
  onShowToast,
}: AccountingExportsSectionProps) {
  const today = dateKey(new Date());
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const [fromDate, setFromDate] = useState(firstOfMonth);
  const [toDate, setToDate] = useState(today);
  const [preset, setPreset] = useState<AccountingPreset>('vasco');
  const [showAccounts, setShowAccounts] = useState(false);
  const [itemAccounts, setItemAccounts] = useState<Record<string, string>>(() =>
    loadItemAccountMap()
  );
  const accounts = useMemo(() => loadChartOfAccounts(), []);
  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);

  const periodOrders = useMemo(
    () => filterOrdersForAccounting(orders, fromDate, toDate),
    [orders, fromDate, toDate]
  );
  const periodDeliveries = useMemo(
    () => filterDeliveriesForAccounting(deliveryNotes, fromDate, toDate),
    [deliveryNotes, fromDate, toDate]
  );

  const issuedTotalCents = useMemo(
    () => periodOrders.reduce((s, o) => s + (o.totalDueCents || 0), 0),
    [periodOrders]
  );
  const receivedTotalCents = useMemo(
    () => periodDeliveries.reduce((s, d) => s + (d.totalCostCents || 0), 0),
    [periodDeliveries]
  );

  const trackedDeliveryItems = useMemo(() => {
    const ids = new Set<string>();
    for (const d of deliveryNotes) {
      for (const l of d.lines) ids.add(l.menuItemId);
    }
    return menuItems.filter((m) => ids.has(m.id) || m.trackStock);
  }, [deliveryNotes, menuItems]);

  const missingExplicitCount = useMemo(
    () => trackedDeliveryItems.filter((m) => !itemAccounts[m.id]).length,
    [trackedDeliveryItems, itemAccounts]
  );

  const updateItemAccount = (itemId: string, code: string) => {
    const next = { ...itemAccounts, [itemId]: code };
    setItemAccounts(next);
    saveItemAccountMap(next);
  };

  return (
    <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DEDFD8]">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-[#3D580B]" />
          <h2 className="text-[17px] font-bold text-[#282824]">
            Izvozi za FURS in računovodstvo (kontni plan)
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowAccounts((v) => !v)}
          className="h-[34px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5"
        >
          <BookOpen className="w-3.5 h-3.5 text-[#3D580B]" />
          {showAccounts ? 'Skrij kontni plan' : 'Kontni plan artiklov'}
        </button>
      </div>

      {/* Period + preset selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
        <label className="flex flex-col gap-1">
          <span className="font-medium text-[#63635D]">Od datuma</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium text-[#63635D]">Do datuma</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium text-[#63635D]">Računovodski program</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as AccountingPreset)}
            className="h-[38px] px-3 rounded border border-[#DEDFD8] bg-white"
          >
            {(Object.keys(ACCOUNTING_PRESET_LABELS) as AccountingPreset[]).map((k) => (
              <option key={k} value={k}>
                {ACCOUNTING_PRESET_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {invalidRange && (
        <p role="alert" className="-mt-2 text-[12px] font-medium text-[#AD3030]">
          Začetni datum ne sme biti po končnem datumu.
        </p>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D]">
            Izdani računi v obdobju
          </div>
          <div className="text-[18px] font-bold text-[#282824] tabular-nums mt-0.5">
            {periodOrders.length} · {formatCents(issuedTotalCents)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D]">
            Prejete dobavnice / nabava
          </div>
          <div className="text-[18px] font-bold text-[#282824] tabular-nums mt-0.5">
            {periodDeliveries.length} · {formatCents(receivedTotalCents)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#63635D]">
            Konti nabavnih artiklov
          </div>
          <div className="text-[14px] font-semibold text-[#282824] mt-1 flex items-center gap-1.5">
            {missingExplicitCount > 0 ? (
              <>
                <AlertTriangle className="w-4 h-4 text-[#825400]" />
                <span>
                  {missingExplicitCount}{' '}
                  {(() => {
                    const m = Math.abs(Math.trunc(missingExplicitCount)) % 100;
                    if (m === 2) return 'uporabljata';
                    if (m === 3 || m === 4) return 'uporabljajo';
                    return 'uporablja';
                  })()}{' '}
                  privzeti konto
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#256044]" />
                <span>Vsi konti potrjeni</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={invalidRange}
          onClick={() => {
            const count = exportFursArchiveXlsx(orders, settings, fromDate, toDate);
            onShowToast(`Izvoz za FURS pripravljen (${count} ${pluralInvoices(count)}).`, 'success');
          }}
          className="h-[40px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" />
          Izvoz za FURS (.xlsx)
        </button>
        <button
          type="button"
          disabled={invalidRange}
          onClick={() => {
            const count = exportIssuedInvoicesForAccountingXlsx(orders, preset, fromDate, toDate);
            onShowToast(
              `Izdani računi (${ACCOUNTING_PRESET_LABELS[preset]}) izvoženi (${count} ${pluralInvoices(count)}).`,
              'success'
            );
          }}
          className="h-[40px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-semibold hover:bg-[#F7F6F3] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          <Download className="w-4 h-4 text-[#3D580B]" />
          Izdani računi + temeljnica (.xlsx)
        </button>
        <button
          type="button"
          disabled={invalidRange}
          onClick={() => {
            const count = exportReceivedDeliveriesForAccountingXlsx(
              deliveryNotes,
              menuItems,
              itemAccounts,
              preset,
              fromDate,
              toDate
            );
            onShowToast(
              `Prejete prevzemnice (${ACCOUNTING_PRESET_LABELS[preset]}) izvožene (${count} ${pluralDeliveryNotes(count)}).`,
              'success'
            );
          }}
          className="h-[40px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[13px] font-semibold hover:bg-[#F7F6F3] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          <Download className="w-4 h-4 text-[#3D580B]" />
          Prejeti računi / prevzemnice (.xlsx)
        </button>
      </div>

      {/* Kontni plan mapping panel */}
      {showAccounts && (
        <div className="pt-3 border-t border-[#DEDFD8] space-y-3">
          <div className="text-[12px] text-[#63635D]">
            Določite nabavni konto po artiklu (privzeto: 4010 za pijačo, 4000 za hrano). Ta se uporabi pri izvozu temeljnice za računovodstvo.
          </div>
          <div className="max-h-72 overflow-y-auto border border-[#DEDFD8] rounded-lg">
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="sticky top-0 bg-[#F7F6F3] border-b border-[#DEDFD8] text-[11px] uppercase tracking-wider text-[#63635D]">
                <tr>
                  <th className="p-2.5">Artikel</th>
                  <th className="p-2.5">Kategorija</th>
                  <th className="p-2.5 w-[260px]">Konto nabave</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {trackedDeliveryItems.map((m) => {
                  const val = itemAccounts[m.id] || suggestAccountForItem(m);
                  const isExplicit = Boolean(itemAccounts[m.id]);
                  return (
                    <tr key={m.id} className="hover:bg-[#F7F6F3]">
                      <td className="p-2.5 font-medium text-[#282824]">
                        {m.name}
                        {!isExplicit && (
                          <span className="ml-2 text-[11px] text-[#825400]">· privzeto</span>
                        )}
                      </td>
                      <td className="p-2.5 text-[#63635D]">{m.category}</td>
                      <td className="p-2.5">
                        <select
                          value={val}
                          onChange={(e) => updateItemAccount(m.id, e.target.value)}
                          className="h-[32px] px-2 w-full rounded border border-[#DEDFD8] bg-white text-[12px]"
                        >
                          {(accounts.length > 0 ? accounts : DEFAULT_CHART_OF_ACCOUNTS).map((a) => (
                            <option key={a.code} value={a.code}>
                              {a.code} — {a.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
