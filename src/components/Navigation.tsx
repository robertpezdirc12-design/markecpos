import React, { useEffect, useRef, useState } from 'react';
import { ActiveNav, Operator, OperatorPermissions, Shift, AttendanceState } from '../types';
import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/time';
import {
  pluralActiveTickets,
  pluralAlerts,
  pluralOpenOrders,
  pluralWaitingGroups,
} from '../lib/plural';
import {
  BadgePercent,
  Boxes,
  CalendarClock,
  ChartColumn,
  ChefHat,
  ChevronDown,
  Clock,
  Cloud,
  CloudOff,
  Grid2x2,
  Menu as HamburgerIcon,
  LockKeyhole,
  LogIn,
  LogOut,
  ReceiptText,
  Settings as SettingsIcon,
  SquareAsterisk,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';

interface NavigationProps {
  activeNav: ActiveNav;
  onSelectNav: (nav: ActiveNav) => void;
  restaurantName?: string;
  operators: Operator[];
  activeOperator: Operator;
  permissions: OperatorPermissions;
  onSelectOperator: (operatorId: string) => void;
  onLockOperator?: () => void;
  currentShift: Shift | undefined;
  openOrdersCount?: number;
  activeTicketsCount?: number;
  waitlistCount?: number;
  inventoryAlertCount?: number;
  happyHourLive?: boolean;
  cloudStatus?: 'local' | 'syncing' | 'synced' | 'error';
  authEmail?: string | null;
  authSigningIn?: boolean;
  onSignInCloud?: () => void;
  onSignOutCloud?: () => void;
  onOpenAttendanceModal?: () => void;
  activeAttendanceState?: AttendanceState;
  children?: React.ReactNode;
}

interface NavItemDef {
  id: ActiveNav;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItemDef[] }> = [
  {
    title: 'Postrežba',
    items: [
      { id: 'register', label: 'Blagajna', icon: SquareAsterisk },
      { id: 'orders', label: 'Naročila', icon: ReceiptText },
      { id: 'kitchen', label: 'Kuhinja', icon: ChefHat },
      { id: 'tables', label: 'Mize', icon: Grid2x2 },
      { id: 'reservations', label: 'Rezervacije', icon: CalendarClock },
    ],
  },
  {
    title: 'Pisarna',
    items: [
      { id: 'menu', label: 'Jedilnik', icon: UtensilsCrossed },
      { id: 'inventory', label: 'Zaloga', icon: Boxes },
      { id: 'discounts', label: 'Popusti', icon: BadgePercent },
      { id: 'customers', label: 'Stranke', icon: Users },
    ],
  },
  {
    title: 'Upravljanje',
    items: [
      { id: 'reports', label: 'Poročila', icon: ChartColumn },
      { id: 'shifts', label: 'Izmene', icon: Clock },
      { id: 'settings', label: 'Nastavitve', icon: SettingsIcon },
    ],
  },
];

const ROLE_LABELS: Record<Operator['role'], string> = {
  manager: 'Vodja',
  server: 'Natakar',
  cashier: 'Blagajnik',
};

const CORE_NAV = new Set<ActiveNav>(['register', 'orders', 'kitchen', 'tables', 'reservations']);

export function canViewNav(permissions: OperatorPermissions, role: Operator['role'], nav: ActiveNav): boolean {
  if (CORE_NAV.has(nav)) return true;
  switch (nav) {
    case 'menu':
      return permissions.menuManage;
    case 'inventory':
      return role === 'manager';
    case 'discounts':
      return permissions.discountManage;
    case 'customers':
      return permissions.customerManage;
    case 'reports':
      return permissions.reports;
    case 'shifts':
      return permissions.shiftManage;
    case 'settings':
      return role === 'manager';
    default:
      return false;
  }
}

export function Navigation({
  activeNav,
  onSelectNav,
  restaurantName = 'Bistro Lipa',
  operators,
    activeOperator,
  permissions,
  onSelectOperator,
  onLockOperator,
  currentShift,
  openOrdersCount = 0,
  activeTicketsCount = 0,
  waitlistCount = 0,
  inventoryAlertCount = 0,
  happyHourLive = false,
  cloudStatus = 'local',
  authEmail = null,
  authSigningIn = false,
  onSignInCloud,
  onSignOutCloud,
  onOpenAttendanceModal,
  activeAttendanceState,
  children,
}: NavigationProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [operatorDropdownOpen, setOperatorDropdownOpen] = useState(false);
  const operatorDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!operatorDropdownOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (operatorDropdownRef.current && !operatorDropdownRef.current.contains(event.target as Node)) {
        setOperatorDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [operatorDropdownOpen]);
  const now = useNow(30000);

  const currentDateFormatted = now.toLocaleDateString('sl-SI', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const handleNavClick = (nav: ActiveNav) => {
    onSelectNav(nav);
    setMobileDrawerOpen(false);
  };

  const getBadge = (id: ActiveNav) => {
    if (id === 'orders' && openOrdersCount > 0) {
      return {
        count: openOrdersCount,
        aria: `${openOrdersCount} ${pluralOpenOrders(openOrdersCount)}`,
        cls: 'bg-[#3D580B] text-white',
        dotCls: 'bg-[#3D580B]',
      };
    }
    if (id === 'kitchen' && activeTicketsCount > 0) {
      return {
        count: activeTicketsCount,
        aria: `${activeTicketsCount} ${pluralActiveTickets(activeTicketsCount)}`,
        cls: 'bg-[#3D580B] text-white',
        dotCls: 'bg-[#3D580B]',
      };
    }
    if (id === 'reservations' && waitlistCount > 0) {
      return {
        count: waitlistCount,
        aria: `${waitlistCount} ${pluralWaitingGroups(waitlistCount)}`,
        cls: 'bg-[#3D580B] text-white',
        dotCls: 'bg-[#3D580B]',
      };
    }
    if (id === 'inventory' && inventoryAlertCount > 0) {
      return {
        count: inventoryAlertCount,
        aria: `${inventoryAlertCount} ${pluralAlerts(inventoryAlertCount)} zaloge`,
        cls: 'bg-[#FFF2D1] text-[#825400] border border-[#825400]/40',
        dotCls: 'bg-[#825400]',
      };
    }
    if (id === 'discounts' && happyHourLive) {
      return {
        count: null,
        aria: 'Vesela ura poteka',
        cls: 'bg-[#3D580B]',
        dotCls: 'bg-[#3D580B]',
      };
    }
    return null;
  };

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canViewNav(permissions, activeOperator.role, item.id)),
  })).filter((group) => group.items.length > 0);

  const renderNavItems = (isDrawer: boolean) =>
    visibleNavGroups.map((group, gIdx) => (
      <div key={group.title} className={gIdx > 0 ? 'mt-1' : ''}>
        {isDrawer ? (
          <div className="px-3 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#63635D]">
            {group.title}
          </div>
        ) : (
          <>
            <div className="hidden lg:block px-3 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#63635D]">
              {group.title}
            </div>
            {gIdx > 0 && (
              <div className="hidden md:block lg:hidden w-6 h-px bg-[#DEDFD8] mx-auto my-2" />
            )}
          </>
        )}

        <div className="flex flex-col gap-0.5">
          {group.items.filter((item) => canViewNav(permissions, activeOperator.role, item.id)).map((item) => {
            const Icon = item.icon;
            const isSelected = activeNav === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={!isDrawer ? item.label : undefined}
                aria-current={isSelected ? 'page' : undefined}
                className={`h-[44px] w-full rounded-md flex items-center px-3 gap-3 transition-colors relative text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] ${
                  isSelected
                    ? 'bg-[#EDF3E4] text-[#3D580B] font-semibold'
                    : 'text-[#282824] hover:bg-[#F7F6F3] font-normal'
                }`}
              >
                {isSelected && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[#3D580B] rounded-r" />
                )}
                <span className="relative shrink-0">
                  <Icon
                    className={`w-5 h-5 ${
                      isSelected ? 'text-[#3D580B]' : 'text-[#63635D]'
                    }`}
                  />
                  {!isDrawer && badge && (
                    <span
                      aria-hidden="true"
                      className={`hidden md:block lg:hidden absolute -top-1 -right-1 w-2 h-2 rounded-full ${badge.dotCls}`}
                    />
                  )}
                </span>

                <span
                  className={`text-[14px] truncate leading-none ${
                    isDrawer ? 'inline' : 'md:hidden lg:inline'
                  }`}
                >
                  {item.label}
                </span>

                {badge && badge.count !== null && (
                  <span
                    aria-label={badge.aria}
                    className={`${
                      isDrawer ? 'inline-flex' : 'hidden lg:inline-flex'
                    } ml-auto text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                      badge.cls
                    }`}
                  >
                    {badge.count}
                  </span>
                )}

                {badge && badge.count === null && (
                  <span
                    aria-label={badge.aria}
                    className={`${
                      isDrawer ? 'inline-block' : 'hidden lg:inline-block'
                    } ml-auto w-1.5 h-1.5 rounded-full bg-[#3D580B]`}
                  />
                )}

                {!isDrawer && (
                  <span className="hidden md:inline lg:hidden sr-only">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    ));

  return (
    <div className="flex-1 flex flex-col w-full h-screen overflow-hidden">
      {/* 56px Top Bar */}
      <header className="h-[56px] bg-[#FFFFFF] border-b border-[#DEDFD8] px-4 flex items-center justify-between z-20 shrink-0 select-none no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="md:hidden w-11 h-11 -ml-2 rounded-lg text-[#282824] hover:bg-[#F7F6F3] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]"
            aria-label="Odpri navigacijo"
          >
            <HamburgerIcon className="w-5 h-5 text-[#282824]" />
          </button>

          <a
            href="#/"
            aria-label={`${restaurantName}, nazaj na pregled`}
            className="flex flex-col rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B] focus-visible:ring-offset-2"
          >
            <span className="font-semibold text-[17px] leading-tight text-[#282824] tracking-tight font-serif">
              {restaurantName}
            </span>
            <span className="text-[11px] leading-none text-[#63635D]">
              <strong className="font-semibold text-[#3D580B]">markecpos</strong> · Davčna POS blagajna
            </span>
          </a>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F6F3] border border-[#DEDFD8] text-[12px]">
            <span
              className={`w-2 h-2 rounded-full ${
                currentShift && currentShift.status === 'open'
                  ? 'bg-[#256044]'
                  : 'bg-[#AD3030]'
              }`}
            />
            <span className="font-medium text-[#282824]">
              {currentShift && currentShift.status === 'open' ? 'Izmena odprta' : 'Izmena zaprta'}
            </span>
          </div>

          {onOpenAttendanceModal && (
            <button
              type="button"
              onClick={onOpenAttendanceModal}
              title="Evidenca delovnega časa (ZEPDSV-A) — Prihod / Odmor / Odhod"
              className="h-[36px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[12px] font-semibold flex items-center gap-1.5 hover:bg-[#F7F6F3] transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-[#3D580B]" />
              <span className="hidden sm:inline">Delovni čas</span>
              {activeAttendanceState && (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      activeAttendanceState === 'present'
                        ? '#256044'
                        : activeAttendanceState === 'on_break'
                        ? '#825400'
                        : activeAttendanceState === 'on_business_trip'
                        ? '#3D580B'
                        : '#9E9E98',
                  }}
                />
              )}
            </button>
          )}

          <div className="hidden lg:flex items-center gap-2 text-[12px] text-[#63635D] tabular-nums">
            <span>{formatClock(now)}</span>
            <span>·</span>
            <span>{currentDateFormatted}</span>
          </div>

          {authEmail ? (
            <button
              type="button"
              onClick={onSignOutCloud}
              title={`Odjava (${authEmail})`}
              className={`h-[36px] px-2.5 rounded-md border text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
                cloudStatus === 'error'
                  ? 'bg-[#FDECEC] border-[#AD3030]/30 text-[#AD3030]'
                  : cloudStatus === 'syncing'
                  ? 'bg-[#FFF2D1] border-[#825400]/30 text-[#825400]'
                  : 'bg-[#EAF5EE] border-[#256044]/20 text-[#256044]'
              }`}
            >
              {cloudStatus === 'error' ? (
                <CloudOff className="w-3.5 h-3.5" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">
                {cloudStatus === 'syncing'
                  ? 'Sinhronizacija…'
                  : cloudStatus === 'error'
                  ? 'Napaka oblaka'
                  : 'Oblak'}
              </span>
              <LogOut className="w-3.5 h-3.5 opacity-70" />
            </button>
          ) : (
            onSignInCloud && (
              <button
                type="button"
                disabled={authSigningIn}
                onClick={onSignInCloud}
                className="h-[36px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[#282824] text-[12px] font-medium flex items-center gap-1.5 hover:bg-[#F7F6F3] disabled:opacity-60 disabled:cursor-wait transition-colors"
                title="Prijava z Google računom za sinhronizacijo v oblaku"
              >
                <LogIn className="w-3.5 h-3.5 text-[#3D580B]" />
                <span className="hidden sm:inline">{authSigningIn ? 'Prijava…' : 'Prijava'}</span>
              </button>
            )
          )}

          {/* Operator Selector Dropdown */}
          <div className="relative" ref={operatorDropdownRef}>
                      <button
              type="button"
              onClick={() => setOperatorDropdownOpen(!operatorDropdownOpen)}
              className="h-[44px] px-2.5 rounded-md bg-[#F7F6F3] border border-[#DEDFD8] text-[#282824] text-[13px] font-medium flex items-center gap-2 hover:bg-[#ecebe6] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D580B]"
              aria-expanded={operatorDropdownOpen}
              aria-haspopup="true"
            >
              <span className="w-6 h-6 rounded-full bg-[#3D580B] text-white text-[11px] font-bold flex items-center justify-center">
                {activeOperator.initials}
              </span>
              <span className="hidden sm:inline">{activeOperator.name}</span>
                            <span className="hidden sm:inline text-[11px] font-medium text-[#63635D]">
                              {ROLE_LABELS[activeOperator.role] || activeOperator.role}
                            </span>
                            <ChevronDown className="w-4 h-4 text-[#63635D]" />
            </button>

            {operatorDropdownOpen && (
                          <>
                            <div
                  className="absolute right-0 mt-1.5 w-52 bg-white rounded-lg border border-[#DEDFD8] py-1 z-40"
                  style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
                >
                  <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#63635D] border-b border-[#DEDFD8]">
                    Zamenjaj operaterja
                  </div>
                  {operators
                    .filter((o) => o.active)
                    .map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => {
                          onSelectOperator(op.id);
                          setOperatorDropdownOpen(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-[#F7F6F3] ${
                          op.id === activeOperator.id
                            ? 'bg-[#EDF3E4]/60 text-[#3D580B] font-semibold'
                            : 'text-[#282824]'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-[#282824] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {op.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate">{op.name}</div>
                          <div className="text-[11px] text-[#63635D]">{ROLE_LABELS[op.role] || op.role}</div>
                        </div>
                      </button>
                    ))}
                  {onLockOperator && (
                    <div className="border-t border-[#DEDFD8] mt-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOperatorDropdownOpen(false);
                          onLockOperator();
                        }}
                        className="w-full min-h-[44px] px-3 py-2 text-left text-[13px] font-medium text-[#AD3030] flex items-center gap-2.5 hover:bg-[#FDECEC]/60 transition-colors"
                      >
                        <LockKeyhole className="w-4 h-4 shrink-0" />
                        Zakleni zaslon
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop & Tablet Sidebar */}
        <aside className="hidden md:flex flex-col md:w-[72px] lg:w-[200px] bg-[#FFFFFF] border-r border-[#DEDFD8] py-2 px-2 shrink-0 overflow-y-auto no-print">
          <nav className="flex-1 flex flex-col" aria-label="Main navigation">
            {renderNavItems(false)}
          </nav>
        </aside>

        {/* Main View Container */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#F7F6F3]">
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden no-print flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div
            className="relative w-[260px] bg-[#FFFFFF] h-full flex flex-col z-50 p-3 overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 mb-1 border-b border-[#DEDFD8]">
              <span className="font-semibold text-[18px] text-[#282824] font-serif">
                {restaurantName}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-11 h-11 rounded-lg text-[#63635D] hover:bg-[#F7F6F3] flex items-center justify-center"
                aria-label="Zapri navigacijo"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 flex flex-col" aria-label="Mobilna navigacija">
              {renderNavItems(true)}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
