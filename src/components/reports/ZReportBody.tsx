import { RestaurantSettings } from '../../types';
import { ZReportData } from '../../lib/reports';
import { FISCAL_COUNTRY_PRESETS, getFiscalCountry } from '../../lib/fiscal';
import { formatClock, formatMonthDay } from '../../lib/time';
import { formatCents, formatNumberSl, formatPercentSl } from '../../lib/totals';

interface ZReportBodyProps {
  data: ZReportData;
  settings: RestaurantSettings;
  compact?: boolean;
}

export function ZReportBody({ data, settings, compact = false }: ZReportBodyProps) {
  const r = data.report;
  const country = getFiscalCountry(settings);
  const preset = FISCAL_COUNTRY_PRESETS[country];
  const nowStr = `${formatMonthDay(new Date())}, ${formatClock(new Date())}`;

  return (
    <div className="print-root bg-white p-5 font-sans tabular-nums text-[13px] text-[#282824] space-y-3">
      {/* 1. Header */}
      <div className="text-center space-y-0.5 pb-3 border-b border-dashed border-[#DEDFD8]">
        <div className="font-serif font-bold text-[18px] text-[#282824]">
          {settings.name}
        </div>
        <div className="text-[12px] text-[#63635D]">{settings.address}</div>
        <div className="text-[12px] text-[#63635D]">{settings.phone}</div>
        {settings.receiptTaxId && (
          <div className="text-[12px] text-[#63635D]">
            {country === 'HR' ? 'OIB' : 'ID za DDV'}: {settings.receiptTaxId}
          </div>
        )}
        {country === 'HR' && settings.internalActNumber && (
          <div className="text-[11px] text-[#63635D]">
            Interni akt: {settings.internalActNumber}
          </div>
        )}
        <div className="pt-2 font-bold text-[12px] tracking-[0.12em] uppercase text-[#282824]">
          Z-POROČILO · DNEVNI ZAKLJUČEK
        </div>
        <div className="text-[12px] text-[#63635D]">Poslovni dan: {data.dateLabel}</div>
        {!compact && (
          <>
            <div className="text-[12px] text-[#63635D]">Natisnjeno: {nowStr}</div>
            <div className="text-[12px] text-[#63635D]">
              {settings.businessPremiseId || (country === 'HR' ? 'POSL1' : 'PROSTOR-1')} /{' '}
              {settings.deviceId || (country === 'HR' ? '1' : 'BLAG-1')} · Št. poročila #{data.zNumber}
            </div>
          </>
        )}
      </div>

      {/* 2. Sales */}
      <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
        <div className="flex justify-between">
          <span className="text-[#63635D]">Bruto prodaja</span>
          <span>{formatCents(r.grossCents)}</span>
        </div>

        {compact ? (
          <div className="flex justify-between">
            <span className="text-[#63635D]">Popusti in gratis</span>
            <span className={r.discountsTotalCents > 0 ? 'text-[#AD3030]' : 'text-[#282824]'}>
              {r.discountsTotalCents > 0 ? `−${formatCents(r.discountsTotalCents)}` : formatCents(0)}
            </span>
          </div>
        ) : (
          <>
            {[
              { label: '− Vesela ura', cents: r.happyHourCents },
              { label: '− Popusti na postavke', cents: r.itemDiscountCents },
              { label: '− Gratis', cents: r.compCents },
              { label: '− Popusti osebja', cents: r.staffDiscountCents },
              { label: '− Kuponi', cents: r.couponDiscountCents },
            ].map((row) => (
              <div key={row.label} className="flex justify-between">
                <span className="text-[#63635D]">{row.label}</span>
                <span className={row.cents > 0 ? 'text-[#AD3030]' : 'text-[#282824]'}>
                  {row.cents > 0 ? `−${formatCents(row.cents)}` : formatCents(0)}
                </span>
              </div>
            ))}
          </>
        )}

        <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#DEDFD8]">
          <span>Neto prodaja</span>
          <span>{formatCents(r.netCents)}</span>
        </div>

        {!compact && r.serviceChargeCents > 0 && (
          <div className="flex justify-between">
            <span className="text-[#63635D]">Postrežnina</span>
            <span>{formatCents(r.serviceChargeCents)}</span>
          </div>
        )}

        <div className="flex justify-between">
          <span className="text-[#63635D]">
            {country === 'HR' ? 'PDV' : 'DDV'} (vključen: {formatPercentSl(settings.taxRateReducedPercent)} / {formatPercentSl(settings.taxRatePercent)})
          </span>
          <span>{formatCents(r.taxCents)}</span>
        </div>

        {!compact && (
          <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#DEDFD8]">
            <span>Skupaj vplačano</span>
            <span>{formatCents(r.totalCollectedCents)}</span>
          </div>
        )}
      </div>

      {/* 3. Tenders */}
      <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
        <div className="flex justify-between">
          <span className="text-[#63635D]">Kartica (demo): {r.cardPaymentsCount}</span>
          <span>{formatCents(r.cardPaymentsCents)}</span>
        </div>
        {r.cardTipsCents > 0 && (
          <div className="flex justify-between">
            <span className="text-[#63635D]">Napitnine (kartica)</span>
            <span>{formatCents(r.cardTipsCents)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-[#63635D]">Gotovina: {r.cashPaymentsCount}</span>
          <span>{formatCents(r.cashPaymentsCents)}</span>
        </div>
        {!compact && (
          <>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Vračila: {r.refundsCount}</span>
              <span className={r.refundsCents > 0 ? 'text-[#AD3030]' : 'text-[#282824]'}>
                {r.refundsCents > 0 ? `−${formatCents(r.refundsCents)}` : formatCents(0)}
              </span>
            </div>
            <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#DEDFD8]">
              <span>Neto plačila</span>
              <span>{formatCents(r.netTendersCents)}</span>
            </div>
          </>
        )}
      </div>

      {/* 4. Checks */}
      <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
        <div className="flex justify-between">
          <span className="text-[#63635D]">Računi</span>
          <span>{r.checks}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#63635D]">Gosti</span>
          <span>{r.covers}</span>
        </div>
        {!compact && (
          <>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Povprečni račun</span>
              <span>{formatCents(r.avgCheckCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Povprečno na gosta</span>
              <span>{formatCents(r.avgCoverCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Pri mizi / Za s seboj</span>
              <span>
                {r.dineInChecks} / {r.takeawayChecks}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Obrati miz</span>
              <span>{formatNumberSl(r.tableTurns)}</span>
            </div>
          </>
        )}
      </div>

      {/* 5, 6, 7 (full only) */}
      {!compact && (
        <>
          <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#63635D] mb-1">
              Kategorije
            </div>
            {r.categoryMix.map((c) => (
              <div key={c.categoryId} className="flex justify-between">
                <span className="text-[#63635D]">
                  {c.categoryName} ({c.itemsSold})
                </span>
                <span>{formatCents(c.netCents)}</span>
              </div>
            ))}
          </div>

          <div className="flex justify-between pb-3 border-b border-dashed border-[#DEDFD8]">
            <span className="text-[#63635D]">Stornirane postavke: {r.voidsCount}</span>
            <span>{formatCents(r.voidsCents)}</span>
          </div>

          {data.shift && (
            <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
              <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#63635D] mb-1">
                Blagajniški predal
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Začetni polog</span>
                <span>{formatCents(data.shift.openingFloatCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">+ Gotovinska prodaja</span>
                <span>{formatCents(data.shift.cashSalesCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">− Gotovinska vračila</span>
                <span>−{formatCents(data.shift.cashRefundsCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">+ Pologi</span>
                <span>{formatCents(data.shift.paidInCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">− Dvigi</span>
                <span>−{formatCents(data.shift.paidOutCents)}</span>
              </div>
              <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#DEDFD8]">
                <span>Pričakovano v predalu</span>
                <span>{formatCents(data.shift.expectedCashCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Prešteto</span>
                <span>
                  {data.shift.countedCashCents !== null
                    ? formatCents(data.shift.countedCashCents)
                    : 'Še ni prešteto'}
                </span>
              </div>
              {data.shift.varianceCents !== null && (
                <div className="flex justify-between font-semibold">
                  <span className="text-[#63635D]">Razlika</span>
                  <span
                    className={
                      data.shift.varianceCents < 0
                        ? 'text-[#AD3030]'
                        : data.shift.varianceCents > 0
                        ? 'text-[#256044]'
                        : 'text-[#282824]'
                    }
                  >
                    {data.shift.varianceCents > 0
                      ? `+${formatCents(data.shift.varianceCents)}`
                      : formatCents(data.shift.varianceCents)}
                  </span>
                </div>
              )}
            </div>
          )}
          <div className="space-y-1 pb-3 border-b border-dashed border-[#DEDFD8]">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#63635D] mb-1">
              Davčno potrjevanje ({preset.authority})
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Potrjeni v živo</span>
              <span className="font-semibold text-[#256044]">{data.fiscal.liveCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Demo / sandbox predogled</span>
              <span>{data.fiscal.demoCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Čaka offline</span>
              <span className={data.fiscal.pendingOfflineCount > 0 ? 'font-semibold text-[#825400]' : ''}>
                {data.fiscal.pendingOfflineCount}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#63635D]">Storno računi / dobropisi</span>
              <span className={data.fiscal.creditNotesCount > 0 ? 'text-[#AD3030]' : ''}>
                {data.fiscal.creditNotesCount}
                {data.fiscal.creditNotesCents > 0 ? ` (−${formatCents(data.fiscal.creditNotesCents)})` : ''}
              </span>
            </div>
          </div>
        </>
      )}

      {/* 8. Footer */}
      <div className="pt-1 text-center text-[11px] text-[#63635D] space-y-0.5">
        <div>Zneski vključujejo samo zaključene račune.</div>
        <div>
          markecpos · {preset.shortLabel}{' '}
          {data.fiscal.liveCount > 0 && data.fiscal.demoCount === 0
            ? `(${preset.authority})`
            : `(${preset.authority} · demo / sandbox)`}
        </div>
      </div>
    </div>
  );
}
