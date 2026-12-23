import { MenuItem } from '../types';
import { RawStockTuple, buildRawStockItem } from './catalogHelpers';

const RAW_STOCK_SPECS: RawStockTuple[] = [
  // ==================== ŠANK / BAR SUROVINE IN SODI (normativi pijač) ====================
  { id: 'raw-coffee-beans', code: 'SUR-01', name: 'Kava v zrnu (Espresso mešanica)', station: 'bar', description: 'Normativ za espresso, macchiato, cappuccino in belo kavo (8 g / enoto)', onHand: 12.5, par: 20, lowAt: 4, unit: 'kg' },
  { id: 'raw-coffee-decaf', code: 'SUR-02', name: 'Kava v zrnu (Brezkofeinska)', station: 'bar', description: 'Normativ za brezkofeinske kavne napitke (8 g / enoto)', onHand: 2.8, par: 5, lowAt: 1, unit: 'kg' },
  { id: 'raw-milk-whole', code: 'SUR-03', name: 'Sveže polnomastno mleko 3,5 % (šank)', station: 'bar', description: 'Mleko za pripravo kavnih napitkov in kakava', onHand: 28, par: 48, lowAt: 10, unit: 'l' },
  { id: 'raw-milk-oat', code: 'SUR-04', name: 'Ovsena pijača Barista', station: 'bar', description: 'Rastlinska alternativa mleku za kavo', onHand: 8, par: 14, lowAt: 3, unit: 'l' },
  { id: 'raw-milk-almond', code: 'SUR-05', name: 'Mandljeva pijača Barista', station: 'bar', description: 'Mandljeva alternativa za kavo in napitke', onHand: 5, par: 10, lowAt: 2, unit: 'l' },
  { id: 'raw-cream', code: 'SUR-06', name: 'Sladka smetana za stepanje (šank)', station: 'bar', description: 'Smetana za kave, vročo čokolado in ledene kave', onHand: 6.5, par: 12, lowAt: 2.5, unit: 'l' },
  { id: 'raw-cocoa', code: 'SUR-07', name: 'Kakav in vroča čokolada v prahu', station: 'bar', description: 'Mešanica za pripravo vroče čokolade in kakava', onHand: 4.2, par: 8, lowAt: 1.5, unit: 'kg' },
  { id: 'raw-lemon', code: 'SUR-08', name: 'Sveže limone (šank)', station: 'bar', description: 'Limone za limonade, čaje, kole in koktajle', onHand: 9.5, par: 15, lowAt: 3, unit: 'kg' },
  { id: 'raw-lime', code: 'SUR-09', name: 'Sveže limete (šank)', station: 'bar', description: 'Limete za mojite, gin tonike in mešane pijače', onHand: 4.0, par: 8, lowAt: 1.5, unit: 'kg' },
  { id: 'raw-orange-juice', code: 'SUR-10', name: 'Pomaranče za stiskanje', station: 'bar', description: 'Sveže pomaranče za naravne sokove', onHand: 18, par: 30, lowAt: 6, unit: 'kg' },
  { id: 'raw-ice', code: 'SUR-11', name: 'Led v kockah / zdrobljen led', station: 'bar', description: 'Zaloga ledu v šank ledomatu in skrinji', onHand: 45, par: 80, lowAt: 15, unit: 'kg' },
  { id: 'raw-syrup-elder', code: 'SUR-12', name: 'Bezgov sirup (šank)', station: 'bar', description: 'Sirup za Hugo Spritz in bezgovo limonado', onHand: 5.5, par: 10, lowAt: 2, unit: 'l' },
  { id: 'raw-syrup-rasp', code: 'SUR-13', name: 'Malinov sirup (šank)', station: 'bar', description: 'Sirup za malinovec z vodo ali radensko', onHand: 6.0, par: 10, lowAt: 2, unit: 'l' },
  { id: 'raw-keg-lasko', code: 'SUR-14', name: 'Sod Laško Zlatorog (30 l)', station: 'bar', description: 'Točeno svetlo pivo v sodu za šank točilnik', onHand: 54, par: 90, lowAt: 20, unit: 'l' },
  { id: 'raw-keg-union', code: 'SUR-15', name: 'Sod Union Svetlo (30 l)', station: 'bar', description: 'Točeno pivo Union v sodu', onHand: 42, par: 90, lowAt: 15, unit: 'l' },
  { id: 'raw-keg-ozujsko', code: 'SUR-16', name: 'Sod Ožujsko Svetlo (30 l)', station: 'bar', description: 'Hrvaško točeno pivo Ožujsko v sodu', onHand: 36, par: 60, lowAt: 15, unit: 'l' },
  { id: 'raw-keg-karlovacko', code: 'SUR-17', name: 'Sod Karlovačko Svetlo (30 l)', station: 'bar', description: 'Hrvaško točeno pivo Karlovačko v sodu', onHand: 28, par: 60, lowAt: 12, unit: 'l' },
  { id: 'raw-keg-heineken', code: 'SUR-18', name: 'Sod Heineken (20 l)', station: 'bar', description: 'Točeni Heineken v sodu za šank', onHand: 24, par: 40, lowAt: 8, unit: 'l' },
  { id: 'raw-wine-white', code: 'SUR-19', name: 'Odprto belo vino (Malvazija / Haložan)', station: 'bar', description: 'Točeno belo vino za kozarce 0,1 l in špricerje', onHand: 19.5, par: 30, lowAt: 5, unit: 'l' },
  { id: 'raw-wine-red', code: 'SUR-20', name: 'Odprto rdeče vino (Refošk / Teran)', station: 'bar', description: 'Točeno rdeče vino za kozarce 0,1 l in bambus', onHand: 14.0, par: 25, lowAt: 4, unit: 'l' },
  { id: 'raw-prosecco', code: 'SUR-21', name: 'Peneče vino / Prosecco za spritze', station: 'bar', description: 'Odprto peneče vino za Aperol, Hugo in kozarce', onHand: 9.0, par: 15, lowAt: 3, unit: 'l' },
  { id: 'raw-aperol', code: 'SUR-22', name: 'Aperol (odprta šank zaloga)', station: 'bar', description: 'Liker za Aperol Spritz in koktajle', onHand: 4.5, par: 8, lowAt: 1.5, unit: 'l' },
  { id: 'raw-gin', code: 'SUR-23', name: 'Hišni suhi gin (šank zaloga)', station: 'bar', description: 'Osnovni London Dry gin za Gin Tonic in koktajle', onHand: 5.2, par: 9, lowAt: 1.5, unit: 'l' },
  { id: 'raw-pelinkovec', code: 'SUR-24', name: 'Pelinkovec Maraska / Antique (šank)', station: 'bar', description: 'Odprta zaloga pelinkovca za merice 0,03 l', onHand: 3.8, par: 7, lowAt: 1.2, unit: 'l' },
  { id: 'raw-jager', code: 'SUR-25', name: 'Jägermeister (šank zaloga)', station: 'bar', description: 'Hlajen Jägermeister v točilniku / steklenicah', onHand: 4.1, par: 7, lowAt: 1.2, unit: 'l' },
  { id: 'raw-jack', code: 'SUR-26', name: "Jack Daniel's Old No. 7 (šank)", station: 'bar', description: 'Odprta zaloga viskija za merice in mešane pijače', onHand: 3.4, par: 6, lowAt: 1, unit: 'l' },

  // ==================== KUHINJA SUROVINE IN REPROMATERIAL (normativi hrane) ====================
  // Moke, kruh, testenine & riž
  { id: 'raw-flour', code: 'KUH-01', name: 'Moka za pico Tipo 00', station: 'cold', description: 'Osnovna moka za pripravo testa za pice in fokačo (240 g testa / pico)', onHand: 45, par: 75, lowAt: 15, unit: 'kg' },
  { id: 'raw-bread-bun', code: 'KUH-07', name: 'Brioš bombetke za burgerje', station: 'grill', description: 'Sveže maslene bombetke za burgerje (1 kos / burger)', onHand: 64, par: 120, lowAt: 20, unit: 'kos' },
  { id: 'raw-lepinja', code: 'KUH-08', name: 'Lepinje za žar', station: 'grill', description: 'Balkanske lepinje za čevapčiče, pleskavice in sendviče', onHand: 48, par: 90, lowAt: 16, unit: 'kos' },
  { id: 'raw-toast', code: 'KUH-09', name: 'Toast kruh (rezine)', station: 'cold', description: 'Veliki toast za tople sendviče, klubske sendviče in tatarski biftek', onHand: 80, par: 140, lowAt: 24, unit: 'kos' },
  { id: 'raw-pasta', code: 'KUH-10', name: 'Testenine (špageti, tagliatelle, peresniki)', station: 'grill', description: 'Suhe in sveže testenine za porcijo (140 g suhih / porcijo)', onHand: 24, par: 40, lowAt: 8, unit: 'kg' },
  { id: 'raw-gnocchi', code: 'KUH-11', name: 'Krompirjevi njoki', station: 'grill', description: 'Sveži krompirjevi njoki (220 g / porcijo)', onHand: 14, par: 24, lowAt: 5, unit: 'kg' },
  { id: 'raw-rice', code: 'KUH-12', name: 'Riž Arborio / Carnaroli (rižote)', station: 'grill', description: 'Italijanski riž za rižote in priloge (110 g / porcijo)', onHand: 16, par: 28, lowAt: 5, unit: 'kg' },
  { id: 'raw-breadcrumbs', code: 'KUH-13', name: 'Krušne drobtine za paniranje', station: 'fry', description: 'Fine drobtine za dunajske zrezke, ocvrti sir in ocvrte lignje', onHand: 12, par: 20, lowAt: 4, unit: 'kg' },

  // Meso & mesnine
  { id: 'raw-beef-minced', code: 'KUH-14', name: 'Goveji burger polpeti / mleto meso', station: 'grill', description: 'Sveže mleto goveje meso za burgerje in bolognese omako', onHand: 22, par: 36, lowAt: 8, unit: 'kg' },
  { id: 'raw-beef-steak', code: 'KUH-15', name: 'Goveji zrezki (Ribeye / Ramstek / Pljučna)', station: 'grill', description: 'Zorjeni goveji kosi za žar in tatarski biftek', onHand: 11, par: 20, lowAt: 4, unit: 'kg' },
  { id: 'raw-pork', code: 'KUH-16', name: 'Svinjsko meso (kare, vratovina, rebrca)', station: 'grill', description: 'Svinjski kosi za dunajske, ljubljanske, zrezke in žar', onHand: 24, par: 40, lowAt: 8, unit: 'kg' },
  { id: 'raw-veal', code: 'KUH-17', name: 'Teletina (stegno / zrezki)', station: 'grill', description: 'Sveža teletina za dunajski zrezek in telečjo pečenko', onHand: 9.5, par: 18, lowAt: 3.5, unit: 'kg' },
  { id: 'raw-chicken', code: 'KUH-06', name: 'Piščančji file sveži', station: 'grill', description: 'Sveži file za žar, dunajske zrezke, testenine in solate', onHand: 18, par: 30, lowAt: 6, unit: 'kg' },
  { id: 'raw-cevap-mix', code: 'KUH-18', name: 'Masa za čevapčiče in pleskavice', station: 'grill', description: 'Pripravljena mešanica mesa po leskovaškem receptu', onHand: 26, par: 45, lowAt: 9, unit: 'kg' },
  { id: 'raw-sausage', code: 'KUH-19', name: 'Kranjske klobase in žar klobase', station: 'grill', description: 'Domače prekajene in žar klobase', onHand: 12, par: 22, lowAt: 4, unit: 'kg' },
  { id: 'raw-ham', code: 'KUH-20', name: 'Kuhana pica šunka', station: 'cold', description: 'Šunka za pice, toaste, omlete in zagrebačke zrezke', onHand: 16, par: 28, lowAt: 5, unit: 'kg' },
  { id: 'raw-prosciutto', code: 'KUH-21', name: 'Kraški in dalmatinski pršut', station: 'cold', description: 'Pršut za narezke, pice in predjedi', onHand: 6.5, par: 12, lowAt: 2, unit: 'kg' },
  { id: 'raw-bacon', code: 'KUH-22', name: 'Prekajena slanina / panceta', station: 'grill', description: 'Panceta za carbonaro, burgerje, pice in zajtrke', onHand: 9.0, par: 16, lowAt: 3, unit: 'kg' },
  { id: 'raw-spicy-salami', code: 'KUH-23', name: 'Pikantna salama / kulen', station: 'cold', description: 'Pikantna salama za pice Diavola, Slavonsko in narezke', onHand: 7.5, par: 14, lowAt: 2.5, unit: 'kg' },

  // Ribe & morski sadeži
  { id: 'raw-calamari', code: 'KUH-24', name: 'Jadranski in patagonski lignji', station: 'grill', description: 'Očiščeni lignji za žar, cvrtje ali polnjenje (250 g / porcijo)', onHand: 18, par: 32, lowAt: 6, unit: 'kg' },
  { id: 'raw-salmon', code: 'KUH-25', name: 'Sveži file lososa', station: 'grill', description: 'Sveži file lososa za žar in testenine', onHand: 7.5, par: 14, lowAt: 2.5, unit: 'kg' },
  { id: 'raw-whitefish', code: 'KUH-26', name: 'Orada in brancin (sveža riba)', station: 'grill', description: 'Jadranska bela riba za žar (cca 350 g / kos)', onHand: 10, par: 18, lowAt: 4, unit: 'kg' },
  { id: 'raw-shrimp', code: 'KUH-27', name: 'Gamberi in škampi očiščeni', station: 'grill', description: 'Morski raki za rižote, testenine, buzare in pice', onHand: 8.5, par: 16, lowAt: 3, unit: 'kg' },
  { id: 'raw-tuna', code: 'KUH-28', name: 'Tuna v oljčnem olju (gostinska)', station: 'cold', description: 'Tuna za pice, tunino solato in namaze', onHand: 8.0, par: 14, lowAt: 2.5, unit: 'kg' },

  // Mlečni izdelki, siri & jajca
  { id: 'raw-mozzarella', code: 'KUH-02', name: 'Mozzarella Fior di Latte', station: 'cold', description: 'Sveža mozzarella za pice, predjedi in testenine', onHand: 22, par: 38, lowAt: 7, unit: 'kg' },
  { id: 'raw-cheese-edam', code: 'KUH-29', name: 'Sir Edamec / Gauda (bloki & ribani)', station: 'cold', description: 'Sir za ocvrti sir, pice, toaste in gratiniranje', onHand: 20, par: 34, lowAt: 6, unit: 'kg' },
  { id: 'raw-cheddar', code: 'KUH-30', name: 'Sir Cheddar (rezine za burgerje)', station: 'grill', description: 'Originalni cheddar sir v rezinah za burgerje', onHand: 8.5, par: 15, lowAt: 3, unit: 'kg' },
  { id: 'raw-parmesan', code: 'KUH-31', name: 'Parmezan Grana Padano', station: 'cold', description: 'Trdi ribani sir in lističi za testenine, solate in pice', onHand: 6.0, par: 10, lowAt: 2, unit: 'kg' },
  { id: 'raw-feta', code: 'KUH-32', name: 'Feta / Šopski beli sir', station: 'cold', description: 'Beli sir v slanici za grško in šopsko solato', onHand: 7.5, par: 14, lowAt: 2.5, unit: 'kg' },
  { id: 'raw-cooking-cream', code: 'KUH-33', name: 'Smetana za kuhanje', station: 'grill', description: 'Smetana za gobove omake, štiri sire, karbonaro in juhe', onHand: 16, par: 28, lowAt: 5, unit: 'l' },
  { id: 'raw-kajmak', code: 'KUH-34', name: 'Mladi kajmak', station: 'cold', description: 'Kremni kajmak za čevapčiče, pleskavice in lepinje', onHand: 6.0, par: 12, lowAt: 2, unit: 'kg' },
  { id: 'raw-butter', code: 'KUH-35', name: 'Maslo (kuhinja)', station: 'grill', description: 'Maslo za zrezke, omake, zajtrke in sladice', onHand: 8.0, par: 14, lowAt: 2.5, unit: 'kg' },
  { id: 'raw-eggs', code: 'KUH-36', name: 'Sveža jajca (L razred)', station: 'cold', description: 'Jajca za zajtrke, omlete, paniranje in palačinke', onHand: 180, par: 300, lowAt: 48, unit: 'kos' },

  // Zelenjava, gobe, olja, omake & slaščičarske osnove
  { id: 'raw-pelati', code: 'KUH-03', name: 'Paradižnikovi pelati San Marzano', station: 'cold', description: 'Osnova za picerijo in paradižnikove omake', onHand: 28, par: 48, lowAt: 10, unit: 'kg' },
  { id: 'raw-fries', code: 'KUH-04', name: 'Krompirček za cvrtje (zamrznjen)', station: 'fry', description: 'Očiščen narezan krompir za fritezo (200 g / porcijo)', onHand: 36, par: 60, lowAt: 12, unit: 'kg' },
  { id: 'raw-potato', code: 'KUH-37', name: 'Krompir za peko, pire in blitvo', station: 'grill', description: 'Sveži krompir za pražen krompir, pečen krompir in blitvo', onHand: 30, par: 50, lowAt: 10, unit: 'kg' },
  { id: 'raw-oil', code: 'KUH-05', name: 'Oljčno in sončnično olje (kuhinja)', station: 'fry', description: 'Olje za žar, solate in cvrtje', onHand: 34, par: 55, lowAt: 12, unit: 'l' },
  { id: 'raw-lettuce', code: 'KUH-38', name: 'Zelena solata, rukola in zelje', station: 'cold', description: 'Sveže listnate solate za priloge, solate in pice', onHand: 14, par: 24, lowAt: 4, unit: 'kg' },
  { id: 'raw-tomato-fresh', code: 'KUH-39', name: 'Sveži paradižnik, kumare in paprika', station: 'cold', description: 'Sveža zelenjava za solate, burgerje in žar', onHand: 20, par: 35, lowAt: 6, unit: 'kg' },
  { id: 'raw-mushrooms', code: 'KUH-40', name: 'Sveži šampinjoni in jurčki', station: 'cold', description: 'Gobe za pice, gobovo juho, rižote in omake', onHand: 12, par: 20, lowAt: 4, unit: 'kg' },
  { id: 'raw-onion', code: 'KUH-41', name: 'Čebula in česen', station: 'cold', description: 'Osnova za žar, čevapčiče, golaž in omake', onHand: 18, par: 30, lowAt: 6, unit: 'kg' },
  { id: 'raw-ajvar', code: 'KUH-42', name: 'Domači pečeni ajvar', station: 'cold', description: 'Priloga k žar jedem, burgerjem in narezkom', onHand: 9.0, par: 16, lowAt: 3, unit: 'kg' },
  { id: 'raw-tartar', code: 'KUH-43', name: 'Majoneza, tatarska omaka in burger omaka', station: 'cold', description: 'Hladne omake za ocvrta živila, kalamare in burgerje', onHand: 11, par: 20, lowAt: 4, unit: 'l' },
  { id: 'raw-nutella', code: 'KUH-44', name: 'Čokoladni namaz / marmelada (palačinke)', station: 'pastry', description: 'Nadevi za palačinke, štruklje in rogljičke', onHand: 8.5, par: 15, lowAt: 3, unit: 'kg' },
  { id: 'raw-icecream-tub', code: 'KUH-45', name: 'Sladoled vanilja / čokolada / jagoda (banjice)', station: 'pastry', description: 'Gostinske banjice sladoleda za kepice, kupe in ledeni kavni desert', onHand: 18, par: 30, lowAt: 5, unit: 'l' },
];

export const RAW_STOCK_ITEMS: MenuItem[] = RAW_STOCK_SPECS.map(buildRawStockItem);
