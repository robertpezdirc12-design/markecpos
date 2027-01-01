import { describe, expect, it } from 'vitest';
import type { Operator } from '../src/types';
import {
  PERMISSION_META,
  ROLE_DEFAULT_PERMISSIONS,
  getOperatorPermissions,
} from '../src/lib/permissions';
import { canViewNav } from '../src/components/Navigation';

const op = (role: Operator['role'], permissions?: Operator['permissions']): Operator =>
  ({ id: 'op-1', name: 'Testna uporabnica', role, permissions } as unknown as Operator);

describe('operator permissions', () => {
  it('manager has every privilege by default', () => {
    const perms = getOperatorPermissions(op('manager'));
    for (const value of Object.values(perms)) expect(value).toBe(true);
  });

  it('cashier defaults are explicit and conservative', () => {
    const perms = getOperatorPermissions(op('cashier'));
    expect(perms.storno).toBe(false);
    expect(perms.changePayment).toBe(false);
    expect(perms.reprint).toBe(true);
    expect(perms.reports).toBe(false);
    expect(perms.discounts).toBe(false);
    expect(perms.comps).toBe(false);
    expect(perms.priceOverride).toBe(false);
    expect(perms.transferOrders).toBe(true);
    expect(perms.mergeOrders).toBe(false);
    expect(perms.internalConsumption).toBe(false);
    expect(perms.representation).toBe(false);
    expect(perms.deliveryNotes).toBe(false);
    expect(perms.menuManage).toBe(false);
    expect(perms.discountManage).toBe(false);
    expect(perms.customerManage).toBe(false);
    expect(perms.shiftManage).toBe(false);
  });

  it('server defaults do not include advanced permissions', () => {
      const perms = getOperatorPermissions(op('server'));
      expect(perms.reports).toBe(false);
      expect(perms.discounts).toBe(false);
      expect(perms.comps).toBe(false);
      expect(perms.priceOverride).toBe(false);
      expect(perms.internalConsumption).toBe(false);
      expect(perms.representation).toBe(false);
      expect(perms.deliveryNotes).toBe(false);
      expect(perms.menuManage).toBe(false);
      expect(perms.discountManage).toBe(false);
      expect(perms.customerManage).toBe(false);
      expect(perms.shiftManage).toBe(false);
    });

  it('explicit operator overrides win over role defaults', () => {
    const perms = getOperatorPermissions(
      op('cashier', { storno: true, discounts: true, comps: true, priceOverride: true, deliveryNotes: true })
    );
    expect(perms.storno).toBe(true);
    expect(perms.discounts).toBe(true);
    expect(perms.comps).toBe(true);
    expect(perms.priceOverride).toBe(true);
    expect(perms.deliveryNotes).toBe(true);
    expect(perms.changePayment).toBe(false);
  });

  it('role defaults table remains the single source for missing fields', () => {
    expect(ROLE_DEFAULT_PERMISSIONS.manager.storno).toBe(true);
    expect(ROLE_DEFAULT_PERMISSIONS.cashier.discounts).toBe(false);
  });

  it('nav is limited to the core screens for a cashier', () => {
    const perms = getOperatorPermissions(op('cashier'));
    for (const nav of ['register', 'orders', 'kitchen', 'tables', 'reservations'] as const) {
      expect(canViewNav(perms, 'cashier', nav)).toBe(true);
    }
    for (const nav of ['menu', 'inventory', 'discounts', 'customers', 'reports', 'shifts', 'settings'] as const) {
      expect(canViewNav(perms, 'cashier', nav)).toBe(false);
    }
  });

  it('Ana default sees only core screens, no advanced views', () => {
      const perms = getOperatorPermissions(op('server'));
      for (const nav of ['register', 'orders', 'kitchen', 'tables', 'reservations'] as const) {
        expect(canViewNav(perms, 'server', nav)).toBe(true);
      }
      for (const nav of ['menu', 'inventory', 'discounts', 'customers', 'reports', 'shifts', 'settings'] as const) {
        expect(canViewNav(perms, 'server', nav)).toBe(false);
      }
    });

  it('uses corrected Slovenian labels and descriptions in permission metadata', () => {
    expect(PERMISSION_META.reports.description).toContain('zavihka');
    expect(PERMISSION_META.discounts.description).toContain('Vnašanje');
    expect(PERMISSION_META.comps.label).toBe('Gratis / za osebje');
    expect(PERMISSION_META.priceOverride.description).toContain('s ceno ob prodaji');
    expect(PERMISSION_META.discountManage.label).toBe('Upravljanje s popusti');
    expect(PERMISSION_META.customerManage.description).toContain('zgodovine naročil');
  });
});