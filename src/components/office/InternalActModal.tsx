import { useEffect, useState } from 'react';
import { Printer, X, FileCheck2 } from 'lucide-react';
import { RestaurantSettings } from '../../types';
import { getFiscalCountry } from '../../lib/fiscal';
import { dateKey } from '../../lib/time';

interface InternalActModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: RestaurantSettings;
}

export function InternalActModal({ isOpen, onClose, settings }: InternalActModalProps) {
  const [effectiveDate, setEffectiveDate] = useState(
    () => dateKey(new Date())
  );
  const [signatory, setSignatory] = useState(settings.name || 'Zakoniti zastopnik');
  const [place, setPlace] = useState(settings.premiseCity || 'Ljubljana');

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

  const country = getFiscalCountry(settings);
  const isHr = country === 'HR';
  const actNo = settings.internalActNumber || 'IA-2026-01';
  const premiseId = settings.businessPremiseId || 'PROSTOR-1';
  const deviceId = settings.deviceId || 'BLAG-1';
  const addressLine = [
    settings.premiseStreet,
    settings.premiseHouseNumber,
    settings.premisePostalCode,
    settings.premiseCity,
  ]
    .filter(Boolean)
    .join(' ') || settings.address || '—';

  const formattedDate = (() => {
    const d = new Date(`${effectiveDate}T12:00:00`);
    return Number.isNaN(d.getTime()) ? effectiveDate : d.toLocaleDateString('sl-SI');
  })();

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
        aria-labelledby="internal-act-title"
        className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Toolbar (hidden on print) */}
        <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#3D580B]" />
            <h2 id="internal-act-title" className="text-[16px] font-bold text-[#282824]">
              Interni akt o davčnem potrjevanju računov
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-[36px] px-3.5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Natisni / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-[36px] w-[36px] rounded-md border border-[#DEDFD8] bg-white text-[#63635D] hover:text-[#282824] flex items-center justify-center"
              aria-label="Zapri interni akt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editable print parameters */}
        <div className="px-5 py-3 border-b border-[#DEDFD8] bg-white grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px] no-print">
          <label className="flex flex-col gap-1">
            <span className="font-medium text-[#63635D]">Datum veljavnosti</span>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="h-[34px] px-2.5 rounded border border-[#DEDFD8] text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium text-[#63635D]">Kraj podpisa</span>
            <input
              type="text"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              className="h-[34px] px-2.5 rounded border border-[#DEDFD8] text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium text-[#63635D]">Odgovorna oseba</span>
            <input
              type="text"
              value={signatory}
              onChange={(e) => setSignatory(e.target.value)}
              className="h-[34px] px-2.5 rounded border border-[#DEDFD8] text-[13px]"
            />
          </label>
        </div>

        {/* Printable Document */}
        <div className="p-8 overflow-y-auto text-[#282824] text-[13px] leading-relaxed space-y-5">
          <div className="flex justify-between items-start pb-4 border-b border-[#282824]">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#63635D]">
                Zavezanec
              </div>
              <div className="text-[18px] font-bold">{settings.name}</div>
              <div className="text-[#63635D]">{addressLine}</div>
              <div className="text-[#63635D]">
                {isHr ? 'OIB' : 'Davčna številka'}: <strong className="text-[#282824]">{settings.receiptTaxId || 'NI VNESENA'}</strong>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[11px] uppercase tracking-wider text-[#63635D]">
                Oznaka akta
              </div>
              <div className="text-[16px] font-bold">{actNo}</div>
              <div className="text-[#63635D]">Velja od: {formattedDate}</div>
            </div>
          </div>

          <div className="text-center py-2">
            <h1 className="text-[19px] font-bold tracking-tight">
              {isHr
                ? 'INTERNI AKT O FISKALIZACIJI I SLJEDIVOSTI RAČUNA'
                : 'INTERNI AKT O DAVČNEM POTRJEVANJU IN ŠTEVILČENJU RAČUNOV'}
            </h1>
            <p className="text-[12px] text-[#63635D] mt-1">
              {isHr
                ? 'Sprejet na podlagi Zakona o fiskalizaciji u prometu gotovinom (ZFPG)'
                : 'Sprejet na podlagi 8. člena Zakona o davčnem potrjevanju računov (ZDavPR)'}
            </p>
          </div>

          <section className="space-y-1.5">
            <h3 className="font-bold text-[14px]">1. Predmet internega akta</h3>
            <p>
              S tem internim aktom zavezanec <strong>{settings.name}</strong> določa pravila
              o dodeljevanju zaporednih številk računov, popis poslovnih prostorov in elektronskih
              naprav ter postopek ob morebitnem izpadu elektronske povezave ali naprave.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold text-[14px]">2. Popis poslovnega prostora in elektronskih naprav</h3>
            <table className="w-full border border-[#DEDFD8] text-[12px] border-collapse">
              <thead>
                <tr className="bg-[#F7F6F3] text-left">
                  <th className="p-2 border border-[#DEDFD8]">Oznaka prostora</th>
                  <th className="p-2 border border-[#DEDFD8]">Naslov</th>
                  <th className="p-2 border border-[#DEDFD8]">Elektronska naprava</th>
                  <th className="p-2 border border-[#DEDFD8]">Delovni čas</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="p-2 border border-[#DEDFD8] font-mono font-semibold">{premiseId}</td>
                  <td className="p-2 border border-[#DEDFD8]">{addressLine}</td>
                  <td className="p-2 border border-[#DEDFD8] font-mono font-semibold">{deviceId}</td>
                  <td className="p-2 border border-[#DEDFD8]">{settings.premiseWorkingHours || 'Po urniku obratovanja'}</td>
                </tr>
              </tbody>
            </table>
            {(settings.premiseCadastralNumber || settings.premiseBuildingNumber) && (
              <p className="text-[12px] text-[#63635D]">
                Katastrska občina: {settings.premiseCadastralNumber || '—'} · Stavba: {settings.premiseBuildingNumber || '—'} · Del stavbe: {settings.premiseBuildingSectionNumber || '—'}
              </p>
            )}
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-[14px]">3. Način številčenja računov</h3>
            <p>
              Računi se številčijo zaporedno po posamezni elektronski napravi z začetkom vsakega
              koledarskega leta od številke 1 dalje. Format številke računa je{' '}
              <strong className="font-mono">{premiseId}-{deviceId}-ZAPOREDNA</strong>. Storno računi
              in dobropisi se vodijo v istem zaporedju z oznako reference na prvotni račun (ZOI/EOR).
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-[14px]">4. Postopek ob izpadu povezave ali blagajne (VKR)</h3>
            <p>
              Ob začasni prekinitvi internetne povezave se računi izdajo z zaščitno oznako ZOI
              in pošljejo v davčno potrditev najkasneje v <strong>2 delovnih dneh</strong> po
              vzpostavitvi povezave. Ob daljši okvari elektronske naprave zavezanec izdaja račune
              iz vezane knjige računov (VKR)
              {settings.vkrSerialNumber ? (
                <>
                  {' '}s serijsko številko <strong className="font-mono">{settings.vkrSerialNumber}</strong>
                </>
              ) : (
                ' (serijska številka se vpiše v nastavitvah pred začetkom uporabe)'
              )}{' '}
              in jih naknadno pošlje v potrditev najkasneje v <strong>2 delovnih dneh</strong> od dneva
              prenehanja delovanja elektronske naprave (10. čl. ZDavPR). Pri trajni izbiri VKR brez
              elektronske naprave se podatki pošljejo do <strong>10. dne v mesecu, ki sledi mesecu izdaje</strong>{' '}
              (11. čl. ZDavPR).
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-bold text-[14px]">5. Hramba in veljavnost</h3>
            <p>
              Ta interni akt je sprejet dne <strong>{formattedDate}</strong> in velja do preklica
              ali spremembe. Zavezanec ga mora hraniti v poslovnem prostoru ter ob vsaki spremembi
              podatkov o poslovnem prostoru ali napravah izdati dopolnitev in jo predložiti v davčni
              nadzor na zahtevo.
            </p>
          </section>

          <div className="pt-8 grid grid-cols-2 gap-8">
            <div>
              <div className="text-[12px] text-[#63635D]">Kraj in datum:</div>
              <div className="mt-6 border-b border-[#282824] pb-1 font-medium">
                {place}, {formattedDate}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[#63635D]">Odgovorna oseba (podpis in žig):</div>
              <div className="mt-6 border-b border-[#282824] pb-1 font-medium">
                {signatory}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#63635D] pt-4 border-t border-dashed border-[#DEDFD8]">
            Opozorilo: osnutek internega akta je pripravljen iz podatkov v nastavitvah blagajne markecpos.
            Pred uradno uporabo podatke preverite skupaj s svojim računovodstvom.
          </div>
        </div>
      </div>
    </div>
  );
}
