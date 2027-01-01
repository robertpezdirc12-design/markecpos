import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { RestaurantSettings } from '../types';

interface PrinterTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: RestaurantSettings;
  paperWidth: '80mm' | '58mm';
}

export function PrinterTestModal({
  isOpen,
  onClose,
  settings,
  paperWidth,
}: PrinterTestModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const now = new Date();
  const formattedDate = now.toLocaleString('sl-SI');

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 print:p-0 print:bg-white print:static"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="printer-test-title"
        className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-[380px] overflow-hidden print:border-0 print:rounded-none print:max-w-none"
      >
        <div className="px-4 py-3 border-b border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between no-print">
          <div id="printer-test-title" className="flex items-center gap-2 font-semibold text-[14px] text-[#282824]">
            <Printer className="w-4 h-4 text-[#3D580B]" />
            Test tiskalnika ({paperWidth})
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zapri test tiskalnika"
            className="p-1 rounded text-[#63635D] hover:bg-[#DEDFD8]/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`p-5 font-mono text-[#282824] mx-auto print-root ${
            paperWidth === '58mm' ? 'print-58mm max-w-[260px] text-[11px]' : 'max-w-[340px] text-[12px]'
          }`}
        >
          <div className="text-center border-b border-dashed border-[#282824] pb-2 mb-2 space-y-0.5">
            <div className="text-[16px] font-bold">MARKECPOS OK</div>
            <div className="font-semibold">{settings.restaurantName || settings.name}</div>
            {settings.address && <div className="text-[11px]">{settings.address}</div>}
          </div>
          <div className="space-y-1 border-b border-dashed border-[#282824] pb-2 mb-2">
            <div className="flex justify-between">
              <span>Širina papirja:</span>
              <span className="font-bold">{paperWidth}</span>
            </div>
            <div className="flex justify-between">
              <span>Datum / ura:</span>
              <span>{formattedDate}</span>
            </div>
            <div className="flex justify-between">
              <span>Prostor / naprava:</span>
              <span>
                {settings.businessPremiseId || '—'} / {settings.deviceId || '—'}
              </span>
            </div>
          </div>
          <div className="text-center text-[11px] space-y-1">
            <div>ČŠŽ čšž 0123456789 €</div>
            <div className="tracking-widest">====================</div>
            <div>Testni izpis uspešen</div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#DEDFD8] bg-[#F7F6F3] flex justify-end gap-2 no-print">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[13px]"
          >
            Zapri
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[36px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Natisni test
          </button>
        </div>
      </div>
    </div>
  );
}
