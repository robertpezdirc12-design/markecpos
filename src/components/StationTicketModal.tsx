import { useEffect, useMemo, useState } from 'react';
import { Order, RestaurantSettings } from '../types';
import { formatTime } from '../storage';
import { stationLabel } from '../lib/stations';
import { getOrderPartyNote } from '../lib/waiterToolsStore';
import { ChefHat, Printer, Wine, X } from 'lucide-react';

interface StationTicketModalProps {
  isOpen: boolean;
  order: Order | null;
  settings: RestaurantSettings;
  onClose: () => void;
}

type StationFilter = 'all' | 'kitchen' | 'bar';

export function StationTicketModal({
  isOpen,
  order,
  settings,
  onClose,
}: StationTicketModalProps) {
  const [filter, setFilter] = useState<StationFilter>('all');

  const activeLines = useMemo(() => {
    if (!order) return [];
    return order.lines.filter((l) => !l.voided && l.quantity > 0);
  }, [order]);

  const kitchenLines = useMemo(
    () =>
      activeLines
        .filter((l) => l.station !== 'bar')
        .sort((a, b) => (a.course ?? 1) - (b.course ?? 1)),
    [activeLines]
  );
  const barLines = useMemo(
    () =>
      activeLines
        .filter((l) => l.station === 'bar')
        .sort((a, b) => (a.course ?? 1) - (b.course ?? 1)),
    [activeLines]
  );

  const hasCourses = useMemo(
    () => activeLines.some((l) => (l.course ?? 1) > 1),
    [activeLines]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const is58mm = settings.printerPaperWidth === '58mm';
  const showKitchen = (filter === 'all' || filter === 'kitchen') && kitchenLines.length > 0;
  const showBar = (filter === 'all' || filter === 'bar') && barLines.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Delovni listek"
        className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-[420px] flex flex-col max-h-[90vh] overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        <div className="px-4 py-3 border-b border-[#DEDFD8] flex items-center justify-between no-print bg-[#F7F6F3]">
          <h3 className="font-semibold text-[16px] text-[#282824]">
            Delovni listek (Šank / Kuhinja)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!showKitchen && !showBar}
              className="h-[36px] px-3 rounded-md bg-[#282824] text-white text-[13px] font-medium flex items-center gap-1.5 hover:bg-black disabled:opacity-45"
            >
              <Printer className="w-4 h-4" />
              Natisni listek
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zapri delovni listek"
              className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Station Filter Tabs */}
        <div className="px-4 py-2.5 border-b border-[#DEDFD8] bg-white grid grid-cols-3 gap-1.5 text-[12px] no-print">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`h-9 rounded font-semibold border ${
              filter === 'all'
                ? 'bg-[#282824] border-[#282824] text-white'
                : 'border-[#DEDFD8] text-[#63635D] hover:text-[#282824]'
            }`}
          >
            Vse ({activeLines.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('kitchen')}
            className={`h-9 rounded font-semibold border flex items-center justify-center gap-1 ${
              filter === 'kitchen'
                ? 'bg-[#3D580B] border-[#3D580B] text-white'
                : 'border-[#DEDFD8] text-[#63635D] hover:text-[#282824]'
            }`}
          >
            <ChefHat className="w-3.5 h-3.5" />
            Kuhinja ({kitchenLines.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('bar')}
            className={`h-9 rounded font-semibold border flex items-center justify-center gap-1 ${
              filter === 'bar'
                ? 'bg-[#3D580B] border-[#3D580B] text-white'
                : 'border-[#DEDFD8] text-[#63635D] hover:text-[#282824]'
            }`}
          >
            <Wine className="w-3.5 h-3.5" />
            Šank ({barLines.length})
          </button>
        </div>

        {/* Monochrome Thermal Print Content */}
        <div
          className={`p-5 overflow-y-auto font-sans text-[#282824] flex flex-col gap-4 print-root ${
            is58mm ? 'print-58mm text-[12px]' : 'text-[13px]'
          }`}
        >
          <div className="text-center border-b-2 border-dashed border-[#282824] pb-3">
            <div className="text-[11px] uppercase tracking-widest text-[#63635D] font-bold">
              Delovno naročilo · {filter === 'kitchen' ? 'KUHINJA' : filter === 'bar' ? 'ŠANK / BAR' : 'VSE POSTAJE'}
            </div>
            <div className="text-[22px] font-bold tracking-tight mt-0.5">
              {order.type === 'dine_in' ? `MIZA ${order.tableNumber ?? '—'}` : 'ZA S SEBOJ'}
              {getOrderPartyNote(order.id) ? ` – ${getOrderPartyNote(order.id)}` : ''}
            </div>
            <div className="flex justify-center gap-3 text-[12px] font-medium mt-1">
              <span>{order.orderNumber}</span>
              <span>•</span>
              <span>{formatTime(new Date().toISOString())}</span>
              <span>•</span>
              <span>{order.operatorName}</span>
            </div>
          </div>

          {!showKitchen && !showBar && (
            <p className="text-center text-[#63635D] py-6">
              Za izbrano postajo ni aktivnih postavk.
            </p>
          )}

          {order.courseCalled && order.courseCalled >= 2 && (
            <div className="p-2 border-2 border-[#282824] text-center font-bold text-[12px] tracking-wider uppercase">
              POKLICAN HOD {order.courseCalled}
            </div>
          )}

          {showKitchen && (
            <div className="space-y-2">
              <div className="text-[12px] font-bold uppercase tracking-wider border-b border-[#282824] pb-1">
                Kuhinja
              </div>
              {kitchenLines.map((line, idx) => {
                const lineCourse = line.course ?? 1;
                const prevCourse = idx > 0 ? kitchenLines[idx - 1].course ?? 1 : null;
                const showDivider = hasCourses && (idx === 0 || lineCourse !== prevCourse);
                return (
                  <div key={line.id}>
                    {showDivider && (
                      <div className="text-[11px] font-bold uppercase tracking-widest py-1 border-b border-[#282824]/40 mb-1">
                        — HOD {lineCourse} —
                      </div>
                    )}
                    <div className="pb-2 border-b border-dashed border-[#DEDFD8]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[16px] font-bold">
                          {line.quantity}× {line.nameSnapshot}
                        </span>
                        <span className="text-[11px] uppercase text-[#63635D] shrink-0">
                          {stationLabel(line.station)}
                        </span>
                      </div>
                      {line.selectedModifiers.map((m, mIdx) => (
                        <div key={mIdx} className="text-[13px] pl-4 font-medium">
                          + {m.optionName}
                        </div>
                      ))}
                      {line.lineNote && (
                        <div className="text-[13px] pl-4 font-bold italic">
                          » {line.lineNote} «
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {showBar && (
            <div className="space-y-2">
              <div className="text-[12px] font-bold uppercase tracking-wider border-b border-[#282824] pb-1">
                Šank / Pijače
              </div>
              {barLines.map((line, idx) => {
                const lineCourse = line.course ?? 1;
                const prevCourse = idx > 0 ? barLines[idx - 1].course ?? 1 : null;
                const showDivider = hasCourses && (idx === 0 || lineCourse !== prevCourse);
                return (
                  <div key={line.id}>
                    {showDivider && (
                      <div className="text-[11px] font-bold uppercase tracking-widest py-1 border-b border-[#282824]/40 mb-1">
                        — HOD {lineCourse} —
                      </div>
                    )}
                    <div className="pb-2 border-b border-dashed border-[#DEDFD8]">
                      <div className="text-[16px] font-bold">
                        {line.quantity}× {line.nameSnapshot}
                      </div>
                      {line.selectedModifiers.map((m, mIdx) => (
                        <div key={mIdx} className="text-[13px] pl-4 font-medium">
                          + {m.optionName}
                        </div>
                      ))}
                      {line.lineNote && (
                        <div className="text-[13px] pl-4 font-bold italic">
                          » {line.lineNote} «
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {order.prepNote && (
            <div className="p-2.5 border-2 border-[#282824] rounded font-bold text-[13px]">
              OPOMBA: {order.prepNote}
            </div>
          )}
        </div>

        <div className="p-3 border-t border-[#DEDFD8] bg-[#F7F6F3] flex justify-end no-print">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] px-4 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium"
          >
            Zapri
          </button>
        </div>
      </div>
    </div>
  );
}
