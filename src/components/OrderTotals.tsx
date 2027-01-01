import { Order, RestaurantSettings } from '../types';
import { formatCents, formatPercentSl } from '../lib/totals';

interface OrderTotalsProps {
  order: Order;
  settings: Pick<
    RestaurantSettings,
    'taxRatePercent' | 'taxRateReducedPercent' | 'serviceChargeEnabled' | 'serviceChargePercent' | 'fiscalCountry'
  >;
  variant?: 'default' | 'receipt';
  showPaymentRows?: boolean;
}

export function OrderTotals({
  order,
  settings,
  variant = 'default',
  showPaymentRows = false,
}: OrderTotalsProps) {
  const isReceipt = variant === 'receipt';
  const rowCls = 'flex items-center justify-between text-[13px] leading-snug tabular-nums';

  const itemDiscountOnlyCents = Math.max(0, order.lineDiscountCents - order.happyHourCents);
  const remainingBalance = Math.max(0, order.totalDueCents - order.amountPaidCents);

  const isHr = (order.fiscalCountry || settings.fiscalCountry) === 'HR';
  const taxLabel = isHr ? 'PDV' : 'DDV';
  const reducedRate = settings.taxRateReducedPercent ?? (isHr ? 13 : 9.5);
  const standardRate = settings.taxRatePercent ?? (isHr ? 25 : 22);
  const reducedBase = order.taxReducedBaseCents ?? 0;
  const reducedTax = order.taxReducedCents ?? 0;
  const standardBase = order.taxStandardBaseCents ?? 0;
  const standardTax = order.taxStandardCents ?? 0;

  return (
    <div className="space-y-1.5">
      <div className={rowCls}>
        <span className="text-[#63635D]">Seštevek (bruto)</span>
        <span className="font-medium text-[#282824]">{formatCents(order.subtotalCents)}</span>
      </div>

      {order.happyHourCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#63635D]">Vesela ura</span>
          <span className="font-medium text-[#AD3030]">−{formatCents(order.happyHourCents)}</span>
        </div>
      )}

      {itemDiscountOnlyCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#63635D]">Popusti na postavke</span>
          <span className="font-medium text-[#AD3030]">−{formatCents(itemDiscountOnlyCents)}</span>
        </div>
      )}

      {order.compCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#63635D]">Gratis</span>
          <span className="font-medium text-[#AD3030]">−{formatCents(order.compCents)}</span>
        </div>
      )}

      {order.orderDiscounts.map((od) => (
        <div key={od.id} className={rowCls}>
          <span className="text-[#63635D] truncate pr-2">
            {od.name}
            {od.source === 'coupon' && od.couponCode && od.couponCode !== od.name
              ? ` (${od.couponCode})`
              : ''}
            {od.note ? ` · ${od.note}` : ''}
          </span>
          <span
            className={`font-medium shrink-0 ${
              od.amountCents > 0 ? 'text-[#AD3030]' : 'text-[#825400]'
            }`}
          >
            {od.amountCents > 0 ? `−${formatCents(od.amountCents)}` : '0,00 €'}
          </span>
        </div>
      ))}

      {order.serviceChargeCents !== 0 && (
        <div className={rowCls}>
          <span className="text-[#63635D]">
            Postrežnina ({formatPercentSl(settings.serviceChargePercent)})
          </span>
          <span className="font-medium text-[#282824]">
            {formatCents(order.serviceChargeCents)}
          </span>
        </div>
      )}

      {/* Razčlenitev DDV / PDV (vključen v ceni) */}
      {isReceipt ? (
        <div className="pt-1.5 mt-1 border-t border-dashed border-[#DEDFD8] space-y-0.5 text-[11px] text-[#63635D]">
          <div className="grid grid-cols-4 font-semibold text-[#282824]">
            <span>{taxLabel}</span>
            <span className="text-right">Osnova</span>
            <span className="text-right">Znesek</span>
            <span className="text-right">Skupaj</span>
          </div>
          {(reducedBase !== 0 || reducedTax !== 0) && (
            <div className="grid grid-cols-4 tabular-nums">
              <span>{formatPercentSl(reducedRate)}</span>
              <span className="text-right">{formatCents(reducedBase)}</span>
              <span className="text-right">{formatCents(reducedTax)}</span>
              <span className="text-right">{formatCents(reducedBase + reducedTax)}</span>
            </div>
          )}
          {(standardBase !== 0 || standardTax !== 0) && (
            <div className="grid grid-cols-4 tabular-nums">
              <span>{formatPercentSl(standardRate)}</span>
              <span className="text-right">{formatCents(standardBase)}</span>
              <span className="text-right">{formatCents(standardTax)}</span>
              <span className="text-right">{formatCents(standardBase + standardTax)}</span>
            </div>
          )}
        </div>
      ) : (
        <div className={rowCls}>
          <span className="text-[#63635D]">
            Vključeni {taxLabel} ({formatPercentSl(reducedRate)} / {formatPercentSl(standardRate)})
          </span>
          <span className="font-medium text-[#282824]">{formatCents(order.taxCents)}</span>
        </div>
      )}

      <div
        className={`flex items-center justify-between pt-2 mt-1.5 tabular-nums ${
          isReceipt
            ? 'border-t border-dashed border-[#DEDFD8] text-[15px] font-bold text-[#282824]'
            : 'border-t border-[#DEDFD8] text-[16px] font-bold text-[#282824]'
        }`}
      >
        <span>Za plačilo</span>
        <span>{formatCents(order.totalDueCents)}</span>
      </div>

      {showPaymentRows && order.amountPaidCents > 0 && (
        <>
          <div className={rowCls}>
            <span className="text-[#63635D]">Plačano</span>
            <span className="font-medium text-[#256044]">
              {formatCents(order.amountPaidCents)}
            </span>
          </div>
          {remainingBalance > 0 && (
            <div className={rowCls}>
              <span className="font-semibold text-[#282824]">Preostalo za plačilo</span>
              <span className="font-bold text-[#282824]">
                {formatCents(remainingBalance)}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
