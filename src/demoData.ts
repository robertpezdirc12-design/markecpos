import {
  Category,
  Customer,
  DeliveryNote,
  DiscountRule,
  MenuItem,
  ModifierGroup,
  Operator,
  Order,
  OrderDiscount,
  OrderLine,
  OrderLineModifier,
  PaymentRecord,
  RefundRecord,
  Reservation,
  ReservationStatus,
  RestaurantSettings,
  RestaurantTable,
  Shift,
  Station,
  StockLogEntry,
  WaitlistEntry,
} from './types';
import { recalculateOrderTotals } from './lib/totals';
import { addDays, dateKey } from './lib/time';
import { HOSPITALITY_EXTRA_ITEMS } from './catalogDrinks';
import { HOSPITALITY_FOOD_ITEMS } from './catalogFood';

export const DISH_IMAGES_BASE_URL =
  'https://www.gstatic.com/aistudio/starter-apps/counter-pos/dishes';

const LEGACY_DISH_IMAGES_PREFIX = '/images/dishes/';

export function normalizeDishImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith(LEGACY_DISH_IMAGES_PREFIX)) {
    return `${DISH_IMAGES_BASE_URL}/${url.slice(LEGACY_DISH_IMAGES_PREFIX.length)}`;
  }
  return url;
}

export interface PhotoLibraryEntry {
  file: string;
  alt: string;
  sourceItemId: string;
}

export const PHOTO_LIBRARY: PhotoLibraryEntry[] = [
  { file: 'item-1-wood-fired-focaccia.jpg', sourceItemId: 'item-1', alt: 'Four squares of rosemary focaccia with sea salt on a stoneware plate, with a small dish of olive oil, seen from above.' },
  { file: 'item-2-burrata-heirloom-tomato.jpg', sourceItemId: 'item-2', alt: 'Burrata torn open on heirloom tomato wedges with basil and balsamic on a stoneware plate, seen from above.' },
  { file: 'item-3-crispy-calamari.jpg', sourceItemId: 'item-3', alt: 'Golden fried calamari with pickled cherry peppers, a lemon wedge and aioli in a stoneware bowl, seen from above.' },
  { file: 'item-4-seasonal-veloute-soup.jpg', sourceItemId: 'item-4', alt: 'Butternut squash velouté with brown butter, toasted pepitas and crisp sage in a wide stoneware bowl, seen from above.' },
  { file: 'item-5-market-caesar-salad.jpg', sourceItemId: 'item-5', alt: 'Caesar salad of romaine, shaved parmesan and garlic croutons on a stoneware plate, seen from above.' },
  { file: 'item-6-local-charcuterie-board.jpg', sourceItemId: 'item-6', alt: 'Prosciutto, finocchiona, aged gouda, cornichons and grilled sourdough on an oval stoneware platter, seen from above.' },
  { file: 'item-7-hand-rolled-tagliatelle.jpg', sourceItemId: 'item-7', alt: 'Twirled egg tagliatelle with ragù bolognese and grated parmigiano in a wide stoneware bowl, seen from above.' },
  { file: 'item-8-grass-fed-ribeye.jpg', sourceItemId: 'item-8', alt: 'Seared ribeye steak with melting garlic herb butter and charred shallots on a stoneware plate, seen from above.' },
  { file: 'item-9-pan-seared-king-salmon.jpg', sourceItemId: 'item-9', alt: 'Crisp-skinned king salmon fillet on braised lentils and Swiss chard with green dill emulsion in a stoneware bowl, seen from above.' },
  { file: 'item-10-counter-smash-burger.jpg', sourceItemId: 'item-10', alt: 'Smash burger with melted cheddar on a brioche bun with house pickles on a stoneware plate, seen from above.' },
  { file: 'item-11-roasted-half-chicken.jpg', sourceItemId: 'item-11', alt: 'Roasted half chicken with salsa verde on potato purée and chicken jus on a stoneware plate, seen from above.' },
  { file: 'item-12-wild-mushroom-risotto.jpg', sourceItemId: 'item-12', alt: 'Creamy wild mushroom risotto with chanterelles, truffle and crispy thyme in a wide stoneware bowl, seen from above.' },
  { file: 'item-13-eggplant-parmigiana.jpg', sourceItemId: 'item-13', alt: 'Baked eggplant parmigiana with melted mozzarella, tomato sauce and basil in an oval stoneware dish, seen from above.' },
  { file: 'item-14-crispy-duck-confit.jpg', sourceItemId: 'item-14', alt: 'Crispy duck confit leg with orange glaze on white bean and pancetta cassoulet in a stoneware bowl, seen from above.' },
  { file: 'item-15-rosemary-garlic-fries.jpg', sourceItemId: 'item-15', alt: 'Hand-cut fries with fried rosemary, garlic confit and sea salt in a parchment-lined stoneware bowl, seen from above.' },
  { file: 'item-16-charred-broccolini.jpg', sourceItemId: 'item-16', alt: 'Charred broccolini with garlic chips, calabrian chili and lemon zest in an oval stoneware dish, seen from above.' },
  { file: 'item-17-truffle-mac-cheese.jpg', sourceItemId: 'item-17', alt: 'Baked truffle mac and cheese with a golden breadcrumb crust in an oval stoneware dish, seen from above.' },
  { file: 'item-18-herb-garden-salad.jpg', sourceItemId: 'item-18', alt: 'Baby lettuce salad with chervil, tarragon and sliced breakfast radish in a small stoneware bowl, seen from above.' },
  { file: 'item-19-roasted-fingerling-potatoes.jpg', sourceItemId: 'item-19', alt: 'Crisp roasted fingerling potatoes with green chimichurri in a small stoneware bowl, seen from above.' },
  { file: 'item-20-drip-coffee.jpg', sourceItemId: 'item-20', alt: 'A stoneware mug of black drip coffee on a saucer, seen from above.' },
  { file: 'item-21-espresso-americano.jpg', sourceItemId: 'item-21', alt: 'A double espresso with thick crema in a stoneware cup and saucer, seen from above.' },
  { file: 'item-22-nitro-cold-brew.jpg', sourceItemId: 'item-22', alt: 'A glass of nitro cold brew with a creamy foam head, seen from above.' },
  { file: 'item-23-iced-hibiscus-berry-tea.jpg', sourceItemId: 'item-23', alt: 'Iced hibiscus tea with ice and a mint sprig in a clear tumbler, seen from above.' },
  { file: 'item-24-sparkling-mineral-water.jpg', sourceItemId: 'item-24', alt: 'A clear tumbler of sparkling water with lime beside an unlabelled green glass bottle, seen from above.' },
  { file: 'item-25-fresh-meyer-lemonade.jpg', sourceItemId: 'item-25', alt: 'Fresh Meyer lemonade with ice, a lemon wheel and lemon thyme in a clear tumbler, seen from above.' },
  { file: 'item-26-local-hazy-ipa.jpg', sourceItemId: 'item-26', alt: 'A hazy golden IPA with a thick white head in a tulip glass, seen from above.' },
  { file: 'item-27-willamette-pinot-noir.jpg', sourceItemId: 'item-27', alt: 'A glass of ruby pinot noir seen from above.' },
  { file: 'item-28-flourless-chocolate-cake.jpg', sourceItemId: 'item-28', alt: 'A warm flourless chocolate cake with salted caramel and vanilla mascarpone on a stoneware plate, seen from above.' },
  { file: 'item-29-vanilla-bean-panna-cotta.jpg', sourceItemId: 'item-29', alt: 'Vanilla bean panna cotta with macerated blackberries on a stoneware plate, seen from above.' },
  { file: 'item-30-meyer-lemon-tart.jpg', sourceItemId: 'item-30', alt: 'An individual Meyer lemon tart with torched meringue peaks on a stoneware plate, seen from above.' },
];

const PHOTO_BY_ITEM_ID = new Map(PHOTO_LIBRARY.map((p) => [p.sourceItemId, p]));

export const initialSettings: RestaurantSettings = {
  name: 'Bistro Lipa',
  address: 'Slovenska cesta 42, 1000 Ljubljana',
  phone: '01 425 89 01',
  receiptFooter: 'Hvala za obisk! Veselimo se vašega ponovnega obiska.',
  receiptTaxId: 'SI48291037',
  businessPremiseId: 'PROSTOR-1',
  deviceId: 'BLAG-1',
  fiscalCountry: 'SI',
  fiscalOfflineMode: false,
  fiscalAutoSync: true,
  internalActNumber: 'IA-2026-01',
  hrPaymentCodeDefault: 'G',
  timezone: 'Europe/Ljubljana (CET)',
  currency: '€',
  taxRatePercent: 22,
  taxRateReducedPercent: 9.5,
  serviceChargeEnabled: false,
  serviceChargePercent: 10,
  receiptPrefix: 'RAC-',
  nextReceiptNumber: 1650,
  kdsWarnMinutes: 8,
  kdsLateMinutes: 15,
  registerTileStyle: 'photo',
  printerPaperWidth: '80mm',
  vkrSerialNumber: '',
  compReasons: [
    'Napaka v kuhinji',
    'Dolgo čakanje',
    'Gost ni bil zadovoljen',
    'VIP / pozornost hiše',
    'Rojstni dan',
    'Malica osebja',
  ],
};

export const initialOperators: Operator[] = [
  { id: 'op-1', name: 'Maja Novak', initials: 'MN', active: true, role: 'manager', pin: '1234', taxId: '10000001' },
  { id: 'op-2', name: 'Luka Kovač', initials: 'LK', active: true, role: 'manager', pin: '5678', taxId: '10000002' },
  { id: 'op-3', name: 'Ana Zupan', initials: 'AZ', active: true, role: 'server', pin: '2468', taxId: '10000003', permissions: { menuManage: true, discountManage: true, customerManage: true, shiftManage: true } },
  { id: 'op-4', name: 'Jan Horvat', initials: 'JH', active: true, role: 'cashier', pin: '1357', taxId: '10000004' },
];

export const initialCategories: Category[] = [
  { id: 'breakfast', name: 'Zajtrki & prigrizki', sortOrder: 1, visible: true },
  { id: 'starters', name: 'Predjedi & juhe', sortOrder: 2, visible: true },
  { id: 'mains', name: 'Glavne jedi & žar', sortOrder: 3, visible: true },
  { id: 'pizza', name: 'Pice', sortOrder: 4, visible: true },
  { id: 'sides', name: 'Priloge & solate', sortOrder: 5, visible: true },
  { id: 'coffee', name: 'Kava & topli napitki', sortOrder: 6, visible: true },
  { id: 'drinks', name: 'Brezalkoholne pijače', sortOrder: 7, visible: true },
  { id: 'beer', name: 'Piva & radlerji', sortOrder: 8, visible: true },
  { id: 'wine', name: 'Vina & špricerji', sortOrder: 9, visible: true },
  { id: 'alcohol', name: 'Žgane pijače & likerji', sortOrder: 10, visible: true },
  { id: 'cocktails', name: 'Koktajli & spritzi', sortOrder: 11, visible: true },
  { id: 'desserts', name: 'Sladice', sortOrder: 12, visible: true },
  { id: 'stock_raw', name: 'Surovine & skladišče (normativi)', sortOrder: 13, visible: false },
];

