import type { Operator, OperatorPermissions } from '../types';

export type PermissionKey = keyof OperatorPermissions;

export const PERMISSION_META: Record<PermissionKey, { label: string; description: string }> = {
  storno: {
    label: 'Storno in popravek računa',
    description: 'Izdaja storno računa / dobropisa ter popravek izdanega računa.',
  },
  changePayment: {
    label: 'Sprememba načina plačila',
    description: 'Sprememba načina plačila na že izdanem računu.',
  },
  reprint: {
    label: 'Ponovni izpis računa',
    description: 'Ponovni izpis (kopija) že izdanega računa.',
  },
  reports: {
    label: 'Poročila in pregledi',
    description: 'Dostop do zavihka Poročila (promet, poročila po operaterjih).',
  },
  discounts: {
    label: 'Popusti na postavke',
    description: 'Vnašanje popusta na posamezno postavko z razlogom.',
  },
  comps: {
    label: 'Gratis / za osebje',
    description: 'Izdaja gratis postavk (comp) z razlogom.',
  },
  priceOverride: {
    label: 'Vnos cene ob prodaji',
    description: 'Vnos lastne cene za artikle s ceno ob prodaji (npr. povratni bon).',
  },
  transferOrders: {
    label: 'Prenos naročil',
    description: 'Predajanje odprtih naročil drugemu operaterju.',
  },
  mergeOrders: {
    label: 'Združevanje naročil',
    description: 'Združevanje postavk iz dveh odprtih naročil.',
  },
  internalConsumption: {
    label: 'Lastna poraba',
    description: 'Izdaja dokumenta lastne porabe (interna poraba).',
  },
  representation: {
    label: 'Reprezentanca',
    description: 'Izdaja dokumenta reprezentance.',
  },
  deliveryNotes: {
    label: 'Dobavnice',
    description: 'Izdaja nefakturiranih dobavnic.',
  },
  menuManage: {
    label: 'Urejanje jedi',
    description: 'Dodajanje, urejanje in arhiviranje jedi v Jedilniku.',
  },
  discountManage: {
    label: 'Upravljanje s popusti',
    description: 'Urejanje in brisanje pravil vesele ure ter drugih popustov.',
  },
  customerManage: {
    label: 'Stranke in osebni podatki',
    description: 'Obravnava strank, njihovih osebnih podatkov in zgodovine naročil.',
  },
  shiftManage: {
    label: 'Izmene in premiki gotovine',
    description: 'Zaključek izmen in vnos premikov gotovine.',
  },
};

export const PERMISSION_KEYS: PermissionKey[] = [
  'storno',
  'changePayment',
  'reprint',
  'reports',
  'discounts',
  'comps',
  'priceOverride',
  'transferOrders',
  'mergeOrders',
  'internalConsumption',
  'representation',
  'deliveryNotes',
  'menuManage',
  'discountManage',
  'customerManage',
  'shiftManage',
];

/** Privzete pravice glede na vlogo. Vsak operater lahko dobi tudi ročne odstopke. */
export const ROLE_DEFAULT_PERMISSIONS: Record<Operator['role'], OperatorPermissions> = {
  manager: {
    storno: true,
    changePayment: true,
    reprint: true,
    reports: true,
    discounts: true,
    comps: true,
    priceOverride: true,
    transferOrders: true,
    mergeOrders: true,
    internalConsumption: true,
    representation: true,
    deliveryNotes: true,
    menuManage: true,
    discountManage: true,
    customerManage: true,
    shiftManage: true,
  },
  cashier: {
    storno: false,
    changePayment: false,
    reprint: true,
        reports: false,
        discounts: false,
        comps: false,
        priceOverride: false,
        transferOrders: true,
        mergeOrders: false,
        internalConsumption: false,
        representation: false,
        deliveryNotes: false,
        menuManage: false,
        discountManage: false,
        customerManage: false,
        shiftManage: false,
      },
      server: {
    storno: false,
    changePayment: false,
    reprint: true,
    reports: false,
    discounts: false,
    comps: false,
    priceOverride: false,
    transferOrders: true,
    mergeOrders: false,
    internalConsumption: false,
    representation: false,
    deliveryNotes: false,
    menuManage: false,
    discountManage: false,
    customerManage: false,
    shiftManage: false,
  },
};

export function getOperatorPermissions(op: Operator): OperatorPermissions {
  const defaults = ROLE_DEFAULT_PERMISSIONS[op.role] || ROLE_DEFAULT_PERMISSIONS.server;
  const custom = op.permissions || {};
  return {
    storno: custom.storno ?? defaults.storno,
    changePayment: custom.changePayment ?? defaults.changePayment,
    reprint: custom.reprint ?? defaults.reprint,
    reports: custom.reports ?? defaults.reports,
    discounts: custom.discounts ?? defaults.discounts,
    comps: custom.comps ?? defaults.comps,
    priceOverride: custom.priceOverride ?? defaults.priceOverride,
    transferOrders: custom.transferOrders ?? defaults.transferOrders,
    mergeOrders: custom.mergeOrders ?? defaults.mergeOrders,
    internalConsumption: custom.internalConsumption ?? defaults.internalConsumption,
    representation: custom.representation ?? defaults.representation,
    deliveryNotes: custom.deliveryNotes ?? defaults.deliveryNotes,
    menuManage: custom.menuManage ?? defaults.menuManage,
    discountManage: custom.discountManage ?? defaults.discountManage,
    customerManage: custom.customerManage ?? defaults.customerManage,
    shiftManage: custom.shiftManage ?? defaults.shiftManage,
  };
}