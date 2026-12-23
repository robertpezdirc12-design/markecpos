import { Download, FileText, Printer, X } from 'lucide-react';
import { DeliveryNote } from '../../types';
import { formatStockQty } from '../../lib/stock';
import { formatCents } from '../../lib/totals';
import { exportDeliveryNotesCSV } from '../../storage';
import { Modal } from '../Modal';

interface DeliveryNotePreviewModalProps {
  note: DeliveryNote | null;
  onClose: () => void;
}

export function DeliveryNotePreviewModal({ note, onClose }: DeliveryNotePreviewModalProps) {
  if (!note) return null;

  const scopeLabel =
    note.scope === 'drinks'
      ? 'Pijača (Šank)'
      : note.scope === 'food'
      ? 'Hrana (Kuhinja)'
      : 'Vse skladišče';

  const receivedFormatted = (() => {
    try {
      return new Date(note.receivedAt).toLocaleString('sl-SI', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return note.receivedAt;
    }
  })();

  return (
    <Modal open={Boolean(note)} onClose={onClose} titleId="dn-preview-title" maxWidthClass="max-w-[780px]">
      <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
        <div>
          <h2 id="dn-preview-title" className="font-serif font-semibold text-[20px] text-[#282824] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#3D580B]" />
            Prevzemnica {note.docNumber}
          </h2>
          <p className="text-[12px] text-[#63635D] mt-0.5">
            {note.supplier} · {note.docDate} · {scopeLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zapri prevzemnico"
          className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D] hover:bg-[#F7F6F3]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F7F6F3] p-3.5 rounded-lg border border-[#DEDFD8] text-[13px]">
          <div>
            <div className="text-[11px] text-[#63635D]">Dobavitelj</div>
            <div className="font-semibold text-[#282824] mt-0.5">{note.supplier}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#63635D]">Številka dokumenta</div>
            <div className="font-semibold text-[#282824] tabular-nums mt-0.5">{note.docNumber}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#63635D]">Prevzel &amp; čas</div>
            <div className="font-medium text-[#282824] tabular-nums mt-0.5">
              {note.operatorName} · {receivedFormatted}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#63635D]">Nabavna vrednost</div>
            <div className="font-bold text-[#3D580B] tabular-nums mt-0.5">
              {note.totalCostCents > 0 ? formatCents(note.totalCostCents) : 'Brez cenika'}
            </div>
          </div>
          {note.note && (
            <div className="col-span-2 sm:col-span-4 pt-2 border-t border-[#DEDFD8] text-[12px] text-[#63635D]">
              Opomba: <span className="text-[#282824]">{note.note}</span>
            </div>
          )}
        </div>

        <div className="border border-[#DEDFD8] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
              <tr>
                <th className="py-2.5 px-3">Šifra</th>
                <th className="py-2.5 px-3">Artikel</th>
                <th className="py-2.5 px-3 text-right">Prejeto</th>
                <th className="py-2.5 px-3 text-right">Nab. cena/e</th>
                <th className="py-2.5 px-3 text-right">Vrednost</th>
                <th className="py-2.5 px-3 text-right">Zaloga po prevzemu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDFD8] text-[13px]">
              {note.lines.map((l) => (
                <tr key={l.menuItemId}>
                  <td className="py-2.5 px-3 text-[#63635D] tabular-nums">{l.itemCode}</td>
                  <td className="py-2.5 px-3 font-medium text-[#282824]">{l.itemName}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-[#256044] tabular-nums">
                    +{formatStockQty(l.qty, l.unit)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#63635D] tabular-nums">
                    {l.unitCostCents !== null ? formatCents(l.unitCostCents) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium text-[#282824] tabular-nums">
                    {l.lineTotalCents !== null ? formatCents(l.lineTotalCents) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-[#282824] tabular-nums">
                    {formatStockQty(l.stockAfter, l.unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="p-4 border-t border-[#DEDFD8] flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-[#63635D] tabular-nums">
          Postavk na dokumentu: {note.lineCount}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Natisni
          </button>
          <button
            type="button"
            onClick={() => exportDeliveryNotesCSV([note])}
            className="h-11 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Izvozi prevzemnico (CSV)
          </button>
        </div>
      </div>
    </Modal>
  );
}
