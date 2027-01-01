import { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Category,
  DeliveryNote,
  MenuItem,
  Order,
  RestaurantSettings,
  Shift,
} from '../../types';
import { AccountingExportsSection } from '../office/AccountingExportsSection';
import {
  buildOperatorSalesRows,
  closedOrdersInRange,
  computePeriodReport,
  generateOperatorReportCSV,
  generateReportCSV,
  orderBusinessDateKey,
  paidUnclosedNotice,
  paidUnclosedOrdersInRange,
  percentDelta,
} from '../../lib/reports';
import { addDaysKey, dateKey, formatDateShort, formatHourLabel, formatMonthDay } from '../../lib/time';
import { formatCents, formatFixedSl, formatNumberSl } from '../../lib/totals';
import { MIN_REPORT_DATE, customRangeError } from '../../lib/reportRange';
import { pluralClosedInvoices } from '../../lib/plural';
import { BarChart } from './BarChart';
import { ChartCard } from './ChartCard';
import { HBarChart } from './HBarChart';
import { LineChart } from './LineChart';
import { StackedBar } from './StackedBar';
import { ZReportModal } from './ZReportModal';

interface ReportsViewProps {
  orders: Order[];
  orderHistory: Order[];
  shifts: Shift[];
  menuItems: MenuItem[];
  categories: Category[];
  settings: RestaurantSettings;
  deliveryNotes?: DeliveryNote[];
  initialZOpen?: boolean;
  onShowToast?: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

type RangeKey = 'today' | 'yesterday' | 'last7' | 'last14' | 'custom';

const CATEGORY_COLORS: Record<string, string> = {
  starters: '#3D580B',
  mains: '#282824',
  sides: '#7A8F4E',
  drinks: '#825400',
  desserts: '#A4502F',
};

export function ReportsView({
  orders,
  orderHistory,
  shifts,
  menuItems,
  categories,
  settings,
  deliveryNotes = [],
  initialZOpen = false,
  onShowToast,
}: ReportsViewProps) {
  const today = dateKey(new Date());
  const yesterday = addDaysKey(today, -1);
  const minDate = MIN_REPORT_DATE;

  const allOrders = useMemo(
    () => [...orderHistory, ...orders],
    [orderHistory, orders]
  );

  const [range, setRange] = useState<RangeKey>('today');
  const [customFrom, setCustomFrom] = useState(addDaysKey(today, -7));
    const [customTo, setCustomTo] = useState(today);
  const [topMetric, setTopMetric] = useState<'qty' | 'rev'>('qty');
  const [zOpen, setZOpen] = useState(initialZOpen);

  const { fromKey, toKey, prevFromKey, prevToKey, prevLabel, dateError } =
    useMemo(() => {
      if (range === 'today') {
        const prev = addDaysKey(today, -7);
        return {
          fromKey: today,
          toKey: today,
          prevFromKey: prev,
          prevToKey: prev,
          prevLabel: `vs ${formatDateShort(prev)}`,
          dateError: '',
        };
      }
      if (range === 'yesterday') {
        const prev = addDaysKey(yesterday, -1);
        return {
          fromKey: yesterday,
          toKey: yesterday,
          prevFromKey: prev,
          prevToKey: prev,
          prevLabel: `vs ${formatDateShort(prev)}`,
          dateError: '',
        };
      }
      if (range === 'last7') {
        const f = addDaysKey(today, -7);
        const t = yesterday;
        const pf = addDaysKey(today, -14);
        const pt = addDaysKey(today, -8);
        return {
          fromKey: f,
          toKey: t,
          prevFromKey: pf,
          prevToKey: pt,
          prevLabel: `vs ${formatMonthDay(pf)}–${formatMonthDay(pt)}`,
          dateError: '',
        };
      }
      if (range === 'last14') {
        const f = addDaysKey(today, -14);
        const t = yesterday;
        return {
          fromKey: f,
          toKey: t,
          prevFromKey: addDaysKey(today, -28),
          prevToKey: addDaysKey(today, -15),
          prevLabel: 'vs prejšnjih 14 dni',
          dateError: '',
        };
      }
      const customError = customRangeError(customFrom, customTo, today);
            if (customError) {
              return {
                fromKey: customFrom,
                toKey: customFrom,
                prevFromKey: customFrom,
                prevToKey: customFrom,
                prevLabel: '',
                dateError: customError,
              };
            }
            return {
        fromKey: customFrom,
        toKey: customTo,
        prevFromKey: addDaysKey(customFrom, -7),
        prevToKey: addDaysKey(customTo, -7),
        prevLabel: 'vs prejšnji teden',
        dateError: '',
      };
    }, [range, today, yesterday, customFrom, customTo]);

  const current = useMemo(
    () => computePeriodReport(allOrders, fromKey, toKey, menuItems, categories),
    [allOrders, fromKey, toKey, menuItems, categories]
  );

  const previous = useMemo(
    () =>
      computePeriodReport(
        allOrders,
        prevFromKey,
        prevToKey,
        menuItems,
        categories
      ),
    [allOrders, prevFromKey, prevToKey, menuItems, categories]
  );

  const openOrdersToday = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.serviceStatus !== 'closed' &&
          o.serviceStatus !== 'canceled' &&
          o.lines.some((l) => !l.voided)
      ),
    [orders]
  );

  const paidUnclosed = useMemo(
    () => paidUnclosedOrdersInRange(allOrders, fromKey, toKey),
    [allOrders, fromKey, toKey]
  );

  const paidUnclosedCents = useMemo(
    () => paidUnclosed.reduce((sum, o) => sum + o.amountPaidCents, 0),
    [paidUnclosed]
  );

  const operatorRows = useMemo(
    () => buildOperatorSalesRows(closedOrdersInRange(allOrders, fromKey, toKey)),
    [allOrders, fromKey, toKey]
  );

  const downloadCsv = (csv: string, fileName: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    downloadCsv(
      generateReportCSV(allOrders, fromKey, toKey, menuItems, categories),
      `porocilo_blagajna_${fromKey}_${toKey}.csv`
    );
  };

  const handleExportOperatorCSV = () => {
    downloadCsv(
      generateOperatorReportCSV(allOrders, fromKey, toKey),
      `porocilo_operaterji_${fromKey}_${toKey}.csv`
    );
  };

  const kpis = [
    {
      label: 'Neto prodaja',
      value: formatCents(current.netCents),
      delta: percentDelta(current.netCents, previous.netCents),
      invertGood: false,
    },
    {
      label: 'Računi',
      value: String(current.checks),
      delta: percentDelta(current.checks, previous.checks),
      invertGood: false,
    },
    {
      label: 'Gosti',
      value: String(current.covers),
      delta: percentDelta(current.covers, previous.covers),
      invertGood: false,
    },
    {
      label: 'Povprečni račun',
      value: formatCents(current.avgCheckCents),
      delta: percentDelta(current.avgCheckCents, previous.avgCheckCents),
      invertGood: false,
    },
    {
      label: 'Bruto prodaja',
      value: formatCents(current.grossCents),
      delta: percentDelta(current.grossCents, previous.grossCents),
      invertGood: false,
    },
    {
      label: 'Popusti in gratis',
      value: formatCents(current.discountsTotalCents),
      delta: percentDelta(current.discountsTotalCents, previous.discountsTotalCents),
      invertGood: true,
    },
    {
      label: 'Povprečno na gosta',
      value: formatCents(current.avgCoverCents),
      delta: percentDelta(current.avgCoverCents, previous.avgCoverCents),
      invertGood: false,
    },
    {
      label: 'Obrati miz',
      value: formatNumberSl(current.tableTurns),
      delta: percentDelta(current.tableTurns, previous.tableTurns),
      invertGood: false,
    },
  ];

  const busiestHour = useMemo(() => {
    let best = current.hourly[0];
    for (const h of current.hourly) {
      if (h.avgNetCents > best.avgNetCents) best = h;
    }
    const totalHourly = current.hourly.reduce((s, h) => s + h.avgNetCents, 0);
    const pct = totalHourly > 0 ? Math.round((best.avgNetCents * 100) / totalHourly) : 0;
    return { hour: best.hour, avgNetCents: best.avgNetCents, pct };
  }, [current.hourly]);

  const totalTenders = current.cardPaymentsCents + current.cashPaymentsCents;
  const cardPct = totalTenders > 0 ? Math.round((current.cardPaymentsCents * 100) / totalTenders) : 0;
  const cashPct = totalTenders > 0 ? 100 - cardPct : 0;

  const topSellers =
    topMetric === 'qty' ? current.topSellersByQty : current.topSellersByRev;

  const discountRows = [
    { label: 'Vesela ura', count: closedOrdersInRange(allOrders, fromKey, toKey).filter((o) => o.happyHourCents > 0).length, amount: current.happyHourCents, isDanger: false },
    { label: 'Popusti na postavke', count: closedOrdersInRange(allOrders, fromKey, toKey).filter((o) => o.lineDiscountCents - o.happyHourCents > 0).length, amount: current.itemDiscountCents, isDanger: false },
    { label: 'Gratis', count: current.compReasons.reduce((s, r) => s + r.count, 0), amount: current.compCents, isDanger: true },
    { label: 'Popusti osebja', count: closedOrdersInRange(allOrders, fromKey, toKey).filter((o) => o.orderDiscounts.some((d) => d.source === 'manual')).length, amount: current.staffDiscountCents, isDanger: false },
    { label: 'Kuponi', count: closedOrdersInRange(allOrders, fromKey, toKey).filter((o) => o.orderDiscounts.some((d) => d.source === 'coupon')).length, amount: current.couponDiscountCents, isDanger: false },
    { label: 'Stornacije (po pošiljanju)', count: current.voidsCount, amount: current.voidsCents, isDanger: true },
  ];

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="pb-4 border-b border-[#DEDFD8] flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div>
          <h1
            id="view-title"
            tabIndex={-1}
            className="font-serif font-semibold text-[24px] leading-tight text-[#282824] focus:outline-none"
          >
            Poročila
          </h1>
          <p className="mt-1 text-[13px] text-[#63635D]">
            Prodaja, sestava jedi in načini plačila zaključenih računov. Odprti računi se upoštevajo po zaključku.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-[#DEDFD8] bg-white p-0.5 gap-0.5">
            {(
              [
                { id: 'today', label: 'Danes' },
                { id: 'yesterday', label: 'Včeraj' },
                { id: 'last7', label: 'Zadnjih 7 dni' },
                { id: 'last14', label: 'Zadnjih 14 dni' },
                { id: 'custom', label: 'Po meri' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={range === opt.id}
                onClick={() => setRange(opt.id)}
                className={`h-10 px-3 rounded-md text-[13px] font-semibold ${
                  range === opt.id
                    ? 'bg-[#282824] text-white'
                    : 'text-[#282824] hover:bg-[#F7F6F3]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={Boolean(dateError)}
            onClick={handleExportCSV}
            className="h-11 px-3.5 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Izvozi CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setZOpen(true)}
            className="h-11 px-4 rounded-lg bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            <span>Z-poročilo</span>
          </button>
        </div>
      </div>

      {range === 'custom' && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-[13px] font-semibold text-[#282824] flex items-center gap-2">
            Od
            <input
              type="date"
              min={minDate}
              max={today}
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="h-11 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
            />
          </label>
          <label className="text-[13px] font-semibold text-[#282824] flex items-center gap-2">
            Do
            <input
              type="date"
              min={minDate}
              max={today}
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="h-11 px-3 rounded-[6px] border border-[#DEDFD8] bg-white text-[13px]"
            />
          </label>
          {dateError && <p role="alert" className="text-[12px] text-[#AD3030]">{dateError}</p>}
        </div>
      )}

      <p className="mt-3 text-[13px] text-[#63635D]">
        {formatDateShort(fromKey)} – {formatDateShort(toKey)} · {current.checks} {pluralClosedInvoices(current.checks)} · primerjava {prevLabel}
      </p>

      {paidUnclosed.length > 0 && (
        <div
          role="note"
          data-testid="paid-unclosed-notice"
          className="mt-3 rounded-lg border border-[#825400]/30 bg-[#FFF2D1] px-3.5 py-2.5 text-[13px] leading-snug text-[#825400]"
        >
          {paidUnclosedNotice(paidUnclosed.length, paidUnclosedCents)}
        </div>
      )}

      {/* 8 KPI cards */}
      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((k) => {
          const isGood = k.invertGood
            ? k.delta.direction === 'down'
            : k.delta.direction === 'up';
          const isBad = k.invertGood
            ? k.delta.direction === 'up'
            : k.delta.direction === 'down';
          const deltaColor = isGood
            ? 'text-[#256044]'
            : isBad
            ? 'text-[#AD3030]'
            : 'text-[#63635D]';
          const DeltaIcon =
            k.delta.direction === 'up'
              ? TrendingUp
              : k.delta.direction === 'down'
              ? TrendingDown
              : Minus;
          return (
            <div
              key={k.label}
              className="bg-white border border-[#DEDFD8] rounded-[10px] p-4"
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#63635D]">
                {k.label}
              </div>
              <div className="mt-1 font-sans font-bold text-[22px] lg:text-[26px] leading-tight text-[#282824] tabular-nums">
                {k.value}
              </div>
              <div className={`mt-1.5 flex items-center gap-1 text-[12px] font-semibold tabular-nums ${deltaColor}`}>
                <DeltaIcon className="w-3.5 h-3.5" />
                <span>
                  {k.delta.label} {prevLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Chart grid */}
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Sales by hour (8 cols) */}
        <ChartCard
          className="lg:col-span-8"
          title="Prodaja po urah"
          summary={
            current.checks > 0
              ? `Najbolj obremenjena ura: ${formatHourLabel(busiestHour.hour)}, ${formatCents(busiestHour.avgNetCents)}${current.daysCount > 1 ? ' na dan' : ''} (${busiestHour.pct} % prodaje).`
              : 'V tem obdobju ni zabeležene prodaje.'
          }
          isEmpty={current.checks === 0}
          tableContent={
            <table className="w-full text-left border-collapse text-[13px]">
              <caption className="sr-only">Prodaja po urah</caption>
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                <tr>
                  <th scope="col" className="py-2 px-3">Ura</th>
                  <th scope="col" className="py-2 px-3 text-right">Računi</th>
                  <th scope="col" className="py-2 px-3 text-right">
                    {current.daysCount > 1 ? 'Povpr. neto / dan' : 'Neto prodaja'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8] tabular-nums">
                {current.hourly.map((h) => (
                  <tr key={h.hour}>
                    <td className="py-2 px-3 font-medium">{formatHourLabel(h.hour)}</td>
                    <td className="py-2 px-3 text-right">{h.checks}</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatCents(h.avgNetCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <BarChart
            height={240}
            title="Prodaja po urah"
            desc={
              current.daysCount > 1
                ? 'Povprečna neto prodaja na dan po uri odprtja računa.'
                : 'Neto prodaja po uri odprtja računa.'
            }
            data={current.hourly.map((h) => ({
              label: formatHourLabel(h.hour),
              valueCents: h.avgNetCents,
              tooltipTitle: formatHourLabel(h.hour),
              checks: h.checks,
            }))}
          />
        </ChartCard>

        {/* Tenders (4 cols) */}
        <ChartCard
          className="lg:col-span-4"
          title="Plačila"
          summary={`Kartica ${cardPct} %, gotovina ${cashPct} % (št. plačil: ${current.cardPaymentsCount + current.cashPaymentsCount}).`}
          isEmpty={current.checks === 0}
          footerContent={
            <div className="space-y-2 text-[13px] tabular-nums">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                  <tr>
                    <th className="py-1.5">Način</th>
                    <th className="py-1.5 text-right">Št.</th>
                    <th className="py-1.5 text-right">Znesek</th>
                    <th className="py-1.5 text-right">Delež</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8]">
                  <tr>
                    <td className="py-1.5 font-medium flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#282824]" />
                      Kartica (demo)
                    </td>
                    <td className="py-1.5 text-right">{current.cardPaymentsCount}</td>
                    <td className="py-1.5 text-right font-semibold">{formatCents(current.cardPaymentsCents)}</td>
                    <td className="py-1.5 text-right">{cardPct} %</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-medium flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#3D580B]" />
                      Gotovina
                    </td>
                    <td className="py-1.5 text-right">{current.cashPaymentsCount}</td>
                    <td className="py-1.5 text-right font-semibold">{formatCents(current.cashPaymentsCents)}</td>
                    <td className="py-1.5 text-right">{cashPct} %</td>
                  </tr>
                  {current.cardTipsCents > 0 && (
                    <tr>
                      <td className="py-1.5 font-medium text-[#63635D]">Napitnine (kartica)</td>
                      <td className="py-1.5 text-right">—</td>
                      <td className="py-1.5 text-right font-semibold">{formatCents(current.cardTipsCents)}</td>
                      <td className="py-1.5 text-right">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="text-[12px] text-[#63635D] pt-1">
                Vračila: {current.refundsCount} · −{formatCents(current.refundsCents)}
              </div>
            </div>
          }
          tableContent={
            <table className="w-full text-left border-collapse text-[13px] tabular-nums">
              <caption className="sr-only">Povzetek plačil</caption>
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                <tr>
                  <th scope="col" className="py-2 px-3">Način</th>
                  <th scope="col" className="py-2 px-3 text-right">Plačila</th>
                  <th scope="col" className="py-2 px-3 text-right">Znesek</th>
                  <th scope="col" className="py-2 px-3 text-right">Delež</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                <tr>
                  <td className="py-2 px-3 font-medium">Kartica (demo)</td>
                  <td className="py-2 px-3 text-right">{current.cardPaymentsCount}</td>
                  <td className="py-2 px-3 text-right font-semibold">{formatCents(current.cardPaymentsCents)}</td>
                  <td className="py-2 px-3 text-right">{cardPct} %</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Gotovina</td>
                  <td className="py-2 px-3 text-right">{current.cashPaymentsCount}</td>
                  <td className="py-2 px-3 text-right font-semibold">{formatCents(current.cashPaymentsCents)}</td>
                  <td className="py-2 px-3 text-right">{cashPct} %</td>
                </tr>
              </tbody>
            </table>
          }
        >
          <StackedBar
            height={32}
            title="Razdelitev plačil"
            desc={`Kartica ${cardPct} % in gotovina ${cashPct} %.`}
            segments={[
              { label: 'Kartica', value: current.cardPaymentsCents, percent: cardPct, color: '#282824' },
              { label: 'Gotovina', value: current.cashPaymentsCents, percent: cashPct, color: '#3D580B' },
            ]}
          />
        </ChartCard>

        {/* Top sellers (6 cols) */}
        <ChartCard
          className="lg:col-span-6"
          title="Najbolje prodajano"
          summary={
            topSellers[0]
              ? `${topSellers[0].name} vodi z ${topSellers[0].quantity} prodanimi (${formatCents(topSellers[0].netCents)}).`
              : 'Ni prodanih artiklov.'
          }
          isEmpty={current.checks === 0}
          headerExtra={
            <div className="inline-flex rounded-lg border border-[#DEDFD8] bg-white p-0.5">
              <button
                type="button"
                aria-pressed={topMetric === 'qty'}
                onClick={() => setTopMetric('qty')}
                className={`h-9 px-2.5 rounded-md text-[12px] font-semibold ${
                  topMetric === 'qty' ? 'bg-[#282824] text-white' : 'text-[#282824]'
                }`}
              >
                Po količini
              </button>
              <button
                type="button"
                aria-pressed={topMetric === 'rev'}
                onClick={() => setTopMetric('rev')}
                className={`h-9 px-2.5 rounded-md text-[12px] font-semibold ${
                  topMetric === 'rev' ? 'bg-[#282824] text-white' : 'text-[#282824]'
                }`}
              >
                Po prihodku
              </button>
            </div>
          }
          tableContent={
            <table className="w-full text-left border-collapse text-[13px] tabular-nums">
              <caption className="sr-only">Najbolje prodajani artikli</caption>
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                <tr>
                  <th scope="col" className="py-2 px-3">Artikel</th>
                  <th scope="col" className="py-2 px-3 text-right">Prodano</th>
                  <th scope="col" className="py-2 px-3 text-right">Cena</th>
                  <th scope="col" className="py-2 px-3 text-right">Neto prihodek</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {topSellers.map((it) => (
                  <tr key={it.menuItemId}>
                    <td className="py-2 px-3 font-medium">{it.name}</td>
                    <td className="py-2 px-3 text-right">{it.quantity}</td>
                    <td className="py-2 px-3 text-right">{formatCents(it.unitPriceCents ?? 0)}</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatCents(it.netCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HBarChart
            title="Najbolje prodajano"
            desc="Prvih 10 artiklov na meniju. Cena je cena v jedilniku; neto prihodek se lahko razlikuje zaradi popustov in dodatkov."
            rows={topSellers.map((it) => ({
              label: it.name,
              value: topMetric === 'qty' ? it.quantity : it.netCents,
              valueText: `${it.quantity} kos · cena ${formatCents(it.unitPriceCents ?? 0)} · ${formatCents(it.netCents)}`,
            }))}
          />
        </ChartCard>

        {/* Category mix (6 cols) */}
        <ChartCard
          className="lg:col-span-6"
          title="Sestava po kategorijah"
          summary="Neto prihodek po petih kategorijah jedilnika."
          isEmpty={current.checks === 0}
          footerContent={
            <table className="w-full text-left border-collapse text-[13px] tabular-nums">
              <thead className="border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                <tr>
                  <th className="py-1.5">Kategorija</th>
                  <th className="py-1.5 text-right">Artikli</th>
                  <th className="py-1.5 text-right">Neto prihodek</th>
                  <th className="py-1.5 text-right">Delež</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {current.categoryMix.map((c) => (
                  <tr key={c.categoryId}>
                    <td className="py-1.5 font-medium flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[c.categoryId] || '#3D580B' }}
                      />
                      <span>{c.categoryName}</span>
                    </td>
                    <td className="py-1.5 text-right">{c.itemsSold}</td>
                    <td className="py-1.5 text-right font-semibold">{formatCents(c.netCents)}</td>
                    <td className="py-1.5 text-right">{c.sharePercent} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
          tableContent={
            <table className="w-full text-left border-collapse text-[13px] tabular-nums">
              <caption className="sr-only">Sestava po kategorijah</caption>
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                <tr>
                  <th scope="col" className="py-2 px-3">Kategorija</th>
                  <th scope="col" className="py-2 px-3 text-right">Prodani artikli</th>
                  <th scope="col" className="py-2 px-3 text-right">Neto prihodek</th>
                  <th scope="col" className="py-2 px-3 text-right">Delež</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {current.categoryMix.map((c) => (
                  <tr key={c.categoryId}>
                    <td className="py-2 px-3 font-medium">{c.categoryName}</td>
                    <td className="py-2 px-3 text-right">{c.itemsSold}</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatCents(c.netCents)}</td>
                    <td className="py-2 px-3 text-right">{c.sharePercent} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <StackedBar
            height={40}
            title="Sestava po kategorijah"
            desc="Delež neto prodaje po kategorijah."
            segments={current.categoryMix.map((c) => ({
              label: c.categoryName,
              value: c.netCents,
              percent: c.sharePercent,
              color: CATEGORY_COLORS[c.categoryId] || '#3D580B',
            }))}
          />
        </ChartCard>

        {/* Daily net (12 cols, >= 2 days) */}
        {current.daysCount >= 2 && (
          <ChartCard
            className="lg:col-span-12"
            title="Dnevna neto prodaja"
            summary={`V ${current.daysCount} dneh v izbranem obdobju.`}
            isEmpty={current.checks === 0}
            tableContent={
              <table className="w-full text-left border-collapse text-[13px] tabular-nums">
                <caption className="sr-only">Dnevna neto prodaja</caption>
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                  <tr>
                    <th scope="col" className="py-2 px-3">Datum</th>
                    <th scope="col" className="py-2 px-3 text-right">Računi</th>
                    <th scope="col" className="py-2 px-3 text-right">Neto prodaja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8]">
                  {current.dailyNet.map((d) => (
                    <tr key={d.dateKey}>
                      <td className="py-2 px-3 font-medium">{d.dateLabel}</td>
                      <td className="py-2 px-3 text-right">{d.checks}</td>
                      <td className="py-2 px-3 text-right font-semibold">{formatCents(d.netCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          >
            <LineChart
              height={220}
              title="Dnevna neto prodaja"
              desc="Trend dnevne neto prodaje."
              data={current.dailyNet.map((d) => ({
                label: formatMonthDay(d.dateKey),
                valueCents: d.netCents,
                checks: d.checks,
              }))}
            />
          </ChartCard>
        )}

        {/* Sales by operator (12 cols) */}
        <section className="lg:col-span-12 bg-white border border-[#DEDFD8] rounded-[12px] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <h2 className="font-sans font-semibold text-[17px] text-[#282824]">
                Prodaja po operaterjih
              </h2>
              <p className="mt-0.5 text-[13px] text-[#63635D]">
                Zaključeni računi v izbranem obdobju po operaterju, ki je izdal račun (vključno s storni).
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportOperatorCSV}
              disabled={operatorRows.length === 0 || Boolean(dateError)}
              className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[12px] font-medium flex items-center gap-1.5 hover:bg-[#ecebe6] transition-colors disabled:opacity-40 shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Izvozi CSV
            </button>
          </div>

          {operatorRows.length === 0 ? (
            <p className="text-[13px] text-[#63635D]">V izbranem obdobju ni zaključenih računov.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] tabular-nums min-w-[720px]">
                <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                  <tr>
                    <th className="py-2.5 px-3">Operater</th>
                    <th className="py-2.5 px-3 text-right">Računi</th>
                    <th className="py-2.5 px-3 text-right">Neto prodaja</th>
                    <th className="py-2.5 px-3 text-right">Gotovina</th>
                    <th className="py-2.5 px-3 text-right">Kartica</th>
                    <th className="py-2.5 px-3 text-right">Napitnine</th>
                    <th className="py-2.5 px-3 text-right">Vračila</th>
                    <th className="py-2.5 px-3 text-right">Povp. račun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDFD8]">
                  {operatorRows.map((row) => (
                    <tr key={row.operatorId}>
                      <td className="py-2.5 px-3 font-medium text-[#282824]">{row.operatorName}</td>
                      <td className="py-2.5 px-3 text-right">{row.checks}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#282824]">
                        {formatCents(row.netCents)}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatCents(row.cashCents)}</td>
                      <td className="py-2.5 px-3 text-right">{formatCents(row.cardCents)}</td>
                      <td className="py-2.5 px-3 text-right">{formatCents(row.tipsCents)}</td>
                      <td className="py-2.5 px-3 text-right text-[#AD3030]">
                        {row.refundsCents > 0 ? formatCents(row.refundsCents) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatCents(row.avgCheckCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Discounts, comps & voids (12 cols) */}
        <section className="lg:col-span-12 bg-white border border-[#DEDFD8] rounded-[12px] p-5 space-y-4">
          <div>
            <h2 className="font-sans font-semibold text-[17px] text-[#282824]">
              Popusti, gratis in stornacije
            </h2>
            <p className="mt-0.5 text-[13px] text-[#63635D]">
              Znižanja od bruto prodaje ter postavke, stornirane po pošiljanju v kuhinjo.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px] tabular-nums min-w-[540px]">
              <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                <tr>
                  <th className="py-2.5 px-3">Vrsta</th>
                  <th className="py-2.5 px-3 text-right">Št.</th>
                  <th className="py-2.5 px-3 text-right">Znesek</th>
                  <th className="py-2.5 px-3 text-right">% bruto</th>
                  <th className="py-2.5 px-3 w-[140px]">Delež</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDFD8]">
                {discountRows.map((row) => {
                  const pct =
                    current.grossCents > 0
                      ? formatFixedSl((row.amount * 100) / current.grossCents, 1)
                      : '0,0';
                  const barW =
                    current.grossCents > 0
                      ? Math.min(100, Math.round((row.amount / Math.max(1, current.discountsTotalCents + current.voidsCents)) * 100))
                      : 0;
                  return (
                    <tr key={row.label}>
                      <td className="py-2.5 px-3 font-medium text-[#282824]">{row.label}</td>
                      <td className="py-2.5 px-3 text-right">{row.count}</td>
                      <td className={`py-2.5 px-3 text-right font-semibold ${row.isDanger ? 'text-[#AD3030]' : 'text-[#282824]'}`}>
                        {formatCents(row.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#63635D]">{pct} %</td>
                      <td className="py-2.5 px-3">
                        <div className="w-[120px] h-2 rounded bg-[#F7F6F3] overflow-hidden">
                          <div
                            className={`h-full rounded ${row.isDanger ? 'bg-[#AD3030]' : 'bg-[#3D580B]'}`}
                            style={{ width: `${barW}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            <div className="border border-[#DEDFD8] rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                Razlogi za gratis
              </div>
              {current.compReasons.length === 0 ? (
                <p className="p-3 text-[13px] text-[#63635D]">V tem obdobju ni gratis postavk.</p>
              ) : (
                <table className="w-full text-left border-collapse text-[13px] tabular-nums">
                  <tbody className="divide-y divide-[#DEDFD8]">
                    {current.compReasons.map((r) => (
                      <tr key={r.reason}>
                        <td className="py-2 px-3 font-medium">{r.reason}</td>
                        <td className="py-2 px-3 text-right text-[#63635D]">{r.count}</td>
                        <td className="py-2 px-3 text-right font-semibold text-[#AD3030]">
                          {formatCents(r.amountCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="border border-[#DEDFD8] rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] font-semibold text-[#63635D]">
                Razlogi za stornacijo
              </div>
              {current.voidReasons.length === 0 ? (
                <p className="p-3 text-[13px] text-[#63635D]">V tem obdobju ni stornacij.</p>
              ) : (
                <table className="w-full text-left border-collapse text-[13px] tabular-nums">
                  <tbody className="divide-y divide-[#DEDFD8]">
                    {current.voidReasons.map((r) => (
                      <tr key={r.reason}>
                        <td className="py-2 px-3 font-medium">{r.reason}</td>
                        <td className="py-2 px-3 text-right text-[#63635D]">{r.count}</td>
                        <td className="py-2 px-3 text-right font-semibold text-[#AD3030]">
                          {formatCents(r.amountCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>

        {/* Accounting Exports (12 cols) */}
        <section className="lg:col-span-12">
          <AccountingExportsSection
            orders={allOrders}
            deliveryNotes={deliveryNotes}
            menuItems={menuItems}
            settings={settings}
            onShowToast={onShowToast || (() => {})}
          />
        </section>
      </div>

      <ZReportModal
        open={zOpen}
        initialDateKey={initialZOpen ? today : null}
        allOrders={allOrders}
        openOrders={openOrdersToday}
        shifts={shifts}
        menuItems={menuItems}
        categories={categories}
        settings={settings}
        onClose={() => setZOpen(false)}
      />
    </div>
  );
}
