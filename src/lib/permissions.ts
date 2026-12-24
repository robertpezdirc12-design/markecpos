import { Operator, OperatorPermissions } from '../types';

export type PermissionKey = keyof OperatorPermissions;

export const PERMISSION_META: Record<PermissionKey, { label: string; description: string }> = {
  storno: {
    label: 'Storno in popravek računa',
    description: 'Izdaja storno računa / dobropisa ter popravek izdanega računa',
  },
  changePayment: {
    label: 'Sprememba načina plačila',
    description: 'Sprememba načina plačila na že izdanem računu',
  },
  reprint: {
    label: 'Ponovni izpis računa',
    description: 'Ponovni izpis (kopija) že izdanega računa',
  },
  reports: {
    label: 'Poročila in pregledi',
    description: 'Dostop do zavihka Poročila (promet, poročila po operaterjih)',
  },
};

export const PERMISSION_KEYS: PermissionKey[] = ['storno', 'changePayment', 'reprint', 'reports'];

/** Privzete pravice glede na vlogo. Vsak operater lahko dobi tudi ročne odstopke. */
export const ROLE_DEFAULT_PERMISSIONS: Record<Operator['role'], OperatorPermissions> = {
  manager: { storno: true, changePayment: true, reprint: true, reports: true },
  cashier: { storno: false, changePayment: false, reprint: true, reports: true },
  server: { storno: false, changePayment: false, reprint: true, reports: false },
};

export function getOperatorPermissions(op: Operator): OperatorPermissions {
  const defaults = ROLE_DEFAULT_PERMISSIONS[op.role] || ROLE_DEFAULT_PERMISSIONS.server;
  const custom = op.permissions || {};
  return {
    storno: custom.storno ?? defaults.storno,
    changePayment: custom.changePayment ?? defaults.changePayment,
    reprint: custom.reprint ?? defaults.reprint,
    reports: custom.reports ?? defaults.reports,
  };
}