export const initialModifierGroups: ModifierGroup[] = [
  {
    id: 'mod-steak-temp',
    name: 'Pečenost zrezka',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-rare', name: 'Krvavo (rare)', priceDeltaCents: 0 },
      { id: 'opt-med-rare', name: 'Srednje krvavo (medium rare)', priceDeltaCents: 0 },
      { id: 'opt-med', name: 'Srednje pečeno (medium)', priceDeltaCents: 0 },
      { id: 'opt-med-well', name: 'Srednje dobro pečeno', priceDeltaCents: 0 },
      { id: 'opt-well', name: 'Dobro pečeno (well done)', priceDeltaCents: 0 },
    ],
  },
  {
    id: 'mod-dressing',
    name: 'Solatni preliv',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-vinaigrette', name: 'Hišni vinaigrette', priceDeltaCents: 0 },
      { id: 'opt-caesar', name: 'Kremni cezar preliv', priceDeltaCents: 0 },
      { id: 'opt-lemon-tahini', name: 'Limonin tahini', priceDeltaCents: 0 },
      { id: 'opt-oil-vinegar', name: 'Oljčno olje in kis', priceDeltaCents: 0 },
    ],
  },
  {
    id: 'mod-bread',
    name: 'Izbira kruha / štručke',
    selectionType: 'single',
    minRequired: 0,
    maxAllowed: 1,
    options: [
      { id: 'opt-brioche', name: 'Brioš štručka', priceDeltaCents: 0 },
      { id: 'opt-sourdough', name: 'Kmečki kruh z drožmi', priceDeltaCents: 0 },
      { id: 'opt-gf-bread', name: 'Brezglutenska štručka', priceDeltaCents: 150 },
    ],
  },
  {
    id: 'mod-milk',
    name: 'Izbira mleka',
    selectionType: 'single',
    minRequired: 0,
    maxAllowed: 1,
    options: [
      { id: 'opt-whole-milk', name: 'Polnomastno mleko', priceDeltaCents: 0 },
      { id: 'opt-oat-milk', name: 'Ovsena pijača', priceDeltaCents: 75 },
      { id: 'opt-almond-milk', name: 'Mandljeva pijača', priceDeltaCents: 75 },
    ],
  },
  {
    id: 'mod-add-ons',
    name: 'Dodatki',
    selectionType: 'multiple',
    minRequired: 0,
    maxAllowed: 3,
    options: [
      { id: 'opt-bacon', name: 'Dimljena slanina', priceDeltaCents: 300 },
      { id: 'opt-egg', name: 'Pečeno jajce', priceDeltaCents: 200 },
      { id: 'opt-avocado', name: 'Svež avokado', priceDeltaCents: 250 },
      { id: 'opt-chicken', name: 'Piščančje prsi na žaru', priceDeltaCents: 500 },
    ],
  },
  {
    id: 'mod-spice',
    name: 'Stopnja pikantnosti',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-mild', name: 'Blago', priceDeltaCents: 0 },
      { id: 'opt-med-spice', name: 'Srednje', priceDeltaCents: 0 },
      { id: 'opt-hot', name: 'Pekoče', priceDeltaCents: 0 },
    ],
  },
  {
    id: 'mod-pancake-fill',
    name: 'Nadev palačink',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-nutella', name: 'Nutella', priceDeltaCents: 0 },
      { id: 'opt-jam', name: 'Marelična marmelada', priceDeltaCents: 0 },
      { id: 'opt-walnut', name: 'Orehi in čokolada', priceDeltaCents: 100 },
      { id: 'opt-curd', name: 'Skutni nadev', priceDeltaCents: 80 },
    ],
  },
  {
    id: 'mod-pizza-extra',
    name: 'Dodatki na pico',
    selectionType: 'multiple',
    minRequired: 0,
    maxAllowed: 4,
    options: [
      { id: 'opt-extra-cheese', name: 'Dodatni sir', priceDeltaCents: 150 },
      { id: 'opt-extra-ham', name: 'Dodatna šunka', priceDeltaCents: 180 },
      { id: 'opt-extra-egg', name: 'Jajce', priceDeltaCents: 150 },
      { id: 'opt-extra-arugula', name: 'Sveža rukola', priceDeltaCents: 120 },
      { id: 'opt-extra-garlic', name: 'Česnov rob', priceDeltaCents: 80 },
    ],
  },
  {
    id: 'mod-drink-ice',
    name: 'Postrežba pijače',
    selectionType: 'multiple',
    minRequired: 0,
    maxAllowed: 2,
    options: [
      { id: 'opt-ice', name: 'Z ledom', priceDeltaCents: 0 },
      { id: 'opt-lemon', name: 'Rezina limone', priceDeltaCents: 0 },
      { id: 'opt-no-ice', name: 'Brez ledu', priceDeltaCents: 0 },
    ],
  },
];

interface StockSeedSpec {
  station: Station;
  trackStock: boolean;
  onHand: number;
  par: number;
  lowAt: number;
}

