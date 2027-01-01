import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  PackageMinus,
  Plus,
  Printer,
  Scale,
  Trash2,
} from 'lucide-react';
import { MenuItem, StockChange } from '../../types';
import { formatStockQty, roundStockQty } from '../../lib/stock';
import { formatCents, parseDecimalSl } from '../../lib/totals';
import { pluralArticles } from '../../lib/plural';
import { dateKey, formatDateKeySl } from '../../lib/time';
import { nextAnnualDocNumber } from '../../lib/receiptNumber';
import {
  InventorySheet,
  InventorySheetLine,
  WRITE_OFF_REASON_LABELS,
  WriteOffDocument,
  WriteOffLine,
  WriteOffReason,
  loadInventorySheets,
  loadWriteOffs,
  saveInventorySheets,
  saveWriteOffs,
} from '../../lib/officeStore';

interface OfficeStockSectionProps {
  scope: 'drinks' | 'food' | 'all';
  scopedItems: MenuItem[];
  lastCostByItemId: Map<string, number>;
  onApplyStockChanges: (changes: StockChange[]) => void;
  onShowToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const SCOPE_LABELS: Record<'drinks' | 'food' | 'all', string> = {
  drinks: 'Pijača (Šank)',
  food: 'Hrana (Kuhinja)',
  all: 'Vse skupaj',
};

export function OfficeStockSection({
  scope,
  scopedItems,
  lastCostByItemId,
  onApplyStockChanges,
  onShowToast,
}: OfficeStockSectionProps) {
  const [subTab, setSubTab] = useState<'writeoffs' | 'sheets'>('writeoffs');

  // === SAMOSTOJNI ODPIS BLAGA ===
  const [writeOffs, setWriteOffs] = useState<WriteOffDocument[]>(() => loadWriteOffs());
  const [showNewWo, setShowNewWo] = useState(false);
  const [woReason, setWoReason] = useState<WriteOffReason>('kalo');
  const [woDate, setWoDate] = useState(() => dateKey(new Date()));
  const [woNote, setWoNote] = useState('');
  const [woLines, setWoLines] = useState<WriteOffLine[]>([]);
  const [pickItemId, setPickItemId] = useState('');
  const [pickQty, setPickQty] = useState('1');

  const trackedScopedItems = useMemo(
    () => scopedItems.filter((m) => !m.archived && m.trackStock),
    [scopedItems]
  );

  const persistWriteOffs = (next: WriteOffDocument[]) => {
    setWriteOffs(next);
    saveWriteOffs(next);
  };

  const addWriteOffLine = () => {
    const item = trackedScopedItems.find((i) => i.id === pickItemId);
    const parsedQty = parseDecimalSl(pickQty);
    const qty = Number.isFinite(parsedQty) ? roundStockQty(parsedQty) : 0;
    if (!item || qty <= 0) {
      onShowToast('Izberite artikel in vnesite pozitivno količino.', 'error');
      return;
    }
    const unitCostCents = lastCostByItemId.get(item.id) ?? 0;
    const totalCostCents = Math.round(unitCostCents * qty);
    setWoLines((prev) => [
      ...prev,
      {
        menuItemId: item.id,
        itemName: item.name,
        qty,
        unit: item.stockUnit || 'kos',
        unitCostCents,
        totalCostCents,
      },
    ]);
    setPickItemId('');
    setPickQty('1');
  };

  const submitWriteOff = () => {
    if (woLines.length === 0) {
      onShowToast('Dodajte vsaj eno postavko odpisa.', 'error');
      return;
    }
    const docNumber = nextAnnualDocNumber(
      'ODP',
      new Date().getFullYear(),
      writeOffs.map((w) => w.docNumber)
    );
    const totalCostCents = woLines.reduce((s, l) => s + l.totalCostCents, 0);
    const doc: WriteOffDocument = {
      id: `wo-${Date.now()}`,
      docNumber,
      date: woDate,
      reason: woReason,
      operatorName: 'Pisarna',
      note: woNote.trim(),
      lines: woLines,
      totalCostCents,
      createdAt: new Date().toISOString(),
    };

    const changes: StockChange[] = woLines.map((l) => ({
      menuItemId: l.menuItemId,
      change: -l.qty,
      reason: 'waste',
      note: `Odpis ${docNumber} (${WRITE_OFF_REASON_LABELS[woReason]})${woNote.trim() ? ` — ${woNote.trim()}` : ''}`,
    }));
    onApplyStockChanges(changes);
    persistWriteOffs([doc, ...writeOffs]);

    setWoLines([]);
    setWoNote('');
    setShowNewWo(false);
    onShowToast(`Odpis ${docNumber} shranjen in odštet iz zaloge.`, 'success');
  };

  const totalWriteOffCost = useMemo(
    () => writeOffs.reduce((s, w) => s + w.totalCostCents, 0),
    [writeOffs]
  );

  // === INVENTURNI LISTI & TEHTANJE ===
  const [sheets, setSheets] = useState<InventorySheet[]>(() => loadInventorySheets());
  const [activeSheetId, setActiveSheetId] = useState<string | null>(null);
  const [tareHelperLineIdx, setTareHelperLineIdx] = useState<number | null>(null);

  const persistSheets = (next: InventorySheet[]) => {
    setSheets(next);
    saveInventorySheets(next);
  };

  const createDraftSheet = () => {
    if (trackedScopedItems.length === 0) {
      onShowToast('V tem obsegu ni sledenih artiklov za inventurni list.', 'warning');
      return;
    }
    const sheetNumber = nextAnnualDocNumber(
      'INV',
      new Date().getFullYear(),
      sheets.map((s) => s.sheetNumber)
    );
    const lines: InventorySheetLine[] = trackedScopedItems.map((m) => ({
      menuItemId: m.id,
      itemName: m.name,
      code: m.code || '',
      unit: m.stockUnit || 'kos',
      theoreticalQty: roundStockQty(m.stockOnHand),
      countedQty: null,
      unitCostCents: lastCostByItemId.get(m.id) ?? 0,
      tareGrams: 480,
      grossGrams: undefined,
      specificGravity: 0.98,
    }));
    const sheet: InventorySheet = {
      id: `inv-${Date.now()}`,
      sheetNumber,
      date: dateKey(new Date()),
      scope,
      status: 'draft',
      operatorName: 'Pisarna',
      note: '',
      lines,
      createdAt: new Date().toISOString(),
    };
    persistSheets([sheet, ...sheets]);
    setActiveSheetId(sheet.id);
    onShowToast(`Ustvarjen inventurni list ${sheetNumber} (${lines.length} ${pluralArticles(lines.length)}).`, 'success');
  };

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) ?? null,
    [sheets, activeSheetId]
  );

  const updateSheetLine = (sheetId: string, idx: number, patch: Partial<InventorySheetLine>) => {
    const next = sheets.map((s) => {
      if (s.id !== sheetId) return s;
      const nextLines = s.lines.map((l, i) => (i === idx ? { ...l, ...patch } : l));
      return { ...s, lines: nextLines };
    });
    persistSheets(next);
  };

  const applyTareCalculation = (sheetId: string, idx: number, line: InventorySheetLine) => {
    const gross = line.grossGrams ?? 0;
    const tare = line.tareGrams ?? 0;
    const sg = line.specificGravity && line.specificGravity > 0 ? line.specificGravity : 1;
    if (!Number.isFinite(gross) || !Number.isFinite(tare) || gross <= tare) {
      onShowToast('Bruto teža mora biti večja od tare steklenice.', 'error');
      return;
    }
    const netGrams = gross - tare;
    const liters = roundStockQty(netGrams / (sg * 1000));
    updateSheetLine(sheetId, idx, { countedQty: liters });
    setTareHelperLineIdx(null);
    onShowToast(
      `Izračunana tekočina: ${formatStockQty(liters, 'L')} (neto ${formatStockQty(roundStockQty(netGrams), 'g')}).`,
      'info'
    );
  };

  const postSheetDifferences = (sheet: InventorySheet) => {
    const countedLines = sheet.lines.filter((l) => l.countedQty !== null);
    if (countedLines.length === 0) {
      onShowToast('Vnesite dejansko stanje vsaj pri enem artiklu.', 'warning');
      return;
    }
    const changes: StockChange[] = countedLines.map((l) => ({
      menuItemId: l.menuItemId,
      setTo: Math.max(0, roundStockQty(l.countedQty as number)),
      reason: 'count',
      note: `Inventurni list ${sheet.sheetNumber} (teoretično ${formatStockQty(l.theoreticalQty, l.unit)} → dejansko ${formatStockQty(l.countedQty as number, l.unit)})`,
    }));
    onApplyStockChanges(changes);
    const postedAt = new Date().toISOString();
    persistSheets(
      sheets.map((s) => (s.id === sheet.id ? { ...s, status: 'posted', postedAt } : s))
    );
    onShowToast(
      `Inventurni list ${sheet.sheetNumber} razknjižen (${changes.length} ${pluralArticles(changes.length)}).`,
      'success'
    );
  };

  const activeSheetStats = useMemo(() => {
    if (!activeSheet) return { counted: 0, diffCents: 0 };
    let counted = 0;
    let diffCents = 0;
    for (const l of activeSheet.lines) {
      if (l.countedQty === null) continue;
      counted++;
      const diffQty = roundStockQty(l.countedQty - l.theoreticalQty);
      diffCents += Math.round(diffQty * l.unitCostCents);
    }
    return { counted, diffCents };
  }, [activeSheet]);

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#EAE9E3] rounded-lg gap-1">
          <button
            type="button"
            aria-pressed={subTab === 'writeoffs'}
            onClick={() => setSubTab('writeoffs')}
            className={`h-9 px-3.5 rounded-md text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
              subTab === 'writeoffs' ? 'bg-white text-[#282824]' : 'text-[#63635D] hover:text-[#282824]'
            }`}
          >
            <PackageMinus className="w-4 h-4" />
            Odpisi blaga ({writeOffs.length})
          </button>
          <button
            type="button"
            aria-pressed={subTab === 'sheets'}
            onClick={() => setSubTab('sheets')}
            className={`h-9 px-3.5 rounded-md text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
              subTab === 'sheets' ? 'bg-white text-[#282824]' : 'text-[#63635D] hover:text-[#282824]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Inventurni listi & tehtanje ({sheets.length})
          </button>
        </div>

        {subTab === 'writeoffs' ? (
          <button
            type="button"
            onClick={() => setShowNewWo((v) => !v)}
            className="h-10 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Nov odpis blaga
          </button>
        ) : (
          <button
            type="button"
            onClick={createDraftSheet}
            className="h-10 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Nov inventurni list ({SCOPE_LABELS[scope]})
          </button>
        )}
      </div>

      {/* ================= SUBTAB 1: ODPISI BLAGA ================= */}
      {subTab === 'writeoffs' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-[10px] bg-white border border-[#DEDFD8]">
              <div className="text-[12px] text-[#63635D]">Evidentirani odpisi</div>
              <div className="text-[22px] font-bold text-[#282824] tabular-nums mt-0.5">
                {writeOffs.length}
              </div>
            </div>
            <div className="p-4 rounded-[10px] bg-white border border-[#DEDFD8]">
              <div className="text-[12px] text-[#63635D]">Ocenjena vrednost odpisa (nabavna)</div>
              <div className="text-[22px] font-bold text-[#AD3030] tabular-nums mt-0.5">
                {formatCents(totalWriteOffCost)}
              </div>
            </div>
          </div>

          {showNewWo && (
            <div className="p-5 rounded-[10px] bg-white border border-[#DEDFD8] space-y-4 text-[13px]">
              <div className="font-semibold text-[15px] text-[#282824]">
                Nov zapisnik o odpisu blaga
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#63635D]">Razlog odpisa</span>
                  <select
                    value={woReason}
                    onChange={(e) => setWoReason(e.target.value as WriteOffReason)}
                    className="h-10 px-3 rounded-md border border-[#DEDFD8] bg-white"
                  >
                    {(Object.keys(WRITE_OFF_REASON_LABELS) as WriteOffReason[]).map((k) => (
                      <option key={k} value={k}>
                        {WRITE_OFF_REASON_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#63635D]">Datum</span>
                  <input
                    type="date"
                    value={woDate}
                    onChange={(e) => setWoDate(e.target.value)}
                    className="h-10 px-3 rounded-md border border-[#DEDFD8]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#63635D]">Opomba / obrazložitev</span>
                  <input
                    type="text"
                    value={woNote}
                    onChange={(e) => setWoNote(e.target.value)}
                    placeholder="npr. razbita steklenica na terasi"
                    className="h-10 px-3 rounded-md border border-[#DEDFD8]"
                  />
                </label>
              </div>

              <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex flex-wrap items-center gap-2">
                <select
                  value={pickItemId}
                  onChange={(e) => setPickItemId(e.target.value)}
                  aria-label="Izberi sleden artikel za odpis"
                  className="h-9 px-3 rounded border border-[#DEDFD8] bg-white flex-1 min-w-[220px]"
                >
                  <option value="">Izberite sleden artikel ({SCOPE_LABELS[scope]})…</option>
                  {trackedScopedItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (zaloga: {formatStockQty(m.stockOnHand, m.stockUnit)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={pickQty}
                  onChange={(e) => setPickQty(e.target.value)}
                  placeholder="Količina"
                  aria-label="Količina odpisa"
                  className="h-9 w-24 px-2 rounded border border-[#DEDFD8] bg-white tabular-nums text-right"
                />
                <button
                  type="button"
                  onClick={addWriteOffLine}
                  className="h-9 px-3.5 rounded bg-[#282824] text-white font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Dodaj
                </button>
              </div>

              {woLines.length > 0 && (
                <div className="border border-[#DEDFD8] rounded-lg divide-y divide-[#DEDFD8]">
                  {woLines.map((l, idx) => (
                    <div key={`${l.menuItemId}-${idx}`} className="p-2.5 px-3 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#282824]">{l.itemName}</span>
                        <span className="text-[#63635D] ml-2 tabular-nums">
                          {formatStockQty(l.qty, l.unit)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums font-semibold text-[#AD3030]">
                          {l.totalCostCents > 0 ? formatCents(l.totalCostCents) : '—'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setWoLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#AD3030] p-1 hover:bg-[#FDECEC] rounded"
                          aria-label={`Odstrani postavko ${l.itemName}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewWo(false)}
                  className="h-10 px-4 rounded-lg border border-[#DEDFD8] bg-white font-medium"
                >
                  Prekliči
                </button>
                <button
                  type="button"
                  onClick={submitWriteOff}
                  className="h-10 px-5 rounded-lg bg-[#3D580B] text-white font-semibold hover:bg-[#314609]"
                >
                  Potrdi in odštej iz zaloge
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-x-auto">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                  <th className="py-2.5 px-4">Št. dokumenta</th>
                  <th className="py-2.5 px-3">Datum</th>
                  <th className="py-2.5 px-3">Razlog</th>
                  <th className="py-2.5 px-3">Postavke</th>
                  <th className="py-2.5 px-3 text-right">Nabavna vrednost</th>
                  <th className="py-2.5 px-4 text-right">Dejanja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {writeOffs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#63635D]">
                      Ni še evidentiranih samostojnih odpisov blaga.
                    </td>
                  </tr>
                ) : (
                  writeOffs.map((w) => (
                    <tr key={w.id} className="hover:bg-[#F7F6F3]/60">
                      <td className="py-2.5 px-4 font-mono font-semibold">{w.docNumber}</td>
                      <td className="py-2.5 px-3 tabular-nums">{formatDateKeySl(w.date)}</td>
                      <td className="py-2.5 px-3">{WRITE_OFF_REASON_LABELS[w.reason]}</td>
                      <td className="py-2.5 px-3 text-[#63635D]">
                        {w.lines.map((l) => `${l.itemName} (${formatStockQty(l.qty, l.unit)})`).join(', ')}
                        {w.note && <div className="text-[11px] italic mt-0.5">{w.note}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#AD3030]">
                        {w.totalCostCents > 0 ? formatCents(w.totalCostCents) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => persistWriteOffs(writeOffs.filter((x) => x.id !== w.id))}
                          className="p-1.5 rounded border border-[#DEDFD8] bg-white text-[#AD3030] hover:bg-[#FDECEC]"
                          aria-label={`Izbriši zapis odpisa ${w.docNumber}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= SUBTAB 2: INVENTURNI LISTI & TEHTANJE ================= */}
      {subTab === 'sheets' && (
        <div className="space-y-4">
          {!activeSheet ? (
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                    <th className="py-2.5 px-4">Št. lista</th>
                    <th className="py-2.5 px-3">Datum</th>
                    <th className="py-2.5 px-3">Obseg</th>
                    <th className="py-2.5 px-3 text-right">Artikli</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Dejanja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8]">
                  {sheets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#63635D]">
                        Ni še inventurnih listov. Kliknite »Nov inventurni list« za popis zaloge in tehtanje steklenic.
                      </td>
                    </tr>
                  ) : (
                    sheets.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F7F6F3]/60">
                        <td className="py-2.5 px-4 font-mono font-semibold">{s.sheetNumber}</td>
                        <td className="py-2.5 px-3 tabular-nums">{formatDateKeySl(s.date)}</td>
                        <td className="py-2.5 px-3">{SCOPE_LABELS[s.scope]}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{s.lines.length}</td>
                        <td className="py-2.5 px-3">
                          {s.status === 'posted' ? (
                            <span className="text-[#256044] font-semibold">Razknjiženo</span>
                          ) : (
                            <span className="text-[#825400] font-semibold">Osnutek</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setActiveSheetId(s.id)}
                            className="h-8 px-3 rounded border border-[#DEDFD8] bg-white text-[12px] font-semibold hover:bg-[#F7F6F3] mr-1.5"
                          >
                            {s.status === 'posted' ? 'Ogled' : 'Odpri popis'}
                          </button>
                          <button
                            type="button"
                            onClick={() => persistSheets(sheets.filter((x) => x.id !== s.id))}
                            className="h-8 px-2 rounded border border-[#DEDFD8] bg-white text-[#AD3030] hover:bg-[#FDECEC]"
                            aria-label={`Izbriši inventurni list ${s.sheetNumber}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-hidden">
              <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[16px] text-[#282824] flex items-center gap-2">
                    <span className="font-mono">{activeSheet.sheetNumber}</span>
                    <span className="text-[12px] font-semibold text-[#63635D]">
                      · {SCOPE_LABELS[activeSheet.scope]} · {formatDateKeySl(activeSheet.date)}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#63635D] mt-0.5 tabular-nums">
                    Popisanih: {activeSheetStats.counted}/{activeSheet.lines.length} · Vrednostna razlika:{' '}
                    <strong className={activeSheetStats.diffCents < 0 ? 'text-[#AD3030]' : 'text-[#256044]'}>
                      {activeSheetStats.diffCents > 0 ? '+' : ''}
                      {formatCents(activeSheetStats.diffCents)}
                    </strong>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => setActiveSheetId(null)}
                    className="h-9 px-3 rounded border border-[#DEDFD8] bg-white text-[12px] font-semibold"
                  >
                    Nazaj na seznam
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-9 px-3 rounded border border-[#DEDFD8] bg-white text-[12px] font-semibold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Natisni
                  </button>
                  {activeSheet.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => postSheetDifferences(activeSheet)}
                      className="h-9 px-4 rounded bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Razknjiži razlike
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                      <th className="py-2.5 px-4">Artikel</th>
                      <th className="py-2.5 px-3 text-right">Teoretično</th>
                      <th className="py-2.5 px-3 text-right">Dejansko</th>
                      <th className="py-2.5 px-3 text-right">Razlika</th>
                      <th className="py-2.5 px-3 text-right">Razlika (€)</th>
                      {activeSheet.status === 'draft' && (
                        <th className="py-2.5 px-4 text-right no-print">Tehtanje</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DEDFD8]">
                    {activeSheet.lines.map((l, idx) => {
                      const diff = l.countedQty === null ? null : roundStockQty(l.countedQty - l.theoreticalQty);
                      const diffEur = diff === null ? null : Math.round(diff * l.unitCostCents);
                      const showHelper = tareHelperLineIdx === idx && activeSheet.status === 'draft';
                      return (
                        <tr key={l.menuItemId} className="align-top">
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-[#282824]">{l.itemName}</div>
                            {l.code && <div className="text-[11px] text-[#63635D]">{l.code}</div>}
                            {showHelper && (
                              <div className="mt-2 p-2.5 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex flex-wrap items-end gap-2 text-[12px] no-print">
                                <label className="flex flex-col gap-0.5">
                                  <span className="text-[11px] text-[#63635D]">Bruto (g)</span>
                                  <input
                                    type="number"
                                    value={l.grossGrams ?? ''}
                                    onChange={(e) => {
                                      const parsed = parseDecimalSl(e.target.value);
                                      updateSheetLine(activeSheet.id, idx, {
                                        grossGrams: Number.isFinite(parsed) ? parsed : 0,
                                      });
                                    }}
                                    className="h-8 w-20 px-2 rounded border border-[#DEDFD8] bg-white tabular-nums"
                                  />
                                </label>
                                <label className="flex flex-col gap-0.5">
                                  <span className="text-[11px] text-[#63635D]">Tara (g)</span>
                                  <input
                                    type="number"
                                    value={l.tareGrams ?? ''}
                                    onChange={(e) => {
                                      const parsed = parseDecimalSl(e.target.value);
                                      updateSheetLine(activeSheet.id, idx, {
                                        tareGrams: Number.isFinite(parsed) ? parsed : 0,
                                      });
                                    }}
                                    className="h-8 w-20 px-2 rounded border border-[#DEDFD8] bg-white tabular-nums"
                                  />
                                </label>
                                <label className="flex flex-col gap-0.5">
                                  <span className="text-[11px] text-[#63635D]">Gostota (g/ml)</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={l.specificGravity ?? 0.98}
                                    onChange={(e) => {
                                      const parsed = parseDecimalSl(e.target.value);
                                      updateSheetLine(activeSheet.id, idx, {
                                        specificGravity: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
                                      });
                                    }}
                                    className="h-8 w-20 px-2 rounded border border-[#DEDFD8] bg-white tabular-nums"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => applyTareCalculation(activeSheet.id, idx, l)}
                                  className="h-8 px-3 rounded bg-[#3D580B] text-white font-semibold"
                                >
                                  Izračunaj L
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTareHelperLineIdx(null)}
                                  className="h-8 px-2 rounded border border-[#DEDFD8] bg-white"
                                >
                                  Zapri
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#63635D]">
                            {formatStockQty(l.theoreticalQty, l.unit)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            {activeSheet.status === 'draft' ? (
                              <input
                                type="number"
                                step="any"
                                min={0}
                                value={l.countedQty ?? ''}
                                placeholder="—"
                                aria-label={`Dejansko stanje za ${l.itemName}`}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const parsed = parseDecimalSl(raw);
                                  updateSheetLine(activeSheet.id, idx, {
                                    countedQty: raw === '' ? null : Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                                  });
                                }}
                                className="h-8 w-24 px-2 rounded border border-[#DEDFD8] text-right font-semibold tabular-nums"
                              />
                            ) : (
                              <span className="font-semibold">
                                {l.countedQty !== null ? formatStockQty(l.countedQty, l.unit) : '—'}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right tabular-nums font-semibold ${
                              diff === null
                                ? 'text-[#63635D]'
                                : diff < 0
                                ? 'text-[#AD3030]'
                                : diff > 0
                                ? 'text-[#256044]'
                                : 'text-[#63635D]'
                            }`}
                          >
                            {diff === null ? '—' : `${diff > 0 ? '+' : ''}${formatStockQty(diff, l.unit)}`}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right tabular-nums font-semibold ${
                              diffEur === null
                                ? 'text-[#63635D]'
                                : diffEur < 0
                                ? 'text-[#AD3030]'
                                : diffEur > 0
                                ? 'text-[#256044]'
                                : 'text-[#63635D]'
                            }`}
                          >
                            {diffEur === null || l.unitCostCents === 0
                              ? '—'
                              : `${diffEur > 0 ? '+' : ''}${formatCents(diffEur)}`}
                          </td>
                          {activeSheet.status === 'draft' && (
                            <td className="py-2.5 px-4 text-right no-print">
                              <button
                                type="button"
                                onClick={() =>
                                  setTareHelperLineIdx(tareHelperLineIdx === idx ? null : idx)
                                }
                                className="h-8 px-2.5 rounded border border-[#DEDFD8] bg-white text-[12px] font-medium hover:bg-[#F7F6F3] inline-flex items-center gap-1"
                              >
                                <Scale className="w-3.5 h-3.5 text-[#3D580B]" />
                                Tara
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
