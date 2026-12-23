import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BadgePercent,
  Boxes,
  CalendarClock,
  ChartColumn,
  CheckCheck,
  ChefHat,
  ChevronRight,
  Clock,
  Grid2x2,
  ListOrdered,
  ReceiptText,
  Settings,
  Split,
  SquareAsterisk,
  Undo2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ActiveNav,
  Category,
  MenuItem,
  Order,
  RestaurantSettings,
  Shift,
} from '../../types';
import { getLandingStats } from '../../lib/landingStats';
import { buildZReport } from '../../lib/reports';
import { formatHourLabel } from '../../lib/time';
import { formatCents } from '../../lib/totals';
import { DishImage, StationChip } from '../DishImage';
import { BarChart } from '../reports/BarChart';
import { ChartCard } from '../reports/ChartCard';
import { ZReportBody } from '../reports/ZReportBody';
import { KdsTicketCard } from '../kitchen/KdsTicketCard';
import { LandingDemo } from './LandingDemo';
import { KdsTicket } from '../../lib/kds';

interface LandingProps {
  orderHistory: Order[];
  orders: Order[];
  menuItems: MenuItem[];
  categories: Category[];
  shifts: Shift[];
  settings: RestaurantSettings;
  onNavigate: (nav: ActiveNav) => void;
}

const INDEX_ITEMS: Array<{
  nav: ActiveNav;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { nav: 'register', label: 'Blagajna', desc: 'Slikovne kartice, dodatki, zadržani računi, deljeno plačilo.', icon: SquareAsterisk },
  { nav: 'orders', label: 'Naročila', desc: 'Vsi računi, časovnica, vračila in izpis računov.', icon: ReceiptText },
  { nav: 'kitchen', label: 'Kuhinjski zaslon', desc: 'Listki po postajah, časovniki, zaključevanje, priklic.', icon: ChefHat },
  { nav: 'tables', label: 'Mize', desc: 'Tloris, posedanje gostov, prenosi in pospravljanje.', icon: Grid2x2 },
  { nav: 'reservations', label: 'Rezervacije', desc: 'Dnevni časovni trak in čakalna lista s časom čakanja.', icon: CalendarClock },
  { nav: 'menu', label: 'Jedilnik', desc: 'Jedi, cene z DDV, dodatki, fotografije, razprodano.', icon: UtensilsCrossed },
  { nav: 'inventory', label: 'Zaloga', desc: 'Porcije na zalogi, minimalna zaloga, samodejna ustavitev.', icon: Boxes },
  { nav: 'discounts', label: 'Popusti', desc: 'Vesela ura, kuponi in gratis s PIN kodo vodje.', icon: BadgePercent },
  { nav: 'customers', label: 'Stranke', desc: 'Opombe o gostih, obiski in poraba.', icon: Users },
  { nav: 'reports', label: 'Poročila', desc: 'Prodaja po urah, sestava jedi, plačila in Z-poročilo.', icon: ChartColumn },
  { nav: 'shifts', label: 'Izmene', desc: 'Začetni polog, pologi in dvigi, razlika v blagajni.', icon: Clock },
  { nav: 'settings', label: 'Nastavitve', desc: 'DDV, postrežnina, računi, osebje in podatki.', icon: Settings },
];

function LandingPhoto({
  src,
  srcSet,
  alt,
  aspectClass,
  sizes,
  width,
  height,
  className = '',
}: {
  src: string;
  srcSet?: string;
  alt: string;
  aspectClass: string;
  sizes: string;
  width: number;
  height: number;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);
  return (
    <div className={`bg-[#EFE9DF] rounded-[12px] overflow-hidden ${aspectClass} ${className}`}>
      {!errored ? (
        <img
          src={src}
          srcSet={srcSet}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          loading="lazy"
          decoding="async"
          onError={() => setErrored(true)}
          className="w-full h-full object-cover block"
          style={{ objectPosition: '50% 50%' }}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="w-full h-full flex items-center justify-center p-6 text-center"
        >
          <span className="font-serif italic text-[16px] text-[#63635D]">{alt}</span>
        </div>
      )}
    </div>
  );
}