const ITEM_SPECS: Record<string, StockSeedSpec> = {
  'item-1': { station: 'pastry', trackStock: true, onHand: 16, par: 24, lowAt: 6 },
  'item-2': { station: 'cold', trackStock: true, onHand: 9, par: 16, lowAt: 4 },
  'item-3': { station: 'fry', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-4': { station: 'grill', trackStock: true, onHand: 18, par: 24, lowAt: 5 },
  'item-5': { station: 'cold', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-6': { station: 'cold', trackStock: true, onHand: 7, par: 12, lowAt: 3 },
  'item-7': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-8': { station: 'grill', trackStock: true, onHand: 4, par: 18, lowAt: 4 },
  'item-9': { station: 'grill', trackStock: true, onHand: 11, par: 16, lowAt: 4 },
  'item-10': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-11': { station: 'grill', trackStock: true, onHand: 8, par: 14, lowAt: 3 },
  'item-12': { station: 'grill', trackStock: true, onHand: 14, par: 20, lowAt: 4 },
  'item-13': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-14': { station: 'grill', trackStock: true, onHand: 3, par: 12, lowAt: 3 },
  'item-15': { station: 'fry', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-16': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-17': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-18': { station: 'cold', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-19': { station: 'fry', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-20': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-21': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-22': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-23': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-24': { station: 'bar', trackStock: true, onHand: 20, par: 36, lowAt: 6 },
  'item-25': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-26': { station: 'bar', trackStock: true, onHand: 48, par: 80, lowAt: 12 },
  'item-27': { station: 'bar', trackStock: true, onHand: 22, par: 32, lowAt: 6 },
  'item-28': { station: 'pastry', trackStock: true, onHand: 6, par: 12, lowAt: 3 },
  'item-29': { station: 'pastry', trackStock: true, onHand: 10, par: 14, lowAt: 3 },
  'item-30': { station: 'pastry', trackStock: true, onHand: 0, par: 10, lowAt: 2 },
};

function makeMenuItem(
  base: Omit<
    MenuItem,
    | 'station'
    | 'image'
    | 'imageAlt'
    | 'trackStock'
    | 'stockOnHand'
    | 'parLevel'
    | 'lowStockAt'
    | 'autoEightySixed'
  >,
  specOverride?: Partial<StockSeedSpec> & { stockUnit?: string }
): MenuItem {
  const spec = ITEM_SPECS[base.id] || {
    station: specOverride?.station ?? 'grill',
    trackStock: specOverride?.trackStock ?? false,
    onHand: specOverride?.onHand ?? 0,
    par: specOverride?.par ?? 0,
    lowAt: specOverride?.lowAt ?? 0,
  };
  const photo = PHOTO_BY_ITEM_ID.get(base.id);
  return {
    ...base,
    station: specOverride?.station ?? spec.station,
    image: photo ? `${DISH_IMAGES_BASE_URL}/${photo.file}` : null,
    imageAlt: photo ? photo.alt : '',
    trackStock: specOverride?.trackStock ?? spec.trackStock,
    stockOnHand: specOverride?.onHand ?? spec.onHand,
    parLevel: specOverride?.par ?? spec.par,
    lowStockAt: specOverride?.lowAt ?? spec.lowAt,
    autoEightySixed: base.id === 'item-30',
    ...(specOverride?.stockUnit ? { stockUnit: specOverride.stockUnit } : {}),
  };
}

export const initialMenuItems: MenuItem[] = [
  makeMenuItem({ id: 'item-1', code: 'PRJ-01', name: 'Fokača iz krušne peči', category: 'starters', description: 'Sveže pečena rožmarinova fokača, morska sol, ekstra deviško oljčno olje', priceCents: 650, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten (pšenica), rožmarin, oljčno olje', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-2', code: 'PRJ-02', name: 'Burrata s paradižniki', category: 'starters', description: 'Kremna burrata, pisani zreli paradižniki, sveža bazilika, starani balzamični kis', priceCents: 1250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko (burrata), bazilika', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-3', code: 'PRJ-03', name: 'Hrustljavi kalamari', category: 'starters', description: 'Ocvrti jadranski kalamari, vloženi čili, limonin aioli s kaprami', priceCents: 1400, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mehkužci, jajce, gluten', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-4', code: 'PRJ-04', name: 'Bučna kremna juha', category: 'starters', description: 'Pečena maslena buča, pražena bučna semena, rjavo maslo z žajbljem', priceCents: 750, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko (maslo), semena', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-5', code: 'PRJ-05', name: 'Cezarjeva solata', category: 'starters', description: 'Hrustljava rimska solata, parmezan, česnovi krutoni, limonin preliv z inčuni', priceCents: 1050, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, ribe (inčuni), gluten', modifierGroupIds: ['mod-dressing', 'mod-add-ons'] }),
  makeMenuItem({ id: 'item-6', code: 'PRJ-06', name: 'Lokalni narezek', category: 'starters', description: 'Kraški pršut, domača salama, zorjeni sir, kisle kumarice, kruh z drožmi', priceCents: 1650, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, gluten', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-7', code: 'GLV-01', name: 'Domači tagliatelle z ragujem', category: 'mains', description: 'Ročno valjani jajčni tagliatelle, počasi kuhani goveji ragu bolognese, parmezan', priceCents: 1750, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Jajce, gluten, mleko', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-8', code: 'GLV-02', name: 'Ribeye zrezek 280 g', category: 'mains', description: 'Goveji ribeye s paše, česnovo zeliščno maslo, karamelizirana šalotka', priceCents: 2950, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko (maslo)', modifierGroupIds: ['mod-steak-temp', 'mod-add-ons'] }),
  makeMenuItem({ id: 'item-9', code: 'GLV-03', name: 'Pečen losos na leči', category: 'mains', description: 'File lososa s hrustljavo kožico, dušena francoska leča, blitva, koprova emulzija', priceCents: 2350, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Ribe (losos)', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-10', code: 'GLV-04', name: 'Domači smash burger', category: 'mains', description: 'Dva goveja polpeta, zorjeni cheddar, rdeča čebula, domače kumarice, hišna omaka', priceCents: 1490, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, jajce, gluten', modifierGroupIds: ['mod-bread', 'mod-add-ons'] }),
  makeMenuItem({ id: 'item-11', code: 'GLV-05', name: 'Pečena polovica piščanca', category: 'mains', description: 'Ekološki piščanec, salsa verde, krompirjev pire, naravna omaka', priceCents: 1950, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-12', code: 'GLV-06', name: 'Rižota z jurčki in tartufi', category: 'mains', description: 'Riž carnaroli, jurčki in lisičke, črni tartuf, mascarpone, hrustljavi timijan', priceCents: 1850, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko (mascarpone)', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-13', code: 'GLV-07', name: 'Zapečeni jajčevci parmigiana', category: 'mains', description: 'Pečeni jajčevci v plasteh, paradižnikova omaka San Marzano, sveža mocarela, bazilika', priceCents: 1650, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-14', code: 'GLV-08', name: 'Hrustljavi račji confit', category: 'mains', description: 'Počasi pečeno račje bedro, beli fižol s panceto, pomarančna glazura', priceCents: 2450, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-15', code: 'PRL-01', name: 'Krompirček z rožmarinom', category: 'sides', description: 'Ročno rezan krompirček, ocvrt rožmarin, česnovo olje, morska sol', priceCents: 550, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-16', code: 'PRL-02', name: 'Pečeni brokolini', category: 'sides', description: 'Brokolini z žara, hrustljavi česen, kalabrijski čili, limonina lupinica', priceCents: 650, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-17', code: 'PRL-03', name: 'Mac & cheese s tartufi', category: 'sides', description: 'Testenine cavatappi, zorjeni gruyère in cheddar, drobtine s črnim tartufom', priceCents: 850, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, gluten', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-18', code: 'PRL-04', name: 'Zeliščna vrtna solata', category: 'sides', description: 'Mlada listnata solata, krebuljica, pehtran, redkvice', priceCents: 500, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-dressing'] }),
  makeMenuItem({ id: 'item-19', code: 'PRL-05', name: 'Pečeni mladi krompir', category: 'sides', description: 'Hrustljavo pečeni mladi krompir, dimljena sol, omaka chimichurri', priceCents: 580, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-20', code: 'PIJ-01', name: 'Filter kava', category: 'coffee', description: 'Sveže pripravljena kava srednjega praženja iz Kolumbije', priceCents: 280, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: ['mod-milk'] }),
  makeMenuItem({ id: 'item-21', code: 'PIJ-02', name: 'Espresso / Americano', category: 'coffee', description: 'Dvojni espresso hišne mešanice, po želji z vročo vodo', priceCents: 250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: ['mod-milk'] }),
  makeMenuItem({ id: 'item-22', code: 'PIJ-03', name: 'Nitro hladno varjena kava', category: 'coffee', description: '16-urno hladno varjena kava na točenje s kremasto peno', priceCents: 390, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: ['mod-milk'] }),
  makeMenuItem({ id: 'item-23', code: 'PIJ-04', name: 'Ledeni čaj hibiskus', category: 'drinks', description: 'Brezkofeinski zeliščni čaj iz cvetov hibiskusa in sveže mete', priceCents: 350, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-24', code: 'PIJ-05', name: 'Mineralna voda 0,75 l', category: 'drinks', description: 'Naravna gazirana mineralna voda v steklenici', priceCents: 450, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-25', code: 'PIJ-06', name: 'Domača limonada', category: 'drinks', description: 'Sveže stisnjena limona s trsnim sladkorjem in vejico timijana', priceCents: 380, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-26', code: 'PIJ-07', name: 'Lokalno kraft pivo IPA 0,5 l', category: 'beer', description: 'Točeno motno pivo s tropskimi hmeljnimi notami, 6,8 % alk.', priceCents: 550, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, gluten', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-27', code: 'PIJ-08', name: 'Modri pinot (kozarec 0,15 l)', category: 'wine', description: 'Vipavska dolina, note rdeče češnje in finih taninov', priceCents: 650, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, sulfiti', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-28', code: 'SLA-01', name: 'Čokoladna torta brez moke', category: 'desserts', description: '70 % temna čokolada Valrhona, slana karamela, vaniljev mascarpone', priceCents: 750, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, jajce, soja', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-29', code: 'SLA-02', name: 'Vaniljeva panna cotta', category: 'desserts', description: 'Svilnata smetanova krema z madagaskarsko vaniljo in robidami', priceCents: 680, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-30', code: 'SLA-03', name: 'Limonina pita', category: 'desserts', description: 'Krhko masleno testo, kisla limonina krema, ožgan švicarski mering', priceCents: 720, taxCategory: 'reduced', available: false, archived: false, ingredientsAllergens: 'Mleko, jajce, gluten', modifierGroupIds: [] }),

  // Zajtrki & prigrizki
  makeMenuItem({ id: 'item-31', code: 'ZAJ-01', name: 'Topli sendvič (tost) s šunko in sirom', category: 'breakfast', description: 'Hrustljavo zapečen toast s kuhano šunko in topljenim sirom', priceCents: 480, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-32', code: 'ZAJ-02', name: 'Klubski sendvič s piščancem in slanino', category: 'breakfast', description: 'Popečen toast v treh nadstropjih, piščančji file, slanina, jajce, solata, pomfri', priceCents: 890, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, jajce, mleko', modifierGroupIds: [] }, { station: 'cold' }),
  makeMenuItem({ id: 'item-33', code: 'ZAJ-03', name: 'Jajca na oko ali umešana (3 jajca)', category: 'breakfast', description: 'Tri sveža domača jajca s popečenim kruhom z drožmi', priceCents: 620, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Jajce, gluten', modifierGroupIds: ['mod-add-ons'] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-34', code: 'ZAJ-04', name: 'Omleta s šunko, sirom in gobami', category: 'breakfast', description: 'Bogata omleta iz treh jajc s šunko, edamcem, šampinjoni in kruhom', priceCents: 750, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Jajce, mleko, gluten', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-35', code: 'ZAJ-05', name: 'Masleni rogljiček', category: 'breakfast', description: 'Sveže pečen francoski masleni rogljiček', priceCents: 240, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, jajce', modifierGroupIds: [] }, { station: 'pastry', trackStock: true, onHand: 24, par: 30, lowAt: 6, stockUnit: 'kos' }),
  makeMenuItem({ id: 'item-36', code: 'ZAJ-06', name: 'Čokoladni rogljiček', category: 'breakfast', description: 'Listnati rogljiček s polnilom temne čokolade', priceCents: 280, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, jajce, soja', modifierGroupIds: [] }, { station: 'pastry', trackStock: true, onHand: 18, par: 24, lowAt: 5, stockUnit: 'kos' }),

  // Dodatne predjedi & juhe
  makeMenuItem({ id: 'item-37', code: 'PRJ-07', name: 'Goveja juha z domačimi rezanci', category: 'starters', description: 'Tradicionalna bistra goveja juha z rezanci in svežim peteršiljem', priceCents: 450, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, jajce, zelena', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-38', code: 'PRJ-08', name: 'Gobova juha z jurčki in ajdovo kašo', category: 'starters', description: 'Gosta domača gobova juha z ajdovo kašo in kislo smetano', priceCents: 580, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, zelena', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-39', code: 'PRJ-09', name: 'Tatarski biftek s toastom in maslom (200 g)', category: 'starters', description: 'Ročno sekljana goveja pljučna s hišnimi začimbami, maslom in toplim toastom', priceCents: 1890, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Jajce, gluten, mleko, gorčica', modifierGroupIds: ['mod-spice'] }, { station: 'cold' }),
  makeMenuItem({ id: 'item-40', code: 'PRJ-10', name: 'Kranjska klobasa s hrenom in gorčico', category: 'starters', description: 'Parjena kranjska klobasa (1 par), sveže nariban hren, gorčica in žemlja', priceCents: 850, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gorčica, gluten', modifierGroupIds: [] }, { station: 'grill' }),

  // Klasične glavne jedi & žar
  makeMenuItem({ id: 'item-41', code: 'GLV-09', name: 'Dunajski zrezek (svinjski) s pomfrijem', category: 'mains', description: 'Hrustljavo ocvrt svinjski zrezek, ocvrt krompirček in rezina limone', priceCents: 1350, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, jajce', modifierGroupIds: [] }, { station: 'fry' }),
  makeMenuItem({ id: 'item-42', code: 'GLV-10', name: 'Piščančji dunajski s pomfrijem', category: 'mains', description: 'Ocvrt piščančji file v zlatih drobtinah s hrustljavim pomfrijem', priceCents: 1390, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, jajce', modifierGroupIds: [] }, { station: 'fry' }),
  makeMenuItem({ id: 'item-43', code: 'GLV-11', name: 'Ocvrti sir s pomfrijem in tatarsko omako', category: 'mains', description: 'Dvojno paniran sir edamec, krompirček in domača tatarska omaka', priceCents: 1190, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, gluten, jajce', modifierGroupIds: [] }, { station: 'fry' }),
  makeMenuItem({ id: 'item-44', code: 'GLV-12', name: 'Čevapčiči v lepinji s kajmakom (10 kos)', category: 'mains', description: 'Deset govejih čevapčičev z žara v topli lepinji s kajmakom, ajvarjem in čebulo', priceCents: 1250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-45', code: 'GLV-13', name: 'Polnjena pleskavica s sirom in lepinjo', category: 'mains', description: 'Sočna pleskavica z žara polnjena s sirom, kajmak, ajvar in lepinja', priceCents: 1390, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: ['mod-spice'] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-46', code: 'GLV-14', name: 'Lignji na žaru s tržaško omako in blitvo', category: 'mains', description: 'Jadranski lignji z žara, krompir z blitvo, česen, peteršilj in oljčno olje', priceCents: 1650, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mehkužci', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-47', code: 'GLV-15', name: 'Ocvrti lignji s pomfrijem in tatarsko', category: 'mains', description: 'Hrustljavi ocvrti lignji, krompirček, limona in tatarska omaka', priceCents: 1550, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mehkužci, gluten, jajce', modifierGroupIds: [] }, { station: 'fry' }),
  makeMenuItem({ id: 'item-48', code: 'GLV-16', name: 'Piščančji file na žaru z zeliščnim maslom', category: 'mains', description: 'Piščančje prsi z žara, zeliščno maslo in pečena zelenjava', priceCents: 1290, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-49', code: 'GLV-17', name: 'Goveji golaž s polento ali kruhovim cmokom', category: 'mains', description: 'Počasi dušen goveji golaž z domačo polento ali kruhovimi cmoki', priceCents: 1350, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten', modifierGroupIds: [] }, { station: 'grill' }),

  // Pice
  makeMenuItem({ id: 'item-50', code: 'PIC-01', name: 'Pica Margerita', category: 'pizza', description: 'Pelati, mocarela, sveža bazilika, ekstra deviško oljčno olje', priceCents: 950, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: ['mod-pizza-extra'] }, { station: 'oven' }),
  makeMenuItem({ id: 'item-51', code: 'PIC-02', name: 'Pica Klasika (šunka, sir, gobe)', category: 'pizza', description: 'Pelati, sir, kuhana šunka, sveži šampinjoni, origano', priceCents: 1150, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: ['mod-pizza-extra'] }, { station: 'oven' }),
  makeMenuItem({ id: 'item-52', code: 'PIC-03', name: 'Kraška pica (pršut, rukola, parmezan)', category: 'pizza', description: 'Pelati, mocarela, kraški pršut, sveža rukola, lističi parmezana', priceCents: 1390, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: ['mod-pizza-extra'] }, { station: 'oven' }),
  makeMenuItem({ id: 'item-53', code: 'PIC-04', name: 'Pica Štirje siri', category: 'pizza', description: 'Pelati, mocarela, gorgonzola, edamec, parmezan', priceCents: 1250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: ['mod-pizza-extra'] }, { station: 'oven' }),
  makeMenuItem({ id: 'item-54', code: 'PIC-05', name: 'Pica Tunina s čebulo in koruzo', category: 'pizza', description: 'Pelati, sir, tuna v oljčnem olju, rdeča čebula, sladka koruza', priceCents: 1220, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, ribe', modifierGroupIds: ['mod-pizza-extra'] }, { station: 'oven' }),
  makeMenuItem({ id: 'item-55', code: 'PIC-06', name: 'Pica Diavola (pikantna salama)', category: 'pizza', description: 'Pelati, mocarela, pikantna salama, feferoni, čili olje', priceCents: 1280, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko', modifierGroupIds: ['mod-pizza-extra', 'mod-spice'] }, { station: 'oven' }),

  // Priloge & solate
  makeMenuItem({ id: 'item-56', code: 'PRL-06', name: 'Mešana sezonska solata', category: 'sides', description: 'Sveža zelena solata, paradižnik, kumare, paprika in zelje', priceCents: 480, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-dressing'] }, { station: 'cold' }),
  makeMenuItem({ id: 'item-57', code: 'PRL-07', name: 'Šopska solata s feta sirom', category: 'sides', description: 'Paradižnik, kumare, paprika, čebula in nariban beli sir', priceCents: 620, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }, { station: 'cold' }),
  makeMenuItem({ id: 'item-58', code: 'PRL-08', name: 'Kajmak ali ajvar (porcija)', category: 'sides', description: 'Domači kremni kajmak ali pečeni ajvar kot priloga k žaru', priceCents: 250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }, { station: 'cold' }),
  makeMenuItem({ id: 'item-59', code: 'PRL-09', name: 'Lepinja z žara', category: 'sides', description: 'Sveže popečena lepinja z žara', priceCents: 280, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten', modifierGroupIds: [] }, { station: 'grill' }),
  makeMenuItem({ id: 'item-60', code: 'PRL-10', name: 'Pečena sezonska zelenjava', category: 'sides', description: 'Bučke, paprika, jajčevci in šampinjoni z žara', priceCents: 550, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }, { station: 'grill' }),

  // Kava & topli napitki
  makeMenuItem({ id: 'item-61', code: 'KAV-01', name: 'Espresso', category: 'coffee', description: 'Klasična kratka kava s kremasto peno', priceCents: 210, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: ['mod-milk'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-62', code: 'KAV-02', name: 'Kava z mlekom / Macchiato', category: 'coffee', description: 'Espresso z nežno spenjenim toplim mlekom', priceCents: 240, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein, mleko', modifierGroupIds: ['mod-milk'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-63', code: 'KAV-03', name: 'Cappuccino', category: 'coffee', description: 'Espresso z bogato mlečno peno', priceCents: 260, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein, mleko', modifierGroupIds: ['mod-milk'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-64', code: 'KAV-04', name: 'Bela kava / Latte macchiato', category: 'coffee', description: 'Velika kava s toplim mlekom in mlečno peno', priceCents: 290, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein, mleko', modifierGroupIds: ['mod-milk'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-65', code: 'KAV-05', name: 'Podaljšana kava', category: 'coffee', description: 'Podaljšan espresso v večji skodelici', priceCents: 230, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: ['mod-milk'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-66', code: 'KAV-06', name: 'Kava s smetano', category: 'coffee', description: 'Podaljšana kava s sveže stepeno sladko smetano', priceCents: 280, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein, mleko', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-67', code: 'KAV-07', name: 'Brezkofeinska kava z mlekom', category: 'coffee', description: 'Brezkofeinski espresso s toplim mlekom', priceCents: 250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: ['mod-milk'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-68', code: 'KAV-08', name: 'Čaj (zeliščni / sadni / zeleni) z medom', category: 'coffee', description: 'Skodelica vročega čaja z medom in rezino limone', priceCents: 270, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-69', code: 'KAV-09', name: 'Vroča čokolada', category: 'coffee', description: 'Gosta vroča temna čokolada s smetano', priceCents: 360, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, soja', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-70', code: 'KAV-10', name: 'Kakav', category: 'coffee', description: 'Topel mlečni kakav za otroke in odrasle', priceCents: 290, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }, { station: 'bar' }),

  // Brezalkoholne pijače
  makeMenuItem({ id: 'item-71', code: 'BRZ-01', name: 'Radenska Classic 0,25 l', category: 'drinks', description: 'Naravna gazirana mineralna voda v steklenici 0,25 l', priceCents: 280, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 48, par: 72, lowAt: 12, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-72', code: 'BRZ-02', name: 'Naravna voda 0,5 l (negazirana)', category: 'drinks', description: 'Izvirska negazirana voda 0,5 l', priceCents: 250, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 36, par: 60, lowAt: 10, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-73', code: 'BRZ-03', name: 'Coca-Cola / Coca-Cola Zero 0,25 l', category: 'drinks', description: 'Ohlajena steklenica 0,25 l z limono', priceCents: 340, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 48, par: 72, lowAt: 12, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-74', code: 'BRZ-04', name: 'Cockta Original 0,275 l', category: 'drinks', description: 'Legendarna slovenska pijača iz šipka in zelišč', priceCents: 340, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 36, par: 48, lowAt: 10, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-75', code: 'BRZ-05', name: 'Fanta Orange 0,25 l', category: 'drinks', description: 'Gazirana osvežilna pijača z okusom pomaranče', priceCents: 340, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 24, par: 48, lowAt: 8, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-76', code: 'BRZ-06', name: 'Sprite 0,25 l', category: 'drinks', description: 'Gazirana osvežilna pijača z okusom limone in limete', priceCents: 340, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 24, par: 48, lowAt: 8, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-77', code: 'BRZ-07', name: 'Schweppes Tonic / Bitter Lemon 0,25 l', category: 'drinks', description: 'Klasik tonic water ali bitter lemon v steklenici', priceCents: 350, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 24, par: 48, lowAt: 8, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-78', code: 'BRZ-08', name: 'Ledeni čaj breskev 0,25 l', category: 'drinks', description: 'Ohlajen ledeni čaj z okusom breskve', priceCents: 330, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 24, par: 48, lowAt: 8, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-79', code: 'BRZ-09', name: 'Jabolčni ali pomarančni sok 0,2 l', category: 'drinks', description: '100 % sadni sok v steklenički', priceCents: 320, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar', trackStock: true, onHand: 30, par: 48, lowAt: 10, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-80', code: 'BRZ-10', name: 'Sveže stisnjen pomarančni sok 0,2 l', category: 'drinks', description: 'Sveže stisnjene pomaranče ob naročilu', priceCents: 450, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-81', code: 'BRZ-11', name: 'Cedevita (pomaranča / limona) 0,3 l', category: 'drinks', description: 'Vitaminski napitek pripravljen s svežo vodo', priceCents: 290, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Brez', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-82', code: 'BRZ-12', name: 'Energijski napitek Red Bull 0,25 l', category: 'drinks', description: 'Ohlajena pločevinka energijskega napitka', priceCents: 420, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Kofein', modifierGroupIds: [] }, { station: 'bar', trackStock: true, onHand: 20, par: 36, lowAt: 6, stockUnit: 'kos' }),

  // Pivo, vino & žganje
  makeMenuItem({ id: 'item-83', code: 'ALK-01', name: 'Točeno svetlo pivo (Laško / Union) 0,5 l', category: 'beer', description: 'Sveže natočeno slovensko svetlo pivo 0,5 l', priceCents: 390, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, gluten', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-84', code: 'ALK-02', name: 'Točeno svetlo pivo (Laško / Union) 0,3 l', category: 'beer', description: 'Sveže natočeno slovensko svetlo pivo 0,3 l', priceCents: 310, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, gluten', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-85', code: 'ALK-03', name: 'Stekleničeno pivo 0,5 l (svetlo / temno)', category: 'beer', description: 'Laško Zlatorog, Union ali temno pivo v steklenici 0,5 l', priceCents: 390, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, gluten', modifierGroupIds: [] }, { station: 'bar', trackStock: true, onHand: 40, par: 72, lowAt: 12, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-86', code: 'ALK-04', name: 'Radler grenivka / limona 0,5 l', category: 'beer', description: 'Osvežilna mešanica piva in sadnega soka', priceCents: 380, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, gluten', modifierGroupIds: [] }, { station: 'bar', trackStock: true, onHand: 24, par: 48, lowAt: 8, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-87', code: 'ALK-05', name: 'Brezalkoholno pivo 0,0 % (0,5 l)', category: 'beer', description: 'Brezalkoholno pivo 0,0 % v steklenici', priceCents: 370, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten', modifierGroupIds: [] }, { station: 'bar', trackStock: true, onHand: 16, par: 24, lowAt: 6, stockUnit: 'stekl.' }),
  makeMenuItem({ id: 'item-88', code: 'ALK-06', name: 'Belo vino (Malvazija / Haložan) 0,1 l', category: 'wine', description: 'Sveže suho belo vino hišnega vinarja', priceCents: 320, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, sulfiti', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-89', code: 'ALK-07', name: 'Rdeče vino (Refošk / Cabernet) 0,1 l', category: 'wine', description: 'Polno rdeče vino z obale ali Goriških brd', priceCents: 340, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, sulfiti', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-90', code: 'ALK-08', name: 'Špricer (belo vino + Radenska 0,2 l)', category: 'wine', description: 'Klasični špricer iz hišnega belega vina in Radenske', priceCents: 330, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, sulfiti', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-91', code: 'ALK-09', name: 'Aperol Spritz 0,25 l', category: 'cocktails', description: 'Aperol, peneče vino, soda, led in rezina pomaranče', priceCents: 750, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, sulfiti', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-92', code: 'ALK-10', name: 'Hugo Spritz 0,25 l', category: 'cocktails', description: 'Bezgov sirup, peneče vino, soda, meta in limeta', priceCents: 750, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, sulfiti', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-93', code: 'ALK-11', name: 'Gin Tonic 0,25 l', category: 'cocktails', description: 'Premium suhi gin, tonic, led in brinove jagode', priceCents: 790, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-94', code: 'ALK-12', name: 'Pelinkovec / Jägermeister 0,03 l', category: 'alcohol', description: 'Zeliščni grenki liker z ledom in limono', priceCents: 360, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol', modifierGroupIds: ['mod-drink-ice'] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-95', code: 'ALK-13', name: 'Borovničevec / Viljamovka 0,03 l', category: 'alcohol', description: 'Domači borovničev liker ali hruškovo žganje', priceCents: 380, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol', modifierGroupIds: [] }, { station: 'bar' }),
  makeMenuItem({ id: 'item-96', code: 'ALK-14', name: 'Whiskey / Rum Cola 0,25 l', category: 'cocktails', description: 'Klasična mešanica z ledom in limeto', priceCents: 690, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alkohol, kofein', modifierGroupIds: [] }, { station: 'bar' }),

  // Dodatne klasične sladice
  makeMenuItem({ id: 'item-97', code: 'SLA-04', name: 'Domače palačinke (2 kom)', category: 'desserts', description: 'Dve sveže pečeni palačinki z izbranim nadevom in sladkorjem v prahu', priceCents: 550, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, jajce', modifierGroupIds: ['mod-pancake-fill'] }, { station: 'pastry' }),
  makeMenuItem({ id: 'item-98', code: 'SLA-05', name: 'Jabolčni zavitek (štrudelj)', category: 'desserts', description: 'Topel domači jabolčni zavitek s cimetom in vaniljevo omako', priceCents: 520, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, jajce', modifierGroupIds: [] }, { station: 'pastry', trackStock: true, onHand: 12, par: 16, lowAt: 4, stockUnit: 'por.' }),
  makeMenuItem({ id: 'item-99', code: 'SLA-06', name: 'Blejska kremna rezina', category: 'desserts', description: 'Klasična vaniljeva kremna rezina s smetano in hrustljavim testom', priceCents: 590, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, jajce', modifierGroupIds: [] }, { station: 'pastry', trackStock: true, onHand: 10, par: 16, lowAt: 4, stockUnit: 'kos' }),
  makeMenuItem({ id: 'item-100', code: 'SLA-07', name: 'Prekmurska gibanica', category: 'desserts', description: 'Tradicionalna plastena sladica z makom, skuto, orehi in jabolki', priceCents: 650, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Gluten, mleko, jajce, oreščki', modifierGroupIds: [] }, { station: 'pastry', trackStock: true, onHand: 8, par: 12, lowAt: 3, stockUnit: 'kos' }),
  makeMenuItem({ id: 'item-101', code: 'SLA-08', name: 'Klasični tiramisu', category: 'desserts', description: 'Italijanska sladica z mascarpone kremo, savoiardi piškoti in espressom', priceCents: 620, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko, jajce, gluten, kofein', modifierGroupIds: [] }, { station: 'pastry', trackStock: true, onHand: 10, par: 14, lowAt: 3, stockUnit: 'por.' }),
  makeMenuItem({ id: 'item-102', code: 'SLA-09', name: 'Kepica sladoleda (vanilja / čokolada / jagoda)', category: 'desserts', description: 'Kepica obrtniškega sladoleda po izbiri s smetano', priceCents: 260, taxCategory: 'reduced', available: true, archived: false, ingredientsAllergens: 'Mleko', modifierGroupIds: [] }, { station: 'pastry' }),
  ...HOSPITALITY_EXTRA_ITEMS,
  ...HOSPITALITY_FOOD_ITEMS,
];

export const initialTables: RestaurantTable[] = [
  { id: 'tbl-1', number: 1, area: 'Jedilnica', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-2', number: 2, area: 'Jedilnica', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-3', number: 3, area: 'Jedilnica', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-4', number: 4, area: 'Jedilnica', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-5', number: 5, area: 'Jedilnica', capacity: 6, shape: 'booth', status: 'needs_cleaning', currentOrderId: null },
  { id: 'tbl-6', number: 6, area: 'Jedilnica', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-7', number: 7, area: 'Jedilnica', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-8', number: 8, area: 'Jedilnica', capacity: 8, shape: 'booth', status: 'available', currentOrderId: null },
  { id: 'tbl-9', number: 9, area: 'Jedilnica', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-11', number: 11, area: 'Terasa', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-12', number: 12, area: 'Terasa', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-13', number: 13, area: 'Terasa', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-14', number: 14, area: 'Terasa', capacity: 6, shape: 'booth', status: 'available', currentOrderId: null },
];

const CUSTOMER_BASE: Array<Omit<Customer, 'lastVisit'> & { daysAgo: number }> = [
  { id: 'cust-1', name: 'Nina Vidmar', phone: '041 432 110', email: 'nina.vidmar@primer.si', serviceNotes: 'Raje sedi v mirnem kotu; brezglutenska prehrana', orderCount: 14, daysAgo: 2, netPaidCents: 68450 },
  { id: 'cust-2', name: 'Marko Krajnc', phone: '031 891 230', email: 'marko.k@služba.si', serviceNotes: 'Pogosto kosilo za s seboj; vedno dodatne serviete', orderCount: 22, daysAgo: 0, netPaidCents: 41200 },
  { id: 'cust-3', name: 'Eva Potočnik', phone: '040 778 994', email: 'eva.potocnik@primer.si', serviceNotes: 'Modri pinot rahlo ohlajen', orderCount: 8, daysAgo: 4, netPaidCents: 39500 },
  { id: 'cust-4', name: 'Matej Žagar', phone: '051 667 123', email: 'matej.zagar@primer.si', serviceNotes: 'Poslovna kosila; hitra izdaja računa', orderCount: 11, daysAgo: 8, netPaidCents: 91400 },
  { id: 'cust-5', name: 'Tina Kos', phone: '041 223 456', email: 'tina.kos@primer.si', serviceNotes: 'Vegetarijanka; obožuje rižoto z jurčki', orderCount: 6, daysAgo: 6, netPaidCents: 18200 },
  { id: 'cust-6', name: 'Domen Mlakar', phone: '031 334 567', email: 'domen.mlakar@primer.si', serviceNotes: 'Vedno naroči espresso po večerji', orderCount: 19, daysAgo: 1, netPaidCents: 74800 },
  { id: 'cust-7', name: 'Petra Golob', phone: '040 445 678', email: 'petra.golob@primer.si', serviceNotes: 'Alergija na oreščke', orderCount: 4, daysAgo: 14, netPaidCents: 16500 },
  { id: 'cust-8', name: 'Rok Bergant', phone: '051 556 789', email: 'rok.bergant@primer.si', serviceNotes: 'Redni gost ob nedeljskih kosilih', orderCount: 15, daysAgo: 2, netPaidCents: 52000 },
  { id: 'cust-9', name: 'Urška Bizjak', phone: '041 667 890', email: 'urska.bizjak@primer.si', serviceNotes: 'Raje sedi na terasi ob lepem vremenu', orderCount: 9, daysAgo: 7, netPaidCents: 38900 },
  { id: 'cust-10', name: 'Žiga Kralj', phone: '031 778 901', email: 'ziga.kralj@primer.si', serviceNotes: 'Zrezek vedno medium rare', orderCount: 12, daysAgo: 3, netPaidCents: 64200 },
  { id: 'cust-11', name: 'Sara Rozman', phone: '040 889 012', email: 'sara.rozman@primer.si', serviceNotes: 'Rada pije ledeni čaj hibiskus', orderCount: 7, daysAgo: 11, netPaidCents: 21500 },
  { id: 'cust-12', name: 'Andrej Hribar', phone: '051 990 123', email: 'andrej.hribar@primer.si', serviceNotes: 'Stalni gost za tagliatelle z ragujem', orderCount: 18, daysAgo: 1, netPaidCents: 83100 },
  { id: 'cust-13', name: 'Klara Korošec', phone: '041 101 234', email: 'klara.korosec@primer.si', serviceNotes: 'Organizatorka mesečnega knjižnega kluba', orderCount: 5, daysAgo: 19, netPaidCents: 34000 },
  { id: 'cust-14', name: 'Nejc Breznik', phone: '031 212 345', email: 'nejc.breznik@primer.si', serviceNotes: 'Hiter prevzem v času malice', orderCount: 13, daysAgo: 5, netPaidCents: 29800 },
  { id: 'cust-15', name: 'Katja Jelen', phone: '040 323 456', email: 'katja.jelen@primer.si', serviceNotes: 'Soseda; redna gostja za kavo in sladico', orderCount: 10, daysAgo: 3, netPaidCents: 27500 },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rng: () => number, items: Array<{ value: T; weight: number }>): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const it of items) {
    r -= it.weight;
    if (r <= 0) return it.value;
  }
  return items[items.length - 1].value;
}

export function buildSeed(now: Date): {
  settings: RestaurantSettings;
  operators: Operator[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  tables: RestaurantTable[];
  customers: Customer[];
  orders: Order[];
  orderHistory: Order[];
  shifts: Shift[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  discountRules: DiscountRule[];
  stockLog: StockLogEntry[];
  deliveryNotes: DeliveryNote[];
  currentRegisterOrderId: string;
} {
  const rng = mulberry32(8125);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  const at = (dayOffset: number, hhmm: string): string => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(todayMidnight.getTime());
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  const atMin = (dayOffset: number, totalMin: number): string => {
    const d = new Date(todayMidnight.getTime());
    d.setDate(d.getDate() + dayOffset);
    d.setHours(Math.floor(totalMin / 60), totalMin % 60, 0, 0);
    return d.toISOString();
  };

  const ago = (minutes: number): string =>
    new Date(now.getTime() - minutes * 60000).toISOString();

  const plusMin = (iso: string, minutes: number): string =>
    new Date(new Date(iso).getTime() + minutes * 60000).toISOString();

  const customers: Customer[] = CUSTOMER_BASE.map(({ daysAgo, ...rest }) => ({
    ...rest,
    lastVisit: dateKey(addDays(todayMidnight, -daysAgo)),
  }));

  const created30 = at(-30, '10:00');
  const discountRules: DiscountRule[] = [
    {
      id: 'hh-drinks',
      name: 'Vesela ura: pijače',
      description: '25 % popusta na vse brezalkoholne in alkoholne pijače, ponedeljek–petek, 15:00–18:00.',
      trigger: 'scheduled',
      scope: 'category',
      kind: 'percent',
      value: 25,
      categoryIds: ['drinks', 'beer', 'wine', 'alcohol', 'cocktails'],
      itemIds: [],
      days: [1, 2, 3, 4, 5],
      startTime: '15:00',
      endTime: '18:00',
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'hh-bites',
      name: 'Vesela ura: prigrizki',
      description: '2 € popusta na fokačo, kalamare in krompirček v času vesele ure.',
      trigger: 'scheduled',
      scope: 'item',
      kind: 'amount',
      value: 200,
      categoryIds: [],
      itemIds: ['item-1', 'item-3', 'item-15'],
      days: [1, 2, 3, 4, 5],
      startTime: '15:00',
      endTime: '18:00',
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'late-desserts',
      name: 'Večerne sladice',
      description: 'Polovična cena sladic po 21:30, četrtek–sobota.',
      trigger: 'scheduled',
      scope: 'category',
      kind: 'percent',
      value: 50,
      categoryIds: ['desserts'],
      itemIds: [],
      days: [4, 5, 6],
      startTime: '21:30',
      endTime: '23:00',
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'neighbor-10',
      name: 'Sosedski 10 %',
      description: 'Za redne goste iz bližnje soseske.',
      trigger: 'manual',
      scope: 'order',
      kind: 'percent',
      value: 10,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'industry-15',
      name: 'Gostinski 15 %',
      description: 'Za zaposlene v gostinstvu.',
      trigger: 'manual',
      scope: 'order',
      kind: 'percent',
      value: 15,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: true,
      active: true,
      createdAt: created30,
    },
    {
      id: 'staff-50',
      name: 'Malica osebja 50 %',
      description: 'Malica za zaposlene med izmeno.',
      trigger: 'manual',
      scope: 'order',
      kind: 'percent',
      value: 50,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: true,
      active: true,
      createdAt: created30,
    },
    {
      id: 'five-off',
      name: '5 € popusta',
      description: 'Popust ob manjših nevšečnostih.',
      trigger: 'manual',
      scope: 'order',
      kind: 'amount',
      value: 500,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'welcome10',
      name: 'DOBRODOSLI10',
      description: '10 % popusta ob prvem obisku nad 40 €.',
      trigger: 'coupon',
      scope: 'order',
      kind: 'percent',
      value: 10,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: 'DOBRODOSLI10',
      minSubtotalCents: 4000,
      expiresOn: dateKey(addDays(todayMidnight, 30)),
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'brunch5',
      name: 'VIKEND5',
      description: '5 € popusta za vikend račune nad 25 €.',
      trigger: 'coupon',
      scope: 'order',
      kind: 'amount',
      value: 500,
      categoryIds: [],
      itemIds: [],
      days: [0, 6],
      startTime: null,
      endTime: null,
      couponCode: 'VIKEND5',
      minSubtotalCents: 2500,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'spring20',
      name: 'POMLAD20',
      description: 'Spomladanska akcija (potekla).',
      trigger: 'coupon',
      scope: 'order',
      kind: 'percent',
      value: 20,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: 'POMLAD20',
      minSubtotalCents: 0,
      expiresOn: dateKey(addDays(todayMidnight, -20)),
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
  ];

  const menuMap = new Map(initialMenuItems.map((m) => [m.id, m]));
  const modGroupMap = new Map(initialModifierGroups.map((g) => [g.id, g]));
  const discountRuleMap = new Map(discountRules.map((r) => [r.id, r]));

  const checksByWeekday = [30, 22, 24, 26, 30, 38, 42];
  const hourWeights = [
    { value: 11, weight: 4 },
    { value: 12, weight: 12 },
    { value: 13, weight: 10 },
    { value: 14, weight: 4 },
    { value: 15, weight: 3 },
    { value: 16, weight: 4 },
    { value: 17, weight: 8 },
    { value: 18, weight: 14 },
    { value: 19, weight: 16 },
    { value: 20, weight: 12 },
    { value: 21, weight: 7 },
    { value: 22, weight: 2 },
  ];

  const partyWeights = [
    { value: 1, weight: 10 },
    { value: 2, weight: 46 },
    { value: 3, weight: 14 },
    { value: 4, weight: 20 },
    { value: 5, weight: 4 },
    { value: 6, weight: 4 },
    { value: 7, weight: 1 },
    { value: 8, weight: 1 },
  ];

  const starterIds = [
    { value: 'item-1', weight: 14 },
    { value: 'item-2', weight: 10 },
    { value: 'item-3', weight: 12 },
    { value: 'item-4', weight: 7 },
    { value: 'item-5', weight: 9 },
    { value: 'item-6', weight: 6 },
  ];
  const mainIds = [
    { value: 'item-7', weight: 14 },
    { value: 'item-8', weight: 9 },
    { value: 'item-9', weight: 11 },
    { value: 'item-10', weight: 18 },
    { value: 'item-11', weight: 8 },
    { value: 'item-12', weight: 8 },
    { value: 'item-13', weight: 5 },
    { value: 'item-14', weight: 5 },
  ];
  const sideIds = [
    { value: 'item-15', weight: 20 },
    { value: 'item-16', weight: 8 },
    { value: 'item-17', weight: 10 },
    { value: 'item-18', weight: 5 },
    { value: 'item-19', weight: 7 },
  ];
  const dessertIds = [
    { value: 'item-28', weight: 10 },
    { value: 'item-29', weight: 7 },
    { value: 'item-30', weight: 6 },
  ];

  const drinkWeightsForHour = (hour: number) => {
    const coffeeMult = hour < 16 ? 2 : 1;
    const alcMult = hour < 16 ? 0.4 : 1;
    return [
      { value: 'item-20', weight: 6 * coffeeMult },
      { value: 'item-21', weight: 7 * coffeeMult },
      { value: 'item-22', weight: 4 * coffeeMult },
      { value: 'item-23', weight: 5 },
      { value: 'item-24', weight: 9 },
      { value: 'item-25', weight: 6 },
      { value: 'item-26', weight: 14 * alcMult },
      { value: 'item-27', weight: 16 * alcMult },
    ];
  };

  const voidReasons = [
    'Napačen vnos artikla',
    'Gost spremenil naročilo',
    'Zmanjkalo v kuhinji',
    'Podvojen vnos',
  ];

  const pickModifiersForItem = (item: MenuItem): OrderLineModifier[] => {
    const mods: OrderLineModifier[] = [];
    for (const gid of item.modifierGroupIds) {
      const grp = modGroupMap.get(gid);
      if (!grp) continue;
      if (gid === 'mod-steak-temp') {
        const optId = pickWeighted(rng, [
          { value: 'opt-med-rare', weight: 50 },
          { value: 'opt-med', weight: 25 },
          { value: 'opt-rare', weight: 15 },
          { value: 'opt-med-well', weight: 10 },
        ]);
        const opt = grp.options.find((o) => o.id === optId)!;
        mods.push({ groupId: grp.id, groupName: grp.name, optionId: opt.id, optionName: opt.name, priceDeltaCents: opt.priceDeltaCents });
      } else if (grp.minRequired > 0) {
        const opt = grp.options[Math.floor(rng() * grp.options.length)];
        mods.push({ groupId: grp.id, groupName: grp.name, optionId: opt.id, optionName: opt.name, priceDeltaCents: opt.priceDeltaCents });
      } else if (rng() < 0.15) {
        const opt = grp.options[Math.floor(rng() * grp.options.length)];
        mods.push({ groupId: grp.id, groupName: grp.name, optionId: opt.id, optionName: opt.name, priceDeltaCents: opt.priceDeltaCents });
      }
    }
    return mods;
  };

  const createSeedLine = (
    id: string,
    item: MenuItem,
    quantity: number,
    mods: OrderLineModifier[],
    addedAtIso: string,
    sentAtIso: string,
    bumpedAtIso: string | null,
    dayOfWeek: number,
    openHour: number,
    openMin: number,
    lineNote = ''
  ): OrderLine => {
    const delta = mods.reduce((s, m) => s + m.priceDeltaCents, 0);
    const unitPrice = item.priceCents + delta;
    const totalMinutes = openHour * 60 + openMin;

    let lineDiscountType: OrderLine['lineDiscountType'] = 'none';
    let lineDiscountKind: OrderLine['lineDiscountKind'] = null;
    let lineDiscountValue = 0;
    let lineDiscountLabel: string | null = null;
    let lineDiscountRuleId: string | null = null;

    if (dayOfWeek >= 1 && dayOfWeek <= 5 && totalMinutes >= 15 * 60 && totalMinutes < 18 * 60) {
      if (['drinks', 'beer', 'wine', 'alcohol', 'cocktails'].includes(item.category)) {
        lineDiscountType = 'happy_hour';
        lineDiscountKind = 'percent';
        lineDiscountValue = 25;
        lineDiscountLabel = 'Vesela ura 25 %';
        lineDiscountRuleId = 'hh-drinks';
      } else if (item.id === 'item-1' || item.id === 'item-3' || item.id === 'item-15') {
        lineDiscountType = 'happy_hour';
        lineDiscountKind = 'amount';
        lineDiscountValue = 200;
        lineDiscountLabel = 'Vesela ura −2 €';
        lineDiscountRuleId = 'hh-bites';
      }
    } else if (
      (dayOfWeek === 4 || dayOfWeek === 5 || dayOfWeek === 6) &&
      totalMinutes >= 21 * 60 + 30 &&
      totalMinutes < 23 * 60 &&
      item.category === 'desserts'
    ) {
      lineDiscountType = 'happy_hour';
      lineDiscountKind = 'percent';
      lineDiscountValue = 50;
      lineDiscountLabel = 'Večerne sladice 50 %';
      lineDiscountRuleId = 'late-desserts';
    }

    return {
      id,
      menuItemId: item.id,
      nameSnapshot: item.name,
      basePriceCentsSnapshot: item.priceCents,
      quantity,
      selectedModifiers: mods,
      unitPriceCentsSnapshot: unitPrice,
      lineTotalCents: unitPrice * quantity,
      station: item.station,
      addedAt: addedAtIso,
      sent: true,
      sentAt: sentAtIso,
      bumpedAt: bumpedAtIso,
      voided: false,
      voidReason: null,
      voidedAt: null,
      lineNote,
      lineDiscountType,
      lineDiscountKind,
      lineDiscountValue,
      lineDiscountLabel,
      lineDiscountRuleId,
      lineDiscountCents: 0,
      compReason: null,
      approvedBy: null,
    };
  };

  let nextOrdNum = 1001;
  let lineCounter = 1;
  let payCounter = 1;
  let refCounter = 1;
  let discCounter = 1;
  let globalCheckSeq = 0;

  const orderHistory: Order[] = [];
  const shifts: Shift[] = [];

  const varianceCycle = [0, 0, -200, 150, 0, -50, 0];

  const generateDayChecks = (dayOffset: number, maxCloseBeforeNowMin?: number): Order[] => {
    const dayDate = addDays(todayMidnight, dayOffset);
    const dow = dayDate.getDay();
    const targetCount = checksByWeekday[dow];
    const dayChecks: Array<{
      openTotalMin: number;
      closeTotalMin: number;
      isTakeaway: boolean;
      guests: number;
      tableNumber: number | null;
      hour: number;
      min: number;
    }> = [];

    for (let i = 0; i < targetCount; i++) {
      const hour = pickWeighted(rng, hourWeights);
      const min = Math.floor(rng() * 60);
      const openTotalMin = hour * 60 + min;
      const isTakeaway = rng() < 0.18;
      const guests = isTakeaway ? (rng() < 0.7 ? 1 : 2) : pickWeighted(rng, partyWeights);
      const dur = isTakeaway
        ? 15 + Math.floor(rng() * 11)
        : 45 + Math.floor(rng() * 51);
      const closeTotalMin = openTotalMin + dur;

      if (maxCloseBeforeNowMin !== undefined) {
        if (openTotalMin < 11 * 60 || closeTotalMin > maxCloseBeforeNowMin) {
          continue;
        }
      }

      let tableNumber: number | null = null;
      if (!isTakeaway) {
        const eligibleTables = initialTables.filter((t) => t.capacity >= guests);
        tableNumber = eligibleTables[Math.floor(rng() * eligibleTables.length)].number;
      }

      dayChecks.push({
        openTotalMin,
        closeTotalMin,
        isTakeaway,
        guests,
        tableNumber,
        hour,
        min,
      });
    }

    dayChecks.sort((a, b) => a.openTotalMin - b.openTotalMin);

    const compIdx = dayChecks.findIndex((c) => !c.isTakeaway);
    const dayOrders: Order[] = [];

    dayChecks.forEach((slot, idx) => {
      globalCheckSeq++;
      const ordNum = nextOrdNum++;
      const ordId = `ord-${ordNum}`;
      const orderNumber = `RAC-${ordNum}`;
      const shiftId = dayOffset < 0 ? `shift-hist-${dayOffset}` : 'shift-today';

      const openIso = atMin(dayOffset, slot.openTotalMin);
      const addedIso = atMin(dayOffset, slot.openTotalMin + 2);
      const sentIso = atMin(dayOffset, slot.openTotalMin + 4);
      const closeIso = atMin(dayOffset, slot.closeTotalMin);
      const payIso = atMin(dayOffset, slot.closeTotalMin - 2);

      const isMorning = slot.hour < 16;
      const op = isMorning
        ? idx % 2 === 0
          ? initialOperators[0]
          : initialOperators[2]
        : idx % 2 === 0
        ? initialOperators[1]
        : initialOperators[3];

      const cust = rng() < 0.22 ? customers[Math.floor(rng() * customers.length)] : null;

      const rawItems: Array<{ item: MenuItem; mods: OrderLineModifier[] }> = [];
      for (let g = 0; g < slot.guests; g++) {
        if (rng() < 0.85) {
          const item = menuMap.get(pickWeighted(rng, mainIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        } else {
          const item = menuMap.get(pickWeighted(rng, starterIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      const sharedCount = Math.round(slot.guests / 2);
      for (let s = 0; s < sharedCount; s++) {
        if (rng() < 0.5) {
          const item = menuMap.get(pickWeighted(rng, starterIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      const mainCount = rawItems.filter((r) => r.item.category === 'mains').length;
      for (let m = 0; m < mainCount; m++) {
        if (rng() < 0.4) {
          const item = menuMap.get(pickWeighted(rng, sideIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      const drinkCount = Math.max(1, Math.round(slot.guests * 1.1));
      const dWeights = drinkWeightsForHour(slot.hour);
      const primaryDrink = menuMap.get(pickWeighted(rng, dWeights))!;
      const secondaryDrink = drinkCount > 2 ? menuMap.get(pickWeighted(rng, dWeights))! : primaryDrink;
      for (let d = 0; d < drinkCount; d++) {
        const item = d % 2 === 0 ? primaryDrink : secondaryDrink;
        rawItems.push({ item, mods: pickModifiersForItem(item) });
      }

      for (let g = 0; g < slot.guests; g++) {
        if (rng() < 0.3) {
          const item = menuMap.get(pickWeighted(rng, dessertIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      // Merge identical items without modifiers
      const merged: OrderLine[] = [];
      const noModMap = new Map<string, OrderLine>();
      for (const entry of rawItems) {
        const bumpMin = 6 + Math.floor(rng() * 13);
        const bumpedIso = atMin(dayOffset, slot.openTotalMin + 4 + bumpMin);
        if (entry.mods.length === 0) {
          const existing = noModMap.get(entry.item.id);
          if (existing) {
            existing.quantity += 1;
            existing.lineTotalCents = existing.unitPriceCentsSnapshot * existing.quantity;
            continue;
          }
        }
        const line = createSeedLine(
          `line-${lineCounter++}`,
          entry.item,
          1,
          entry.mods,
          addedIso,
          sentIso,
          bumpedIso,
          dow,
          slot.hour,
          slot.min
        );
        if (entry.mods.length === 0) {
          noModMap.set(entry.item.id, line);
        }
        merged.push(line);
      }

      // 1 comp per day
      if (idx === compIdx) {
        const compCandidate =
          merged.find((l) => {
            const m = menuMap.get(l.menuItemId);
            return m && (m.category === 'mains' || m.category === 'desserts');
          }) || merged[0];
        if (compCandidate) {
          const reason =
            initialSettings.compReasons[
              Math.floor(rng() * initialSettings.compReasons.length)
            ];
          compCandidate.lineDiscountType = 'comp';
          compCandidate.lineDiscountKind = null;
          compCandidate.lineDiscountValue = 0;
          compCandidate.lineDiscountLabel = `Gratis: ${reason}`;
          compCandidate.compReason = reason;
          compCandidate.approvedBy = isMorning ? 'Maja Novak' : 'Luka Kovač';
        }
      }

      // 3% voided line
      if (rng() < 0.03) {
        const vItem = menuMap.get(pickWeighted(rng, starterIds))!;
        const vLine = createSeedLine(
          `line-${lineCounter++}`,
          vItem,
          1,
          [],
          addedIso,
          sentIso,
          null,
          dow,
          slot.hour,
          slot.min
        );
        vLine.voided = true;
        vLine.voidReason = voidReasons[Math.floor(rng() * voidReasons.length)];
        vLine.voidedAt = atMin(dayOffset, slot.openTotalMin + 7);
        merged.push(vLine);
      }

      const orderDiscounts: OrderDiscount[] = [];
      const prelimSubtotal = merged
        .filter((l) => !l.voided && l.lineDiscountType !== 'comp')
        .reduce((s, l) => s + l.lineTotalCents, 0);

      const dRoll = rng();
      if (dRoll < 0.05) {
        orderDiscounts.push({
          id: `od-${discCounter++}`,
          ruleId: 'neighbor-10',
          name: 'Sosedski 10 %',
          kind: 'percent',
          value: 10,
          source: 'manual',
          couponCode: null,
          reason: 'Redni gost',
          approvedBy: null,
          appliedAt: payIso,
          amountCents: 0,
          note: null,
        });
      } else if (dRoll < 0.065) {
        orderDiscounts.push({
          id: `od-${discCounter++}`,
          ruleId: 'industry-15',
          name: 'Gostinski 15 %',
          kind: 'percent',
          value: 15,
          source: 'manual',
          couponCode: null,
          reason: 'Gostinstvo',
          approvedBy: isMorning ? 'Maja Novak' : 'Luka Kovač',
          appliedAt: payIso,
          amountCents: 0,
          note: null,
        });
      } else if (dRoll < 0.095 && prelimSubtotal >= 4000) {
        orderDiscounts.push({
          id: `od-${discCounter++}`,
          ruleId: 'welcome10',
          name: 'DOBRODOSLI10',
          kind: 'percent',
          value: 10,
          source: 'coupon',
          couponCode: 'DOBRODOSLI10',
          reason: 'Kupon DOBRODOSLI10',
          approvedBy: null,
          appliedAt: payIso,
          amountCents: 0,
          note: null,
        });
      }

      let order: Order = {
        id: ordId,
        orderNumber,
        type: slot.isTakeaway ? 'takeaway' : 'dine_in',
        tableNumber: slot.tableNumber,
        guestCount: slot.guests,
        customerId: cust ? cust.id : null,
        customerName: cust ? cust.name : null,
        operatorId: op.id,
        operatorName: op.name,
        shiftId,
        serviceStatus: 'closed',
        paymentStatus: 'paid',
        openedAt: openIso,
        sentAt: sentIso,
        closedAt: closeIso,
        lines: merged,
        prepNote: '',
        internalNote: '',
        orderDiscounts,
        subtotalCents: 0,
        lineDiscountCents: 0,
        compCents: 0,
        happyHourCents: 0,
        orderDiscountCents: 0,
        discountCents: 0,
        serviceChargeCents: 0,
        taxCents: 0,
        totalDueCents: 0,
        amountPaidCents: 0,
        refundedAmountCents: 0,
        payments: [],
        refunds: [],
        timeline: [],
        reservationId: null,
      };

      order = recalculateOrderTotals(order, initialSettings, menuMap, discountRuleMap);

      const isCash = rng() < 0.28;
      let payment: PaymentRecord;
      if (isCash) {
        const total = order.totalDueCents;
        const step = total < 2000 ? 500 : 2000;
        const tendered = Math.ceil(total / step) * step;
        payment = {
          id: `pay-${payCounter++}`,
          timestamp: payIso,
          shiftId,
          method: 'cash',
          amountCents: total,
          tenderedCents: tendered,
          changeDueCents: Math.max(0, tendered - total),
          operatorId: op.id,
          operatorName: op.name,
        };
      } else {
        payment = {
          id: `pay-${payCounter++}`,
          timestamp: payIso,
          shiftId,
          method: 'card_demo',
          amountCents: order.totalDueCents,
          operatorId: op.id,
          operatorName: op.name,
        };
      }
      order.payments.push(payment);

      if (globalCheckSeq % 90 === 0) {
        const refLine = order.lines.find((l) => !l.voided && l.lineTotalCents > 0);
        if (refLine) {
          const refAmt = Math.min(
            order.totalDueCents,
            Math.max(100, refLine.lineTotalCents - refLine.lineDiscountCents)
          );
          const refund: RefundRecord = {
            id: `ref-${refCounter++}`,
            timestamp: closeIso,
            shiftId,
            amountCents: refAmt,
            method: 'card_demo',
            reason: 'Zadovoljstvo gosta',
            operatorId: isMorning ? 'op-1' : 'op-2',
            operatorName: isMorning ? 'Maja Novak' : 'Luka Kovač',
          };
          order.refunds.push(refund);
        }
      }

      const payLabel = isCash ? 'Gotovina' : 'Kartica';
      order.timeline = [
        { timestamp: openIso, description: 'Naročilo odprto', operatorName: op.name },
        {
          timestamp: payIso,
          description: `Plačano ${(order.totalDueCents / 100).toFixed(2)} € (${payLabel})`,
          operatorName: op.name,
        },
        { timestamp: closeIso, description: 'Naročilo zaključeno', operatorName: op.name },
      ];

      order = recalculateOrderTotals(order, initialSettings, menuMap, discountRuleMap);
      dayOrders.push(order);
    });

    return dayOrders;
  };

  for (let dayOffset = -14; dayOffset <= -1; dayOffset++) {
    const dayOrders = generateDayChecks(dayOffset);
    orderHistory.push(...dayOrders);

    const manager = Math.abs(dayOffset) % 2 === 0 ? initialOperators[0] : initialOperators[1];
    const cashSalesCents = dayOrders.reduce(
      (s, o) => s + o.payments.filter((p) => p.method === 'cash').reduce((ps, p) => ps + p.amountCents, 0),
      0
    );
    const cashRefundsCents = dayOrders.reduce(
      (s, o) => s + o.refunds.filter((r) => r.method === 'cash').reduce((rs, r) => rs + r.amountCents, 0),
      0
    );
    const hasIcePaidOut = dayOffset === -9 || dayOffset === -3;
    const paidOutCents = hasIcePaidOut ? 3500 : 0;
    const openingFloatCents = 20000;
    const expectedCashCents =
      openingFloatCents + cashSalesCents - cashRefundsCents - paidOutCents;
    const variance = varianceCycle[(dayOffset + 14) % varianceCycle.length];
    const countedCashCents = expectedCashCents + variance;

    shifts.push({
      id: `shift-hist-${dayOffset}`,
      operatorId: manager.id,
      operatorName: manager.name,
      openedAt: at(dayOffset, '10:30'),
      closedAt: at(dayOffset, '23:15'),
      openingFloatCents,
      status: 'closed',
      cashSalesCents,
      cashRefundsCents,
      paidInCents: 0,
      paidOutCents,
      expectedCashCents,
      countedCashCents,
      varianceCents: variance,
      varianceNote: variance === 0 ? 'Uspešno zaključeno' : 'Dvakrat prešteto, zabeležena razlika',
      movements: hasIcePaidOut
        ? [
            {
              id: `mov-ice-${dayOffset}`,
              timestamp: at(dayOffset, '18:15'),
              type: 'paid_out',
              amountCents: 3500,
              reason: 'Vreče ledu',
              operatorId: manager.id,
              operatorName: manager.name,
            },
          ]
        : [],
    });
  }

  // Today's closed orders
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayClosed = generateDayChecks(0, nowMinutes - 60);

  const todayCashSales = todayClosed.reduce(
    (s, o) => s + o.payments.filter((p) => p.method === 'cash').reduce((ps, p) => ps + p.amountCents, 0),
    0
  );
  const todayShiftOpenIso =
    at(0, '10:30') < ago(45) ? at(0, '10:30') : ago(45);

  const todayShift: Shift = {
    id: 'shift-today',
    operatorId: initialOperators[0].id,
    operatorName: initialOperators[0].name,
    openedAt: todayShiftOpenIso,
    closedAt: null,
    openingFloatCents: 20000,
    status: 'open',
    cashSalesCents: todayCashSales,
    cashRefundsCents: 0,
    paidInCents: 0,
    paidOutCents: 0,
    expectedCashCents: 20000 + todayCashSales,
    countedCashCents: null,
    varianceCents: null,
    varianceNote: null,
    movements: [],
  };

  // Live orders L1-L6
  const makeLiveLine = (
    itemId: string,
    qty: number,
    sentAgoMin: number | null,
    bumpedAgoMin: number | null,
    mods: OrderLineModifier[] = [],
    note = ''
  ): OrderLine => {
    const item = menuMap.get(itemId)!;
    const delta = mods.reduce((s, m) => s + m.priceDeltaCents, 0);
    const unit = item.priceCents + delta;
    const sent = sentAgoMin !== null;
    const sentIso = sent ? ago(sentAgoMin) : null;
    const addedIso = sent ? ago(sentAgoMin! + 1) : ago(1);
    return {
      id: `line-live-${lineCounter++}`,
      menuItemId: item.id,
      nameSnapshot: item.name,
      basePriceCentsSnapshot: item.priceCents,
      quantity: qty,
      selectedModifiers: mods,
      unitPriceCentsSnapshot: unit,
      lineTotalCents: unit * qty,
      station: item.station,
      addedAt: addedIso,
      sent,
      sentAt: sentIso,
      bumpedAt: bumpedAgoMin !== null ? ago(bumpedAgoMin) : null,
      voided: false,
      voidReason: null,
      voidedAt: null,
      lineNote: note,
      lineDiscountType: 'none',
      lineDiscountKind: null,
      lineDiscountValue: 0,
      lineDiscountLabel: null,
      lineDiscountRuleId: null,
      lineDiscountCents: 0,
      compReason: null,
      approvedBy: null,
    };
  };

  const modOption = (groupId: string, optionId: string): OrderLineModifier => {
    const g = modGroupMap.get(groupId)!;
    const o = g.options.find((opt) => opt.id === optionId)!;
    return {
      groupId: g.id,
      groupName: g.name,
      optionId: o.id,
      optionName: o.name,
      priceDeltaCents: o.priceDeltaCents,
    };
  };

  const buildLiveOrder = (cfg: {
    tableNumber: number | null;
    type: 'dine_in' | 'takeaway';
    guests: number;
    customer: Customer | null;
    op: Operator;
    sentAgo: number;
    serviceStatus: Order['serviceStatus'];
    prepNote?: string;
    lines: OrderLine[];
    halfPaid?: boolean;
  }): Order => {
    const num = nextOrdNum++;
    const isDraft = cfg.serviceStatus === 'draft';
    const ord: Order = {
      id: `ord-${num}`,
      orderNumber: `RAC-${num}`,
      type: cfg.type,
      tableNumber: cfg.tableNumber,
      guestCount: cfg.guests,
      customerId: cfg.customer ? cfg.customer.id : null,
      customerName: cfg.customer ? cfg.customer.name : null,
      operatorId: cfg.op.id,
      operatorName: cfg.op.name,
      shiftId: 'shift-today',
      serviceStatus: cfg.serviceStatus,
      paymentStatus: 'unpaid',
      openedAt: ago(isDraft ? 2 : cfg.sentAgo + 3),
      sentAt: isDraft ? null : ago(cfg.sentAgo),
      closedAt: null,
      lines: cfg.lines,
      prepNote: cfg.prepNote || '',
      internalNote: '',
      orderDiscounts: [],
      subtotalCents: 0,
      lineDiscountCents: 0,
      compCents: 0,
      happyHourCents: 0,
      orderDiscountCents: 0,
      discountCents: 0,
      serviceChargeCents: 0,
      taxCents: 0,
      totalDueCents: 0,
      amountPaidCents: 0,
      refundedAmountCents: 0,
      payments: [],
      refunds: [],
      timeline: [
        { timestamp: ago(isDraft ? 2 : cfg.sentAgo + 3), description: 'Naročilo odprto', operatorName: cfg.op.name },
        ...(isDraft ? [] : [{ timestamp: ago(cfg.sentAgo), description: 'Naročilo poslano v kuhinjo', operatorName: cfg.op.name }]),
      ],
      reservationId: null,
    };

    const calc = recalculateOrderTotals(ord, initialSettings, menuMap, discountRuleMap);
    if (cfg.halfPaid) {
      const half = Math.floor(calc.totalDueCents / 2);
      calc.payments.push({
        id: `pay-${payCounter++}`,
        timestamp: ago(20),
        shiftId: 'shift-today',
        method: 'card_demo',
        amountCents: half,
        operatorId: cfg.op.id,
        operatorName: cfg.op.name,
      });
      return recalculateOrderTotals(calc, initialSettings, menuMap, discountRuleMap);
    }
    return calc;
  };

  // L1: T2
  const l1 = buildLiveOrder({
    tableNumber: 2,
    type: 'dine_in',
    guests: 2,
    customer: customers[0],
    op: initialOperators[0],
    sentAgo: 4,
    serviceStatus: 'sent',
    prepNote: 'Brezglutensko: čiste klešče za burrato',
    lines: [
      makeLiveLine('item-2', 1, 4, null, [], 'Balzamični kis posebej'),
      makeLiveLine('item-7', 1, 4, null),
      makeLiveLine('item-24', 1, 4, null),
    ],
  });

  // L2: T4
  const l2 = buildLiveOrder({
    tableNumber: 4,
    type: 'dine_in',
    guests: 4,
    customer: customers[3],
    op: initialOperators[0],
    sentAgo: 52,
    serviceStatus: 'served',
    halfPaid: true,
    lines: [
      makeLiveLine('item-10', 2, 52, 38, [modOption('mod-bread', 'opt-brioche'), modOption('mod-add-ons', 'opt-bacon')]),
      makeLiveLine('item-15', 2, 52, 38, [], 'Zelo hrustljavo'),
      makeLiveLine('item-26', 2, 52, 38),
    ],
  });

  // L3: T12
  const l3 = buildLiveOrder({
    tableNumber: 12,
    type: 'dine_in',
    guests: 3,
    customer: null,
    op: initialOperators[2],
    sentAgo: 11,
    serviceStatus: 'preparing',
    lines: [
      makeLiveLine('item-5', 1, 11, 5, [modOption('mod-dressing', 'opt-caesar')]),
      makeLiveLine('item-6', 1, 11, 5),
      makeLiveLine('item-9', 1, 11, null),
      makeLiveLine('item-12', 1, 11, null),
      makeLiveLine('item-23', 3, 11, 5),
    ],
  });

  // L4: T6
  const l4 = buildLiveOrder({
    tableNumber: 6,
    type: 'dine_in',
    guests: 4,
    customer: customers[9],
    op: initialOperators[1],
    sentAgo: 17,
    serviceStatus: 'preparing',
    prepNote: 'Rojstni dan za mizo: sladice počakajo na klic',
    lines: [
      makeLiveLine('item-8', 2, 17, null, [modOption('mod-steak-temp', 'opt-med-rare')]),
      makeLiveLine('item-11', 1, 17, null),
      makeLiveLine('item-14', 1, 17, null),
      makeLiveLine('item-13', 1, 17, null),
      makeLiveLine('item-17', 2, 17, null),
      makeLiveLine('item-16', 1, 17, null),
      makeLiveLine('item-27', 2, 17, 12),
      makeLiveLine('item-3', 1, 17, 10),
    ],
  });

  // L5: Takeaway
  const l5 = buildLiveOrder({
    tableNumber: null,
    type: 'takeaway',
    guests: 1,
    customer: customers[1],
    op: initialOperators[3],
    sentAgo: 2,
    serviceStatus: 'sent',
    prepNote: 'Dodatne serviete',
    lines: [
      makeLiveLine('item-15', 2, 2, null),
      makeLiveLine('item-3', 1, 2, null),
      makeLiveLine('item-22', 1, 2, null, [modOption('mod-milk', 'opt-oat-milk')]),
    ],
  });

  // L6: T3 (current register order)
  const l6 = buildLiveOrder({
    tableNumber: 3,
    type: 'dine_in',
    guests: 2,
    customer: null,
    op: initialOperators[0],
    sentAgo: 0,
    serviceStatus: 'draft',
    lines: [
      makeLiveLine('item-1', 1, null, null),
      makeLiveLine('item-12', 1, null, null),
      makeLiveLine('item-25', 2, null, null),
    ],
  });

  // L7: T9 (Čevapčiči v lepinji s kajmakom)
  const l7 = buildLiveOrder({
    tableNumber: 9,
    type: 'dine_in',
    guests: 2,
    customer: customers[2],
    op: initialOperators[1],
    sentAgo: 14,
    serviceStatus: 'served',
    lines: [
      makeLiveLine('item-44', 2, 14, 8), // Čevapčiči v lepinji s kajmakom (10 kos)
      makeLiveLine('item-24', 2, 14, 8), // Mineralna voda 0,75 l
    ],
  });

  const liveOrders = [l1, l2, l3, l4, l5, l6, l7];
  const todayOrders = [...todayClosed, ...liveOrders];

  const liveByTable = new Map<number, Order>([
    [2, l1],
    [4, l2],
    [12, l3],
    [6, l4],
    [3, l6],
    [9, l7],
  ]);

  const tables: RestaurantTable[] = initialTables.map((t) => {
    const live = liveByTable.get(t.number);
    if (live) {
      return {
        ...t,
        status: 'seated',
        currentOrderId: live.id,
        currentGuestCount: live.guestCount,
        seatedAt: live.openedAt,
      };
    }
    return { ...t };
  });

  // Stock log seed (4.5)
  const soldTodayByItem = new Map<string, number>();
  for (const ord of todayOrders) {
    for (const line of ord.lines) {
      if (!line.sent || line.voided) continue;
      soldTodayByItem.set(
        line.menuItemId,
        (soldTodayByItem.get(line.menuItemId) || 0) + line.quantity
      );
    }
  }

  const stockLog: StockLogEntry[] = [];
  let logSeq = 1;
  for (const item of initialMenuItems) {
    if (!item.trackStock) continue;
    const sold = soldTodayByItem.get(item.id) || 0;
    const opening = item.stockOnHand + sold;
    stockLog.push({
      id: `slog-${logSeq++}`,
      timestamp: todayShiftOpenIso,
      menuItemId: item.id,
      itemName: item.name,
      change: opening,
      balanceAfter: opening,
      reason: 'opening',
      note: 'Začetno štetje',
      operatorName: 'Maja Novak',
    });
    if (sold > 0) {
      stockLog.push({
        id: `slog-${logSeq++}`,
        timestamp: ago(1),
        menuItemId: item.id,
        itemName: item.name,
        change: -sold,
        balanceAfter: item.stockOnHand,
        reason: 'sale',
        note: 'Dnevna poraba',
        operatorName: 'Maja Novak',
      });
    }
    if (item.id === 'item-30') {
      stockLog.push({
        id: `slog-${logSeq++}`,
        timestamp: sold > 0 ? plusMin(ago(1), 1) : todayShiftOpenIso,
        menuItemId: item.id,
        itemName: item.name,
        change: 0,
        balanceAfter: 0,
        reason: 'auto_86',
        note: 'Razprodano: samodejno skrito pri 0',
        operatorName: 'Maja Novak',
      });
    }
  }

  stockLog.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Reservations (4.6)
  const todayKey = dateKey(todayMidnight);
  const tomorrowKey = dateKey(addDays(todayMidnight, 1));

  const todayResSpecs: Array<{
    time: string;
    guestName: string;
    partySize: number;
    tableId: string | null;
    notes: string;
    customerId: string | null;
    durationMin?: 60 | 90 | 120;
  }> = [
    { time: '12:00', guestName: 'Katarina Zorec', partySize: 2, tableId: 'tbl-7', notes: 'Pri oknu, če je možno', customerId: null },
    { time: '12:30', guestName: 'Tomaž Erjavec', partySize: 3, tableId: 'tbl-13', notes: '', customerId: null },
    { time: '13:15', guestName: 'Nina Vidmar', partySize: 2, tableId: 'tbl-1', notes: 'Brezglutenska prehrana', customerId: 'cust-1' },
    { time: '17:30', guestName: 'Špela Oblak', partySize: 2, tableId: 'tbl-11', notes: 'Terasa', customerId: null },
    { time: '18:00', guestName: 'Blaž Kobal', partySize: 4, tableId: 'tbl-3', notes: '', customerId: null },
    { time: '18:30', guestName: 'Eva Potočnik', partySize: 2, tableId: 'tbl-7', notes: 'Pinot rahlo ohlajen', customerId: 'cust-3' },
    { time: '19:00', guestName: 'Mihaela Godec', partySize: 5, tableId: 'tbl-14', notes: 'Otroški voziček', customerId: null },
    { time: '19:30', guestName: 'Mihaela in David', partySize: 4, tableId: 'tbl-6', notes: 'Obletnica', customerId: null },
    { time: '19:30', guestName: 'Andrej Hribar', partySize: 2, tableId: 'tbl-2', notes: 'Redni gost za tagliatelle', customerId: 'cust-12' },
    { time: '20:00', guestName: 'Anja Svetina', partySize: 6, tableId: 'tbl-8', notes: 'Dva vegetarijanca', customerId: null },
    { time: '20:15', guestName: 'Gašper Turk', partySize: 2, tableId: null, notes: '', customerId: null },
    { time: '21:00', guestName: 'Klara Korošec', partySize: 6, tableId: 'tbl-14', notes: 'Knjižni klub', customerId: 'cust-13', durationMin: 120 },
    { time: '21:00', guestName: 'Mojca Sever', partySize: 2, tableId: 'tbl-1', notes: '', customerId: null },
    { time: '21:30', guestName: 'Rok Bergant', partySize: 4, tableId: 'tbl-13', notes: '', customerId: 'cust-8' },
  ];

  let arrivedAssigned = false;
  let resSeq = 1;
  const reservations: Reservation[] = todayResSpecs.map((spec, i) => {
    const startIso = at(0, spec.time);
    const startMs = new Date(startIso).getTime();
    const dur = spec.durationMin || 90;
    const endMs = startMs + dur * 60000;
    const nowMs = now.getTime();

    let status: ReservationStatus = 'booked';
    let createdAt = at(-2, '14:00');
    let notes = spec.notes;
    let arrivedAt: string | null = null;
    let seatedAt: string | null = null;

    if (spec.guestName === 'Špela Oblak') {
      status = 'cancelled';
      createdAt = at(-3, '11:20');
      notes = 'Odpovedano po telefonu';
    } else if (spec.guestName === 'Tomaž Erjavec' && nowMs > startMs + 30 * 60000) {
      status = 'no_show';
    } else if (endMs <= nowMs) {
      status = 'seated';
      arrivedAt = new Date(startMs + 2 * 60000).toISOString();
      seatedAt = new Date(startMs + 5 * 60000).toISOString();
    } else if (!arrivedAssigned && startMs <= nowMs + 20 * 60000 && startMs >= nowMs - 25 * 60000) {
      status = 'arrived';
      arrivedAssigned = true;
      arrivedAt = new Date(Math.min(nowMs - 3 * 60000, startMs + 2 * 60000)).toISOString();
    }

    return {
      id: `res-${resSeq++}`,
      guestName: spec.guestName,
      phone: `041 ${String(100 + i).padStart(3, '0')} ${String(200 + i * 7).padStart(3, '0')}`,
      partySize: spec.partySize,
      date: todayKey,
      time: spec.time,
      durationMin: dur,
      tableId: spec.tableId,
      status,
      notes,
      customerId: spec.customerId,
      createdAt,
      arrivedAt,
      seatedAt,
      orderId: null,
    };
  });

  const tomorrowSpecs: Array<{
    time: string;
    guestName: string;
    partySize: number;
    customerId: string | null;
    notes: string;
  }> = [
    { time: '12:15', guestName: 'Katarina Zorec', partySize: 2, customerId: null, notes: '' },
    { time: '18:00', guestName: 'Domen Mlakar', partySize: 2, customerId: 'cust-6', notes: 'Espresso po večerji' },
    { time: '19:00', guestName: 'Sara Rozman', partySize: 3, customerId: 'cust-11', notes: '' },
    { time: '19:45', guestName: 'Gregor Pečnik', partySize: 4, customerId: null, notes: '' },
    { time: '20:30', guestName: 'Urška Bizjak', partySize: 2, customerId: 'cust-9', notes: 'Terasa' },
  ];

  tomorrowSpecs.forEach((spec, idx) => {
    reservations.push({
      id: `res-${resSeq++}`,
      guestName: spec.guestName,
      phone: `031 ${String(200 + idx).padStart(3, '0')} ${String(310 + idx * 9).padStart(3, '0')}`,
      partySize: spec.partySize,
      date: tomorrowKey,
      time: spec.time,
      durationMin: 90,
      tableId: null,
      status: 'booked',
      notes: spec.notes,
      customerId: spec.customerId,
      createdAt: at(-1, '16:00'),
      arrivedAt: null,
      seatedAt: null,
      orderId: null,
    });
  });

  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-1',
      guestName: 'Jure Novak',
      phone: '041 310 110',
      partySize: 2,
      addedAt: ago(4),
      quotedMinutes: 15,
      status: 'waiting',
      notifiedAt: null,
      seatedAt: null,
      tableId: null,
      notes: 'Lahko tudi pri šanku',
    },
    {
      id: 'wl-2',
      guestName: 'Tjaša Kosem',
      phone: '031 310 441',
      partySize: 4,
      addedAt: ago(11),
      quotedMinutes: 25,
      status: 'notified',
      notifiedAt: ago(2),
      seatedAt: null,
      tableId: null,
      notes: '',
    },
    {
      id: 'wl-3',
      guestName: 'Vid Majcen',
      phone: '040 310 889',
      partySize: 3,
      addedAt: ago(23),
      quotedMinutes: 20,
      status: 'waiting',
      notifiedAt: null,
      seatedAt: null,
      tableId: null,
      notes: '',
    },
  ];

  const deliveryNotes: DeliveryNote[] = [
    {
      id: 'dn-seed-bar-1',
      docNumber: 'DOB-2026-001',
      supplier: 'Roto / Pivovarna Laško Union',
      docDate: dateKey(addDays(todayMidnight, -2)),
      receivedAt: at(-2, '09:20'),
      scope: 'drinks',
      operatorName: 'Maja Novak',
      note: 'Redna tedenska dobava šank pijače in točenih sodov',
      totalCostCents: 31800,
      lineCount: 3,
      lines: [
        {
          menuItemId: 'raw-keg-lasko',
          itemCode: 'SUR-14',
          itemName: 'Sod Laško Zlatorog (30 l)',
          unit: 'l',
          qty: 60,
          unitCostCents: 260,
          lineTotalCents: 15600,
          stockAfter: 54,
        },
        {
          menuItemId: 'raw-coffee-beans',
          itemCode: 'SUR-01',
          itemName: 'Kava v zrnu (Espresso mešanica)',
          unit: 'kg',
          qty: 6,
          unitCostCents: 1950,
          lineTotalCents: 11700,
          stockAfter: 12.5,
        },
        {
          menuItemId: 'raw-milk-whole',
          itemCode: 'SUR-03',
          itemName: 'Sveže polnomastno mleko 3,5 % (šank)',
          unit: 'l',
          qty: 30,
          unitCostCents: 150,
          lineTotalCents: 4500,
          stockAfter: 28,
        },
      ],
    },
    {
      id: 'dn-seed-kitchen-1',
      docNumber: 'DOB-2026-002',
      supplier: 'Kmetijska zadruga / Meso Kamnik',
      docDate: dateKey(addDays(todayMidnight, -1)),
      receivedAt: at(-1, '08:10'),
      scope: 'food',
      operatorName: 'Luka Kovač',
      note: 'Jutranji prevzem svežega mesa, mozzarelle in moke za kuhinjo',
      totalCostCents: 43250,
      lineCount: 3,
      lines: [
        {
          menuItemId: 'raw-beef-minced',
          itemCode: 'KUH-14',
          itemName: 'Goveji burger polpeti / mleto meso',
          unit: 'kg',
          qty: 20,
          unitCostCents: 1120,
          lineTotalCents: 22400,
          stockAfter: 22,
        },
        {
          menuItemId: 'raw-mozzarella',
          itemCode: 'KUH-02',
          itemName: 'Mozzarella Fior di Latte',
          unit: 'kg',
          qty: 15,
          unitCostCents: 890,
          lineTotalCents: 13350,
          stockAfter: 22,
        },
        {
          menuItemId: 'raw-flour',
          itemCode: 'KUH-01',
          itemName: 'Moka za pico Tipo 00',
          unit: 'kg',
          qty: 50,
          unitCostCents: 150,
          lineTotalCents: 7500,
          stockAfter: 45,
        },
      ],
    },
  ];

  return {
    settings: {
      ...initialSettings,
      nextReceiptNumber: nextOrdNum,
    },
    operators: initialOperators,
    categories: initialCategories,
    modifierGroups: initialModifierGroups,
    menuItems: initialMenuItems,
    tables,
    customers,
    orders: todayOrders,
    orderHistory,
    shifts: [...shifts, todayShift],
    reservations,
    waitlist,
    discountRules,
    stockLog,
    deliveryNotes,
    currentRegisterOrderId: l6.id,
  };
}
