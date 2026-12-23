import { Category, MenuItem } from './types';
import { CatalogTuple, buildCatalogItem } from './catalog/catalogHelpers';
import { RAW_STOCK_ITEMS } from './catalog/rawStock';
import { COFFEE_AND_SOFT_ITEMS } from './catalog/drinksCoffeeAndSoft';
import { BEER_AND_WINE_ITEMS } from './catalog/drinksBeerAndWine';
import { SPIRITS_AND_COCKTAILS_ITEMS } from './catalog/drinksSpiritsAndCocktails';

export const HOSPITALITY_EXTRA_CATEGORIES: Category[] = [
  { id: 'beer', name: 'Piva & radlerji', sortOrder: 8, visible: true },
  { id: 'wine', name: 'Vina & špricerji', sortOrder: 9, visible: true },
  { id: 'cocktails', name: 'Koktajli & spritzi', sortOrder: 11, visible: true },
  { id: 'stock_raw', name: 'Surovine & skladišče (normativi)', sortOrder: 13, visible: false },
];

const EXTRA_CLASSICS_TUPLES: CatalogTuple[] = [
  ['bev-484', 'KAV-61', 'Dvojna kava z mlekom', 'coffee', 350, 'reduced', 'Dvojni espresso z večjo količino spenjenega mleka', 'Kofein, mleko', ['mod-milk'], undefined, [['raw-coffee-beans', 'Kava v zrnu (Espresso mešanica)', 0.016, 'kg'], ['raw-milk-whole', 'Sveže polnomastno mleko 3,5 %', 0.14, 'l']]],
  ['bev-485', 'KAV-62', 'Ledeni cappuccino / Freddo Cappuccino', 'coffee', 360, 'reduced', 'Hlajen dvojni espresso z mrzlo mlečno mikropeno na ledu', 'Kofein, mleko', ['mod-milk'], undefined, [['raw-coffee-beans', 'Kava v zrnu (Espresso mešanica)', 0.016, 'kg'], ['raw-milk-whole', 'Sveže polnomastno mleko 3,5 %', 0.1, 'l']]],
  ['bev-486', 'KAV-63', 'Freddo Espresso', 'coffee', 320, 'reduced', 'Stepen dvojni espresso čez led po grško', 'Kofein', [], undefined, [['raw-coffee-beans', 'Kava v zrnu (Espresso mešanica)', 0.016, 'kg']]],
  ['bev-487', 'KAV-64', 'Vroča limonada z medom in ingverjem', 'coffee', 370, 'reduced', 'Topla limonada z naravnim medom in ingverjem', 'Brez', [], undefined, [['raw-lemon', 'Sveže limone (šank)', 0.1, 'kg']]],
  ['bev-488', 'VOD-24', 'Jamnica Botanica (limona-meta / pomaranča-pelin) 0,33 l', 'drinks', 340, 'reduced', 'Naravna mineralna voda z zeliščnimi izvlečki', 'Brez', ['mod-drink-ice'], [24, 48, 8, 'stekl.']],
  ['bev-489', 'SOK-25', 'Jabolčni sok 100 % točeni 0,2 l', 'drinks', 290, 'reduced', 'Domači motni jabolčni sok kmečke pridelave', 'Brez', ['mod-drink-ice']],
  ['bev-490', 'SOK-26', 'Jabolčni sok 100 % točeni 0,3 l', 'drinks', 360, 'reduced', 'Veliki kozarec domačega motnega jabolčnega soka', 'Brez', ['mod-drink-ice']],
  ['bev-491', 'SOK-27', 'Ribezov sok z vodo / radensko 0,3 l', 'drinks', 280, 'reduced', 'Osvežilni črni ali rdeči ribez v kozarcu 0,3 l', 'Brez', ['mod-drink-ice']],
  ['bev-492', 'SOK-28', 'Breskov sok z vodo 0,3 l', 'drinks', 280, 'reduced', 'Gosti breskov nektar mešan z vodo ali radensko', 'Brez', ['mod-drink-ice']],
  ['bev-493', 'OSV-27', 'Limona-bezeg z radensko 0,4 l', 'drinks', 340, 'reduced', 'Sveža limona, bezgov sirup, meta in Radenska', 'Brez', ['mod-drink-ice'], undefined, [['raw-syrup-elder', 'Bezgov sirup (šank)', 0.04, 'l']]],
  ['bev-494', 'PIV-61', 'Točeno pšenično pivo 0,3 l', 'beer', 380, 'standard', 'Malo točeno pšenično pivo', 'Alkohol, gluten', []],
  ['bev-495', 'PIV-62', 'Točeni craft IPA 0,3 l', 'beer', 420, 'standard', 'Malo točeno slovensko craft IPA pivo', 'Alkohol, gluten', []],
  ['bev-496', 'PIV-63', 'Točeni craft IPA 0,5 l', 'beer', 560, 'standard', 'Veliko točeno slovensko craft IPA pivo', 'Alkohol, gluten', []],
  ['bev-497', 'SPR-13', 'Špricer velikanski 0,5 l (2,5 dl vino + 2,5 dl Radenska)', 'wine', 520, 'standard', 'Pol litra klasičnega špricerja', 'Alkohol, sulfiti', [], undefined, [['raw-wine-white', 'Odprto belo vino (Malvazija / Haložan)', 0.25, 'l']]],
  ['bev-498', 'SPR-14', 'Gemišt velikanski 0,5 l (3 dl vino + 2 dl Jamnica)', 'wine', 560, 'standard', 'Pol litra klasičnega hrvaškega gemišta', 'Alkohol, sulfiti', [], undefined, [['raw-wine-white', 'Odprto belo vino (Malvazija / Haložan)', 0.3, 'l']]],
  ['bev-499', 'VIN-27', 'Vranac Pro Corde / Frankovka 0,1 l', 'wine', 360, 'standard', 'Polno rdeče vino na kozarec 0,1 l', 'Alkohol, sulfiti', []],
  ['bev-500', 'DOM-29', 'Kruškovac Maraska 0,03 l', 'alcohol', 350, 'standard', 'Tradicionalni sladki hruškov liker', 'Alkohol', []],
  ['bev-501', 'DOM-30', 'Maraschino Luxardo / Maraska 0,03 l', 'alcohol', 390, 'standard', 'Zadrski češnjev liker Maraschino', 'Alkohol', []],
  ['bev-502', 'DOM-31', 'Amaro 18 Isolabella 0,03 l', 'alcohol', 390, 'standard', 'Klasični zeliščni amaro z limono', 'Alkohol', ['mod-drink-ice']],
  ['bev-503', 'KON-12', 'Vecchia Romagna Etichetta Nera 0,03 l', 'alcohol', 460, 'standard', 'Italijanski vinski brandy', 'Alkohol', []],
  ['bev-504', 'KON-13', 'Martell VS 0,03 l', 'alcohol', 590, 'standard', 'Francoski konjak Martell VS', 'Alkohol', []],
  ['bev-505', 'KOK-51', 'Jägerbomb (Jägermeister 0,03 l + Red Bull)', 'cocktails', 690, 'standard', 'Klasični party shot Jägermeister v kozarcu Red Bulla', 'Alkohol, kofein', [], undefined, [['raw-jager', 'Jägermeister (šank zaloga)', 0.03, 'l']]],
  ['bev-506', 'KOK-52', 'Pelinkovec Sprite 0,25 l', 'cocktails', 690, 'standard', 'Pelinkovec z limoninim Spritom in rezino limete', 'Alkohol', [], undefined, [['raw-pelinkovec', 'Pelinkovec Maraska / Antique (šank)', 0.04, 'l']]],
  ['bev-507', 'KOK-53', 'Stock Cola 0,25 l', 'cocktails', 650, 'standard', 'Stock 84 z Coca-Colo, ledom in limono', 'Alkohol, kofein', []],
  ['bev-508', 'KOK-54', 'Malibu Ananas 0,25 l', 'cocktails', 690, 'standard', 'Kokosov rum Malibu z ananasovim sokom', 'Alkohol', []],
];

const EXTRA_CLASSIC_ITEMS: MenuItem[] = EXTRA_CLASSICS_TUPLES.map(buildCatalogItem);

export const HOSPITALITY_EXTRA_ITEMS: MenuItem[] = [
  ...RAW_STOCK_ITEMS,
  ...COFFEE_AND_SOFT_ITEMS,
  ...BEER_AND_WINE_ITEMS,
  ...SPIRITS_AND_COCKTAILS_ITEMS,
  ...EXTRA_CLASSIC_ITEMS,
];