export function Landing({
  orderHistory,
  orders,
  menuItems,
  categories,
  shifts,
  settings,
  onNavigate,
}: LandingProps) {
  const shouldReduceMotion = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [tickSec, setTickSec] = useState(0);
  const salesCardRef = useRef<HTMLDivElement>(null);
  const [salesCardHeight, setSalesCardHeight] = useState<number>(0);

  useEffect(() => {
    const el = salesCardRef.current;
    if (!el) return;

    const update = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setSalesCardHeight(h);
    };

    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [orderHistory.length]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setTickSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [shouldReduceMotion]);

  const stats = useMemo(
    () =>
      getLandingStats(
        orderHistory,
        orders,
        menuItems,
        categories,
        shifts,
        settings
      ),
    [orderHistory, orders, menuItems, categories, shifts, settings]
  );

  const yesterdayZReport = useMemo(
    () =>
      buildZReport(
        stats.yesterdayZ.dateKey,
        [...orderHistory, ...orders],
        shifts,
        menuItems,
        categories,
        settings
      ),
    [stats.yesterdayZ.dateKey, orderHistory, orders, shifts, menuItems, categories, settings]
  );

  const menuMap = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );

  const wallTiles = useMemo(
    () =>
      ['item-8', 'item-2', 'item-7', 'item-27', 'item-29', 'item-23']
        .map((id) => menuMap.get(id))
        .filter((m): m is MenuItem => Boolean(m)),
    [menuMap]
  );

  // Static-markup KDS tickets for section 5.6
  const kdsNow = useMemo(() => new Date(), []);
  const previewTickets: KdsTicket[] = useMemo(() => {
    const mkTime = (baseSec: number) =>
      new Date(kdsNow.getTime() - (baseSec + (shouldReduceMotion ? 0 : tickSec)) * 1000).toISOString();
    return [
      {
        id: 'prev-1',
        orderId: 'p1',
        orderNumber: 'RAC-1041',
        orderType: 'dine_in',
        tableNumber: 2,
        guestCount: 2,
        operatorInitials: 'MN',
        station: 'cold',
        sentAt: mkTime(3 * 60 + 12),
        prepNote: '',
        active: true,
        latestBumpedAt: null,
        lines: [
          {
            id: 'pl-1',
            menuItemId: 'item-2',
            nameSnapshot: menuMap.get('item-2')?.name || 'Burrata s češnjevim paradižnikom',
            basePriceCentsSnapshot: 1450,
            quantity: 1,
            selectedModifiers: [],
            unitPriceCentsSnapshot: 1450,
            lineTotalCents: 1450,
            station: 'cold',
            addedAt: mkTime(200),
            sent: true,
            sentAt: mkTime(192),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
          {
            id: 'pl-2',
            menuItemId: 'item-7',
            nameSnapshot: menuMap.get('item-7')?.name || 'Ročno valjani tagliatelle',
            basePriceCentsSnapshot: 2200,
            quantity: 1,
            selectedModifiers: [],
            unitPriceCentsSnapshot: 2200,
            lineTotalCents: 2200,
            station: 'grill',
            addedAt: mkTime(200),
            sent: true,
            sentAt: mkTime(192),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
        ],
      },
      {
        id: 'prev-2',
        orderId: 'p2',
        orderNumber: 'RAC-1040',
        orderType: 'dine_in',
        tableNumber: 12,
        guestCount: 3,
        operatorInitials: 'LK',
        station: 'grill',
        sentAt: mkTime(9 * 60 + 41),
        prepNote: '',
        active: true,
        latestBumpedAt: null,
        lines: [
          {
            id: 'pl-3',
            menuItemId: 'item-9',
            nameSnapshot: menuMap.get('item-9')?.name || 'Pečeni losos na ponvi',
            basePriceCentsSnapshot: 2850,
            quantity: 1,
            selectedModifiers: [],
            unitPriceCentsSnapshot: 2850,
            lineTotalCents: 2850,
            station: 'grill',
            addedAt: mkTime(600),
            sent: true,
            sentAt: mkTime(581),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
          {
            id: 'pl-4',
            menuItemId: 'item-12',
            nameSnapshot: menuMap.get('item-12')?.name || 'Rižota z gozdnimi gobami',
            basePriceCentsSnapshot: 2100,
            quantity: 1,
            selectedModifiers: [],
            unitPriceCentsSnapshot: 2100,
            lineTotalCents: 2100,
            station: 'grill',
            addedAt: mkTime(600),
            sent: true,
            sentAt: mkTime(581),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
        ],
      },
      {
        id: 'prev-3',
        orderId: 'p3',
        orderNumber: 'RAC-1039',
        orderType: 'dine_in',
        tableNumber: 6,
        guestCount: 5,
        operatorInitials: 'AZ',
        station: 'grill',
        sentAt: mkTime(16 * 60 + 5),
        prepNote: '',
        active: true,
        latestBumpedAt: null,
        lines: [
          {
            id: 'pl-5',
            menuItemId: 'item-8',
            nameSnapshot: menuMap.get('item-8')?.name || 'Zorjen ribeye steak 300g',
            basePriceCentsSnapshot: 3800,
            quantity: 2,
            selectedModifiers: [
              { groupId: 'mod-steak-temp', groupName: 'Stopnja pečenosti', optionId: 'opt-med-rare', optionName: 'Srednje pečeno', priceDeltaCents: 0 },
            ],
            unitPriceCentsSnapshot: 3800,
            lineTotalCents: 7600,
            station: 'grill',
            addedAt: mkTime(990),
            sent: true,
            sentAt: mkTime(965),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
          {
            id: 'pl-6',
            menuItemId: 'item-11',
            nameSnapshot: menuMap.get('item-11')?.name || 'Pečen piščanec',
            basePriceCentsSnapshot: 2500,
            quantity: 1,
            selectedModifiers: [],
            unitPriceCentsSnapshot: 2500,
            lineTotalCents: 2500,
            station: 'grill',
            addedAt: mkTime(990),
            sent: true,
            sentAt: mkTime(965),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
          {
            id: 'pl-7',
            menuItemId: 'item-14',
            nameSnapshot: menuMap.get('item-14')?.name || 'Hrustljava račja bedra confit',
            basePriceCentsSnapshot: 3100,
            quantity: 1,
            selectedModifiers: [],
            unitPriceCentsSnapshot: 3100,
            lineTotalCents: 3100,
            station: 'grill',
            addedAt: mkTime(990),
            sent: true,
            sentAt: mkTime(965),
            bumpedAt: null,
            voided: false,
            voidReason: null,
            voidedAt: null,
            lineNote: '',
            lineDiscountType: 'none',
            lineDiscountKind: null,
            lineDiscountValue: 0,
            lineDiscountLabel: null,
            lineDiscountRuleId: null,
            lineDiscountCents: 0,
            compReason: null,
            approvedBy: null,
          },
        ],
      },
    ];
  }, [kdsNow, menuMap, shouldReduceMotion, tickSec]);

  const scrollToSection = (sectionId: string, headingId?: string) => {
    const sec = document.getElementById(sectionId);
    if (sec) {
      sec.scrollIntoView({ behavior: shouldReduceMotion ? 'auto' : 'smooth' });
      if (headingId) {
        window.setTimeout(() => {
          document.getElementById(headingId)?.focus({ preventScroll: true });
        }, 300);
      }
    }
  };

  const sectionPad = 'py-12 md:py-16 lg:py-[72px] xl:py-24 px-5 md:px-6 lg:px-8 xl:px-10';
  const containerCls = 'max-w-[1200px] mx-auto';
  const h2Cls =
    'font-serif font-semibold text-[28px] leading-[32px] md:text-[32px] md:leading-[36px] lg:text-[40px] lg:leading-[44px] tracking-[-0.015em] text-[#282824]';

  const nextOrdStr = `${settings.receiptPrefix}${settings.nextReceiptNumber}`;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#282824]">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#3D580B] focus:text-white focus:font-semibold"
      >
        Preskoči na vsebino
      </a>

      {/* 5.2 Sticky Top Bar */}
      <header
        className={`sticky top-0 z-30 h-16 px-5 md:px-6 lg:px-8 xl:px-10 transition-colors ${
          scrolled ? 'border-b border-[#DEDFD8]' : 'border-b border-transparent'
        }`}
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(8px)',
        }}
      >
        <div className="max-w-[1200px] mx-auto h-full flex items-center justify-between gap-4">
          <a
            href="#/"
            className="inline-flex items-baseline gap-2 font-serif font-bold text-[22px] text-[#282824] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] focus-visible:ring-offset-2 rounded"
          >
            <span>markecpos</span>
            <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[#3D580B]">
              POS
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Razdelki strani">
            {[
              { label: 'Blagajna', sec: 'register-preview', h: 'view-title' },
              { label: 'Kuhinja', sec: 'kitchen-preview', h: 'kitchen-h2' },
              { label: 'Poročila', sec: 'reports-preview', h: 'reports-h2' },
              { label: 'Vse funkcije', sec: 'included', h: 'included-h2' },
            ].map((link) => (
              <button
                key={link.sec}
                type="button"
                onClick={() => scrollToSection(link.sec, link.h)}
                className="h-11 font-sans font-medium text-[14px] text-[#282824] hover:underline decoration-[#3D580B] decoration-2 underline-offset-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] rounded"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('register')}
            className="h-11 px-5 rounded-lg bg-[#3D580B] text-white font-sans font-semibold text-[15px] hover:bg-[#314609] active:bg-[#263707] flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] focus-visible:ring-offset-2"
          >
            <span className="hidden md:inline">Odpri blagajno</span>
            <span className="md:hidden">Blagajna</span>
            <ArrowRight className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      <main id="landing-main">
        {/* 5.3 Hero */}
        <section id="register-preview" className={sectionPad}>
          <div className={`${containerCls} grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-start`}>
            <div className="lg:col-span-5">
              <h1
                id="view-title"
                tabIndex={-1}
                className="mt-4 font-serif font-semibold text-[36px] leading-[40px] md:text-[44px] md:leading-[48px] lg:text-[48px] lg:leading-[52px] xl:text-[60px] xl:leading-[62px] tracking-[-0.02em] text-[#282824] focus:outline-none"
              >
                <span className="block">Vnesi naročilo.</span>
                <span className="block">Pošlji v kuhinjo.</span>
                <span className="block">Zaključi dan.</span>
              </h1>
              <p className="mt-5 text-[18px] leading-[28px] text-[#63635D] max-w-[44ch]">
                Slovenska gostinska POS blagajna v brskalniku s podporo za EUR ter stopnji DDV (9,5 % in 22 %). Vključuje slikovno blagajno, kuhinjski zaslon, rezervacije, zalogo, pravila za veselo uro in tiskanje Z-poročil.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="h-12 px-6 rounded-lg bg-[#3D580B] text-white font-sans font-semibold text-[15px] hover:bg-[#314609] active:bg-[#263707] flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] focus-visible:ring-offset-2"
                >
                  <span>Odpri blagajno</span>
                  <ArrowRight className="w-[18px] h-[18px]" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('kitchen-preview', 'kitchen-h2')}
                  className="h-12 px-3 rounded-lg text-[#3D580B] font-sans font-semibold text-[15px] hover:bg-[#EDF3E4] flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]"
                >
                  <ChefHat className="w-[18px] h-[18px]" />
                  <span>Poglej kuhinjski zaslon</span>
                </button>
              </div>

            </div>

            <div className="lg:col-span-7">
              <LandingDemo
                menuItems={menuItems}
                settings={settings}
                nextOrderNumber={nextOrdStr}
              />
            </div>
          </div>
        </section>

        {/* 5.4 Service flow rail */}
        <section className={`${sectionPad} border-t border-[#DEDFD8]`}>
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.42, ease: [0.2, 0.7, 0.2, 1] }}
            className={containerCls}
          >
            <h2 className={`mt-3 ${h2Cls} max-w-[18ch]`}>
              Od sprejema gostov do Z-poročila
            </h2>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-6 lg:grid-cols-5 gap-6 lg:gap-4 relative">
              {[
                {
                  num: '01',
                  label: 'Posedi',
                  copy: 'Rezervirajte mize, ocenite čas čakanja in posedite goste neposredno na nov račun.',
                  span: 'md:col-span-2 lg:col-span-1',
                  fragment: (
                    <div className="p-2.5 rounded-lg border border-[#DEDFD8] bg-white text-[12px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[13px] text-[#282824] tabular-nums">19:30</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF2D1] text-[#825400] text-[11px] font-semibold">
                          Prispel
                        </span>
                      </div>
                      <div className="font-semibold text-[14px] text-[#282824]">Ana Kovač</div>
                      <div className="flex items-center gap-2 text-[#63635D]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> 4
                        </span>
                        <span>· M6</span>
                      </div>
                    </div>
                  ),
                },
                {
                  num: '02',
                  label: 'Vnesi',
                  copy: 'Slikovne kartice, dodatki, opombe in popusti vesele ure, ki se obračunajo samodejno.',
                  span: 'md:col-span-2 lg:col-span-1',
                  fragment: (
                    <div className="p-2.5 rounded-lg border border-[#DEDFD8] bg-white text-[12px] space-y-1 tabular-nums">
                      <div className="flex justify-between gap-2 font-medium text-[#282824]">
                        <span className="truncate">1 × Točeno pivo IPA</span>
                        <span>8,00 €</span>
                      </div>
                      <div className="flex justify-between gap-2 text-[#3D580B] font-semibold text-[11px]">
                        <span>Vesela ura 25 %</span>
                        <span>−2,00 €</span>
                      </div>
                    </div>
                  ),
                },
                {
                  num: '03',
                  label: 'Pošlji',
                  copy: 'Listki potujejo na žar, fritezo, hladno kuhinjo, bar in slaščičarno s časovniki.',
                  span: 'md:col-span-2 lg:col-span-1',
                  fragment: (
                    <div className="rounded-lg border border-[#DEDFD8] bg-[#FFF2D1] overflow-hidden relative px-3 py-2.5 pl-4 flex items-center justify-between">
                      <span className="absolute left-0 top-0 bottom-0 w-1 bg-[#825400]" />
                      <span className="font-semibold text-[13px] text-[#282824]">Žar · M12</span>
                      <span className="font-bold text-[15px] text-[#825400] tabular-nums">09:41</span>
                    </div>
                  ),
                },
                {
                  num: '04',
                  label: 'Plačaj',
                  copy: 'Deljena plačila, vračilo drobiža, kuponi in gratis s PIN kodo vodje.',
                  span: 'md:col-span-3 lg:col-span-1',
                  fragment: (
                    <div className="p-2.5 rounded-lg border border-[#DEDFD8] bg-white text-[12px] space-y-1 tabular-nums">
                      <div className="flex justify-between text-[#282824]">
                        <span>Kartica (demo)</span>
                        <span>44,41 €</span>
                      </div>
                      <div className="flex justify-between text-[#282824]">
                        <span>Gotovina</span>
                        <span>20,00 €</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-[#DEDFD8] font-semibold text-[#63635D]">
                        <span>Vračilo</span>
                        <span>0,00 €</span>
                      </div>
                    </div>
                  ),
                },
                {
                  num: '05',
                  label: 'Zaključi',
                  copy: 'Poročila po urah, jedeh in plačilih ter natisljivo Z-poročilo ob zaključku dneva.',
                  span: 'md:col-span-3 lg:col-span-1',
                  fragment: (
                    <div className="p-2.5 rounded-lg border border-[#DEDFD8] bg-white text-[12px] space-y-1 tabular-nums">
                      <div className="text-[11px] font-bold tracking-[0.08em] uppercase pb-1 border-b border-dashed border-[#DEDFD8]">
                        Z-POROČILO · {stats.yesterdayZ.dateLabel}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#63635D]">Neto prodaja</span>
                        <span className="font-semibold">{formatCents(stats.yesterdayZ.netCents)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#63635D]">Računi</span>
                        <span>{stats.yesterdayZ.checks}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#63635D]">Gosti</span>
                        <span>{stats.yesterdayZ.covers}</span>
                      </div>
                    </div>
                  ),
                },
              ].map((step, i) => (
                <div
                  key={step.num}
                  className={`${step.span} ${
                    i > 0 ? 'lg:border-l lg:border-[#DEDFD8] lg:pl-4' : ''
                  } flex flex-col`}
                >
                  <div className="font-sans font-semibold text-[13px] text-[#3D580B] tabular-nums">
                    {step.num}
                  </div>
                  <h3 className="mt-1 font-serif font-semibold text-[22px] text-[#282824]">
                    {step.label}
                  </h3>
                  <p className="mt-1.5 text-[15px] leading-[22px] text-[#63635D] max-w-[34ch]">
                    {step.copy}
                  </p>
                  <div className="mt-4">{step.fragment}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* 5.5 Menu wall */}
        <section className={`${sectionPad} border-t border-[#DEDFD8]`}>
          <div className={containerCls}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
              <div className="lg:col-span-7">
                <LandingPhoto
                  src="https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-pass.jpg"
                  srcSet="https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-pass-800.jpg 800w, https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-pass.jpg 1376w"
                  alt="Pet jedi restavracije Bistro Lipa na izdajnem pultu: tagliatelle, burger, gobova rižota, losos in burrata od zgoraj."
                  aspectClass="aspect-[4/3] md:aspect-[16/9]"
                  sizes="(min-width: 1024px) 680px, 100vw"
                  width={1376}
                  height={768}
                />
              </div>

              <div className="lg:col-span-5">
                <h2 className={`mt-3 ${h2Cls} max-w-[14ch]`}>
                  Trideset jedi, vsaka s svojo fotografijo
                </h2>
                <p className="mt-3 text-[16px] leading-[24px] text-[#63635D]">
                  Vsak artikel na blagajni ima svojo slikovno kartico za hiter pregled. Dodate lahko tudi lastne jedi, ki dobijo čist tipografski prikaz, dokler jim ne izberete fotografije.
                </p>
              </div>
            </div>

            {/* Row B: 6 photo tiles */}
            <div className="mt-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {wallTiles.map((item, idx) => (
                <div
                  key={item.id}
                  className={`${idx >= 4 ? 'hidden sm:flex' : 'flex'} flex-col bg-white border border-[#DEDFD8] rounded-[10px] overflow-hidden relative`}
                >
                  <div className="relative">
                    <StationChip station={item.station} />
                    <DishImage
                      item={item}
                      variant="tile"
                      sizes="200px"
                      className="w-full aspect-[3/2]"
                    />
                  </div>
                  <div className="p-2.5">
                    <div className="font-serif font-semibold text-[15px] leading-[19px] text-[#282824] line-clamp-2 min-h-[38px]">
                      {item.name}
                    </div>
                    <div className="mt-1.5 font-bold text-[15px] tabular-nums">
                      {formatCents(item.priceCents)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5.6 Kitchen band */}
        <section id="kitchen-preview" className={`${sectionPad} bg-[#F7F6F3] border-y border-[#DEDFD8]`}>
          <div className={`${containerCls} grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-start`}>
            <div className="lg:col-span-5">
              <h2 id="kitchen-h2" tabIndex={-1} className={`mt-3 ${h2Cls} max-w-[13ch] focus:outline-none`}>
                Kuhinjski zaslon, ki meri čas
              </h2>
              <p className="mt-3 text-[16px] leading-[24px] text-[#63635D]">
                Poslane postavke gredo neposredno na pravo postajo. Vsak listek odšteva čas od pošiljanja in spremeni barvo pri 8 ter 15 minutah, kar lahko prilagodite v nastavitvah.
              </p>

              <dl className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-x-5 gap-y-5">
                {[
                  { icon: Split, dt: 'Usmerjanje', dd: 'Žar, friteza, hladna kuhinja, bar in slaščičarna vidijo le svoje postavke.' },
                  { icon: CheckCheck, dt: 'Zaključevanje', dd: 'Tapnite jed, ko je pripravljena, ali zaključite celoten listek.' },
                  { icon: Undo2, dt: 'Priklic', dd: 'Vrnite listek, če je bil zaključen prezgodaj.' },
                  { icon: ListOrdered, dt: 'Skupaj', dd: 'Sprotni pregled vseh jedi, ki so še v pripravi.' },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div key={f.dt}>
                      <dt className="font-sans font-semibold text-[15px] text-[#282824] flex items-center gap-2">
                        <Icon className="w-[18px] h-[18px] text-[#3D580B]" />
                        <span>{f.dt}</span>
                      </dt>
                      <dd className="mt-1 text-[14px] leading-[21px] text-[#63635D]">{f.dd}</dd>
                    </div>
                  );
                })}
              </dl>

              <button
                type="button"
                onClick={() => onNavigate('kitchen')}
                className="mt-6 h-11 px-5 rounded-lg border border-[#282824] bg-white text-[14px] font-semibold text-[#282824] hover:bg-[#F7F6F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]"
              >
                Odpri kuhinjski zaslon
              </button>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start" aria-hidden="true">
              {previewTickets.map((t, idx) => (
                <div
                  key={t.id}
                  className={
                    idx === 0
                      ? 'hidden xl:block'
                      : idx === 1
                      ? 'hidden md:block'
                      : 'block'
                  }
                >
                  <KdsTicketCard
                    ticket={t}
                    now={kdsNow}
                    settings={settings}
                    interactive={false}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5.7 Reports band */}
        <section id="reports-preview" className={sectionPad}>
          <div className={containerCls}>
            <h2 id="reports-h2" tabIndex={-1} className={`mt-3 ${h2Cls} max-w-[20ch] focus:outline-none`}>
              Zaključite večer s preglednimi številkami
            </h2>
            <p className="mt-3 text-[16px] leading-[24px] text-[#63635D] max-w-[60ch]">
              Vključenih je štirinajst dni vzorčne prodaje, tako da so grafi polni že prvi dan. Vsaka številka izhaja iz zaključenih računov v zavihku Naročila.
            </p>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div ref={salesCardRef} className="lg:col-span-7">
                {orderHistory.length > 0 && (
                  <ChartCard
                    title="Prodaja po urah, zadnjih 7 dni"
                    summary="Povprečna neto prodaja po urah v zadnjih 7 dneh."
                    tableContent={
                      <table className="w-full text-left border-collapse text-[13px] tabular-nums">
                        <caption className="sr-only">Povprečna neto prodaja po urah, zadnjih 7 dni</caption>
                        <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
                          <tr>
                            <th scope="col" className="py-2 px-3">Ura</th>
                            <th scope="col" className="py-2 px-3 text-right">Povpr. neto / dan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DEDFD8]">
                          {stats.hourly7.slice(0, 12).map((h) => (
                            <tr key={h.hour}>
                              <td className="py-2 px-3 font-medium">{formatHourLabel(h.hour)}</td>
                              <td className="py-2 px-3 text-right font-semibold">{formatCents(h.avgNetCents)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    }
                  >
                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 pb-4 mb-4 border-b border-[#DEDFD8]">
                      <div>
                        <div className="text-[12px] text-[#63635D]">Neto prodaja, 7 dni</div>
                        <div className="font-bold text-[18px] tabular-nums">{formatCents(stats.last7NetCents)}</div>
                      </div>
                      <div>
                        <div className="text-[12px] text-[#63635D]">Gosti</div>
                        <div className="font-bold text-[18px] tabular-nums">{stats.last7Covers}</div>
                      </div>
                      <div>
                        <div className="text-[12px] text-[#63635D]">Povprečni račun</div>
                        <div className="font-bold text-[18px] tabular-nums">{formatCents(stats.last7AvgCheckCents)}</div>
                      </div>
                      <div>
                        <div className="text-[12px] text-[#63635D]">Najbolj obremenjena ura</div>
                        <div className="font-bold text-[18px] tabular-nums">{stats.busiestHourLabel}</div>
                      </div>
                    </div>

                    <BarChart
                      height={220}
                      title="Povprečna neto prodaja po urah"
                      desc="Povprečna neto prodaja po urah v zadnjih 7 dneh."
                      data={stats.hourly7.slice(0, 12).map((h) => ({
                        label: formatHourLabel(h.hour),
                        valueCents: h.avgNetCents,
                        tooltipTitle: formatHourLabel(h.hour),
                        checks: h.checks,
                      }))}
                    />
                  </ChartCard>
                )}
              </div>

              <div className="lg:col-span-5 flex flex-col items-center lg:items-start">
                <div
                  className="w-full max-w-[360px] border border-[#DEDFD8] rounded-[8px] overflow-hidden bg-white [&>.print-root]:min-h-full"
                  style={{
                    ...(salesCardHeight > 0 ? { height: `${salesCardHeight}px` } : {}),
                    maskImage: 'linear-gradient(to bottom, black 70%, transparent)',
                    WebkitMaskImage: 'linear-gradient(to bottom, black 70%, transparent)',
                  }}
                >
                  <ZReportBody data={yesterdayZReport} settings={settings} compact />
                </div>
                <a
                  href="#/reports?z=today"
                  className="mt-3 h-11 inline-flex items-center text-[14px] font-semibold text-[#3D580B] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] rounded"
                >
                  Odpri današnje Z-poročilo
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 5.8 Everything included */}
        <section id="included" className={`${sectionPad} border-t border-[#DEDFD8]`}>
          <div className={`${containerCls} grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-start`}>
            <div className="hidden lg:block lg:col-span-4">
              <LandingPhoto
                src="https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-end-of-night.jpg"
                srcSet="https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-end-of-night-480.jpg 480w, https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-end-of-night.jpg 840w"
                alt="Zaključek večera v restavraciji Bistro Lipa: čokoladna torta, panna cotta, limonina pita, espresso in filter kava od zgoraj."
                aspectClass="aspect-[3/4]"
                sizes="380px"
                width={840}
                height={1120}
              />
            </div>

            <div className="lg:col-span-8">
              <h2 id="included-h2" tabIndex={-1} className={`mt-3 ${h2Cls} focus:outline-none`}>
                Dvanajst pogledov, ena restavracija
              </h2>
              <p className="mt-3 text-[16px] leading-[24px] text-[#63635D]">
                Vsak zaslon je povezan z istimi naročili, mizami, jedilnikom in zalogo, zato se sprememba takoj pozna povsod.
              </p>

              <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 border-t border-[#DEDFD8]">
                {INDEX_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.nav}
                      href={`#/${item.nav}`}
                      className="min-h-[64px] py-3 px-3 border-b border-[#DEDFD8] flex items-center gap-3 hover:bg-[#F7F6F3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3D580B]"
                    >
                      <span className="w-9 h-9 rounded-[8px] bg-[#EDF3E4] flex items-center justify-center shrink-0">
                        <Icon className="w-[18px] h-[18px] text-[#3D580B]" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-sans font-semibold text-[15px] text-[#282824]">
                          {item.label}
                        </div>
                        <div className="text-[13px] text-[#63635D] lg:truncate">
                          {item.desc}
                        </div>
                      </div>
                      <ChevronRight className="w-[18px] h-[18px] text-[#63635D] shrink-0" />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 5.9 Closing CTA */}
        <section className={`${sectionPad} bg-[#F7F6F3] border-t border-[#DEDFD8]`}>
          <div className={`${containerCls} grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center`}>
            <div className="lg:col-span-6">
              <LandingPhoto
                src="https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-table-spread.jpg"
                srcSet="https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-table-spread-700.jpg 700w, https://www.gstatic.com/aistudio/starter-apps/counter-pos/landing/landing-table-spread.jpg 1200w"
                alt="Pogrnjena miza za štiri v restavraciji Bistro Lipa: fokača, narezek, kalamari, burrata, dva kozarca modrega pinota in gazirana voda."
                aspectClass="aspect-[3/2]"
                sizes="(min-width: 1024px) 580px, 100vw"
                width={1200}
                height={800}
              />
            </div>
            <div className="lg:col-span-6">
              <h2 className={`${h2Cls} max-w-[16ch]`}>
                Bistro Lipa je odprt. Sprejmite prvo naročilo.
              </h2>
              <p className="mt-3 text-[16px] leading-[24px] text-[#63635D] max-w-[44ch]">
                Za mizo 3 že sedijo gosti s fokačo na poti. Odprite blagajno in dokončajte njihov račun.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="mt-6 h-12 px-6 rounded-lg bg-[#3D580B] text-white font-sans font-semibold text-[15px] hover:bg-[#314609] active:bg-[#263707] inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] focus-visible:ring-offset-2"
              >
                <span>Odpri blagajno</span>
                <ArrowRight className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 5.10 Footer */}
      <footer className="bg-white border-t border-[#DEDFD8] py-8 px-5 md:px-6 lg:px-8 xl:px-10">
        <div className="max-w-[1200px] mx-auto text-[13px] text-[#63635D] space-y-1">
          <p>
            Aplikacija deluje v celoti v brskalniku. Naročila, jedilnik in nastavitve se shranjujejo lokalno na tej napravi (localStorage).
          </p>
          <p>
            <strong>markecpos</strong> · Prikazani lokal (Bistro Lipa), gosti, podatki in davčno potrjevanje v sandbox načinu (ZOI/EOR, ZKI/JIR) so demo simulacija, dokler v Nastavitvah ne naložite lastnega certifikata .p12/.pfx.
          </p>
        </div>
      </footer>
    </div>
  );
}
