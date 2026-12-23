import { MenuItem } from '../types';
import { CatalogTuple, buildCatalogItem } from './catalogHelpers';

const FLOUR = 'Moka za pico Tipo 00';
const PELATI = 'Paradižnikovi pelati San Marzano';
const MOZZ = 'Mozzarella Fior di Latte';
const HAM = 'Kuhana pica šunka';
const MUSHROOMS = 'Sveži šampinjoni in jurčki';
const PROSCIUTTO = 'Kraški in dalmatinski pršut';
const SALAMI = 'Pikantna salama / kulen';
const FRIES = 'Krompirček za cvrtje (zamrznjen)';
const EGGS = 'Sveža jajca (L razred)';
const NUTELLA = 'Čokoladni namaz / marmelada (palačinke)';
const ICECREAM = 'Sladoled vanilja / čokolada / jagoda (banjice)';

const PIZZA_SIDES_DESSERTS_TUPLES: CatalogTuple[] = [
  // ==================== PICE IZ KRUŠNE PEČI (pizza) ====================
  ['hrn-132', 'PIC-07', 'Pica Vesuvio (šunka, sir)', 'pizza', 1090, 'reduced', 'Pelati, sir, kuhana šunka, origano', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-pelati', PELATI, 0.12, 'kg'], ['raw-cheese-edam', 'Sir Edamec / Gauda (bloki & ribani)', 0.13, 'kg'], ['raw-ham', HAM, 0.09, 'kg']], 'grill'],
  ['hrn-133', 'PIC-08', 'Pica Funghi (sir, šampinjoni)', 'pizza', 1080, 'reduced', 'Pelati, mozzarella, sveži šampinjoni, origano', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-pelati', PELATI, 0.12, 'kg'], ['raw-mushrooms', MUSHROOMS, 0.1, 'kg']], 'grill'],
  ['hrn-134', 'PIC-09', 'Pica Capricciosa (šunka, gobe, artičoke, olive)', 'pizza', 1220, 'reduced', 'Klasična pica s šunko, šampinjoni, artičokami in olivami', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-pelati', PELATI, 0.12, 'kg'], ['raw-ham', HAM, 0.08, 'kg']], 'grill'],
  ['hrn-135', 'PIC-10', 'Pica Quattro Stagioni (4 letni časi)', 'pizza', 1250, 'reduced', 'Štirje različni deli: šunka, gobe, artičoke, pikantna salama', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-pelati', PELATI, 0.12, 'kg']], 'grill'],
  ['hrn-136', 'PIC-11', 'Pica Slavonska (kulen, slanina, paprika, feferoni)', 'pizza', 1390, 'reduced', 'Bogata pikantna pica s kulenom, slanino, papriko in feferoni', 'Gluten, mleko', ['mod-pizza-extra', 'mod-spice'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-spicy-salami', SALAMI, 0.08, 'kg']], 'grill'],
  ['hrn-137', 'PIC-12', 'Pica Kmečka (vratovina, slanina, čebula, jajce)', 'pizza', 1380, 'reduced', 'Pelati, sir, šunka, slanina, čebula, pečeno jajce', 'Gluten, mleko, jajce', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-eggs', EGGS, 1, 'kos']], 'grill'],
  ['hrn-138', 'PIC-13', 'Pica Morski sadeži (Frutti di mare)', 'pizza', 1420, 'reduced', 'Pelati, mozzarella, lignji, školjke, kozice, tržaška omaka', 'Gluten, mleko, raki, mehkužci', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-shrimp', 'Gamberi in škampi očiščeni', 0.09, 'kg']], 'grill'],
  ['hrn-139', 'PIC-14', 'Pica Vegetarijanska (bučke, paprika, koruza, šampinjoni)', 'pizza', 1150, 'reduced', 'Pelati, sir, sveža sezonska zelenjava in olive', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-pelati', PELATI, 0.12, 'kg']], 'grill'],
  ['hrn-140', 'PIC-15', 'Pica Napolitana (inčuni, kapre, olive)', 'pizza', 1190, 'reduced', 'Pelati, mozzarella, slani inčuni, kapre, origano', 'Gluten, mleko, ribe', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-mozzarella', MOZZ, 0.13, 'kg']], 'grill'],
  ['hrn-141', 'PIC-16', 'Pica Hawaii (šunka, ananas)', 'pizza', 1190, 'reduced', 'Pelati, sir, kuhana šunka, sladki ananas', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-ham', HAM, 0.08, 'kg']], 'grill'],
  ['hrn-142', 'PIC-17', 'Pica Bolognese (mesna omaka)', 'pizza', 1290, 'reduced', 'Pelati, sir, domači goveji bolognese ragu in čebula', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-beef-minced', 'Goveji burger polpeti / mleto meso', 0.1, 'kg']], 'grill'],
  ['hrn-143', 'PIC-18', 'Pica Mehiška (koruza, fižol, piščanec, jalapenos)', 'pizza', 1350, 'reduced', 'Pikantna pica s piščancem, rdečim fižolom, koruzo in čilijem', 'Gluten, mleko', ['mod-pizza-extra', 'mod-spice'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-chicken', 'Piščančji file sveži', 0.1, 'kg']], 'grill'],
  ['hrn-144', 'PIC-19', 'Pica BBQ Piščanec (piščanec, BBQ omaka, koruza)', 'pizza', 1340, 'reduced', 'BBQ osnova, mozzarella, piščanec na žaru, rdeča čebula', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.2, 'kg'], ['raw-chicken', 'Piščančji file sveži', 0.1, 'kg']], 'grill'],
  ['hrn-145', 'PIC-20', 'Pica Calzone (zložena s šunko, sirom in gobami)', 'pizza', 1240, 'reduced', 'Preklopljena pica s šunko, ricotto, mozzarello in gobami', 'Gluten, mleko', [], undefined, [['raw-flour', FLOUR, 0.22, 'kg'], ['raw-ham', HAM, 0.09, 'kg']], 'grill'],
  ['hrn-146', 'PIC-21', 'Pica Burrata & Pršut (gurmanska)', 'pizza', 1550, 'reduced', 'Pelati San Marzano, cela burrata, kraški pršut, rukola', 'Gluten, mleko', [], undefined, [['raw-flour', FLOUR, 0.22, 'kg'], ['raw-prosciutto', PROSCIUTTO, 0.08, 'kg']], 'grill'],
  ['hrn-147', 'PIC-22', 'Pica Tartufata (krema tartufa, jurčki, pršut)', 'pizza', 1550, 'reduced', 'Bela pica z mozzarello, jurčki, tartufato in pršutom', 'Gluten, mleko', [], undefined, [['raw-flour', FLOUR, 0.22, 'kg'], ['raw-mushrooms', MUSHROOMS, 0.1, 'kg']], 'grill'],
  ['hrn-148', 'PIC-23', 'Pica Mortadela & Pistacija', 'pizza', 1490, 'reduced', 'Bela pica z burrato, italijansko mortadelo in drobljenimi pistacijami', 'Gluten, mleko, oreščki', [], undefined, [['raw-flour', FLOUR, 0.22, 'kg'], ['raw-mozzarella', MOZZ, 0.13, 'kg']], 'grill'],
  ['hrn-149', 'PIC-24', 'Otroška pica (mala Margerita ali Klasika)', 'pizza', 790, 'reduced', 'Manjša otroška pica z oblogo po izbiri', 'Gluten, mleko', [], undefined, [['raw-flour', FLOUR, 0.14, 'kg']], 'grill'],
  ['hrn-150', 'PIC-25', 'Družinska pica (Jumbo 50 cm – Klasika / Mešana)', 'pizza', 2390, 'reduced', 'Velika pica za 3–4 osebe po izbiri', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', FLOUR, 0.48, 'kg'], ['raw-pelati', PELATI, 0.28, 'kg'], ['raw-cheese-edam', 'Sir Edamec / Gauda (bloki & ribani)', 0.3, 'kg']], 'grill'],
  ['hrn-151', 'PIC-26', 'Brezglutenska pica (doplačilo / posebna osnova)', 'pizza', 1350, 'reduced', 'Pica na brezglutenskem testu (Margerita ali Klasika)', 'Mleko', ['mod-pizza-extra'], undefined, undefined, 'grill'],
  ['hrn-152', 'PIC-27', 'Kruhki iz krušne peči z zelišči in mozzarello', 'pizza', 620, 'reduced', 'Pečeni pica kruhki s česnom, rožmarinom in topljenim sirom', 'Gluten, mleko', [], undefined, [['raw-flour', FLOUR, 0.18, 'kg']], 'grill'],

  // ==================== PRILOGE & SOLATE (sides) ====================
  ['hrn-153', 'PRL-11', 'Pomfri klasični (velika porcija)', 'sides', 450, 'reduced', 'Hrustljavi ocvrti krompirček s soljo in kečapom', 'Brez', [], undefined, [['raw-fries', FRIES, 0.22, 'kg']], 'fry'],
  ['hrn-154', 'PRL-12', 'Sladki krompirček (Batata pomfri)', 'sides', 590, 'reduced', 'Hrustljavo ocvrt sladki krompir s hišno omako', 'Brez', [], undefined, undefined, 'fry'],
  ['hrn-155', 'PRL-13', 'Krompirjevi krhlji (Wedges) z začimbami', 'sides', 490, 'reduced', 'Pečeni ali ocvrti začinjeni krhlji krompirja', 'Brez', [], undefined, undefined, 'fry'],
  ['hrn-156', 'PRL-14', 'Pražen krompir (domači s čebulo in ocvirki)', 'sides', 490, 'reduced', 'Tradicionalni slovenski pražen krompir', 'Brez', [], undefined, [['raw-potato', 'Krompir za peko, pire in blitvo', 0.25, 'kg']], 'grill'],
  ['hrn-157', 'PRL-15', 'Blitva s krompirjem (Dalmatinska priloga)', 'sides', 520, 'reduced', 'Kuhana blitva s krompirjem, česnom in oljčnim oljem', 'Brez', [], undefined, [['raw-potato', 'Krompir za peko, pire in blitvo', 0.2, 'kg']], 'grill'],
  ['hrn-158', 'PRL-16', 'Krompirjev pire z maslom', 'sides', 450, 'reduced', 'Kremni pire krompir', 'Mleko', [], undefined, [['raw-potato', 'Krompir za peko, pire in blitvo', 0.25, 'kg']], 'grill'],
  ['hrn-159', 'PRL-17', 'Džuveč riž / Maslen riž (priloga)', 'sides', 450, 'reduced', 'Dušen riž z zelenjavo ali maslom', 'Mleko', [], undefined, [['raw-rice', 'Riž Arborio / Carnaroli (rižote)', 0.1, 'kg']], 'grill'],
  ['hrn-160', 'PRL-18', 'Prebranac (zapečen pasulj)', 'sides', 580, 'reduced', 'Tradicionalni zapečeni fižol po balkansko', 'Brez', [], undefined, undefined, 'grill'],
  ['hrn-161', 'PRL-19', 'Domači kruh / Žemlja / Kroketi (5 kom)', 'sides', 220, 'reduced', 'Sveže pečen kruh ali krompirjevi kroketi', 'Gluten', [], undefined, undefined, 'fry'],
  ['hrn-162', 'PRL-20', 'Omaka po izbiri (Kečap, Majoneza, Tatarska, BBQ, Tržaška)', 'sides', 150, 'reduced', 'Dodatna skodelica izbrane omake 50 ml', 'Jajce, gorčica', [], undefined, [['raw-tartar', 'Majoneza, tatarska omaka in burger omaka', 0.05, 'l']], 'cold'],
  ['hrn-163', 'SOL-01', 'Zelena solata (skodelica)', 'sides', 420, 'reduced', 'Sveža zelena solata z jabolčnim kisom in bučnim oljem', 'Brez', ['mod-dressing'], undefined, [['raw-lettuce', 'Zelena solata, rukola in zelje', 0.12, 'kg']], 'cold'],
  ['hrn-164', 'SOL-02', 'Zeljna solata s kuminom / Fižolova solata', 'sides', 420, 'reduced', 'Sveže naribano zelje ali štajerska fižolova solata z bučnim oljem', 'Brez', [], undefined, [['raw-lettuce', 'Zelena solata, rukola in zelje', 0.15, 'kg']], 'cold'],
  ['hrn-165', 'SOL-03', 'Paradižnikova solata s čebulo', 'sides', 450, 'reduced', 'Sveže narezan paradižnik z rdečo čebulo in oljčnim oljem', 'Brez', [], undefined, [['raw-tomato-fresh', 'Sveži paradižnik, kumare in paprika', 0.2, 'kg']], 'cold'],
  ['hrn-166', 'SOL-04', 'Kumarična solata s kislo smetano in česnom', 'sides', 450, 'reduced', 'Sveže kumare v kremnem prelivu', 'Mleko', [], undefined, [['raw-tomato-fresh', 'Sveži paradižnik, kumare in paprika', 0.2, 'kg']], 'cold'],
  ['hrn-167', 'SOL-05', 'Grška solata (velika krožnik)', 'sides', 950, 'reduced', 'Paradižnik, kumare, paprika, rdeča čebula, feta sir, kalamata olive', 'Mleko', [], undefined, [['raw-feta', 'Feta / Šopski beli sir', 0.12, 'kg'], ['raw-tomato-fresh', 'Sveži paradižnik, kumare in paprika', 0.25, 'kg']], 'cold'],
  ['hrn-168', 'SOL-06', 'Solata s piščancem na žaru ali ocvrtim piščancem', 'sides', 1190, 'reduced', 'Mešana solata, češnjev paradižnik, koruza, popečen piščanec, kruhki', 'Gluten, mleko', ['mod-dressing'], undefined, [['raw-chicken', 'Piščančji file sveži', 0.16, 'kg'], ['raw-lettuce', 'Zelena solata, rukola in zelje', 0.16, 'kg']], 'cold'],
  ['hrn-169', 'SOL-07', 'Tunina solata z jajcem, koruzo in fižolom', 'sides', 1090, 'reduced', 'Listnata solata, tuna v oljčnem olju, kuhano jajce, koruza, olive', 'Ribe, jajce', ['mod-dressing'], undefined, [['raw-tuna', 'Tuna v oljčnem olju (gostinska)', 0.11, 'kg'], ['raw-eggs', EGGS, 1, 'kos']], 'cold'],
  ['hrn-170', 'SOL-08', 'Solatni krožnik s popečenim kozjim / halloumi sirom', 'sides', 1150, 'reduced', 'Mlada solata, rukola, pečen sir, orehi, brusnični preliv', 'Mleko, oreščki', [], undefined, [['raw-lettuce', 'Zelena solata, rukola in zelje', 0.15, 'kg']], 'cold'],
  ['hrn-171', 'SOL-09', 'Solata s pečenimi gamberi in avokadom', 'sides', 1390, 'reduced', 'Mešana solata, rukola, pečene kozice, avokado, citrusni preliv', 'Raki', [], undefined, [['raw-shrimp', 'Gamberi in škampi očiščeni', 0.13, 'kg']], 'cold'],

  // ==================== SLADICE, PALAČINKE, TORTE & SLADOLEDI (desserts) ====================
  ['hrn-172', 'SLA-10', 'Palačinke z Nutello / čokolado (2 kom)', 'desserts', 590, 'reduced', 'Dve sveže pečeni palačinki bogato namazani z lešnikovim namazom', 'Gluten, mleko, jajce, oreščki, soja', [], undefined, [['raw-eggs', EGGS, 1, 'kos'], ['raw-nutella', NUTELLA, 0.07, 'kg']], 'pastry'],
  ['hrn-173', 'SLA-11', 'Palačinke z marmelado (marelica / borovnica, 2 kom)', 'desserts', 520, 'reduced', 'Klasične palačinke z domačo marmelado in sladkorjem v prahu', 'Gluten, mleko, jajce', [], undefined, [['raw-eggs', EGGS, 1, 'kos'], ['raw-nutella', NUTELLA, 0.06, 'kg']], 'pastry'],
  ['hrn-174', 'SLA-12', 'Palačinke z orehi, medom in čokolado (2 kom)', 'desserts', 640, 'reduced', 'Domače palačinke z mletimi orehi, medom in vročo čokolado', 'Gluten, mleko, jajce, oreščki', [], undefined, [['raw-eggs', EGGS, 1, 'kos']], 'pastry'],
  ['hrn-175', 'SLA-13', 'Palačinke s sladoledom in vročimi gozdnimi sadeži', 'desserts', 720, 'reduced', 'Palačinki z vaniljevim sladoledom, gozdnimi sadeži in smetano', 'Gluten, mleko, jajce', [], undefined, [['raw-icecream-tub', ICECREAM, 0.12, 'l']], 'pastry'],
  ['hrn-176', 'SLA-14', 'Gratinirane skutine palačinke (zapečene v pečici)', 'desserts', 690, 'reduced', 'Domače palačinke s sladko skuto in rozinami zapečene s smetano', 'Gluten, mleko, jajce', [], undefined, undefined, 'pastry'],
  ['hrn-177', 'SLA-15', 'Čokoladni fondant / Lava cake s sladoledom', 'desserts', 690, 'reduced', 'Topel čokoladni sufle s tekočim jedrom in kepico vanilje', 'Gluten, mleko, jajce, soja', [], undefined, [['raw-icecream-tub', ICECREAM, 0.1, 'l']], 'pastry'],
  ['hrn-178', 'SLA-16', 'Cheesecake (jagoda / gozdni sadeži / karamela)', 'desserts', 590, 'reduced', 'Kremna skutina torta na piškotni podlagi s prelivom', 'Gluten, mleko, jajce', [], [10, 16, 3, 'kos'], undefined, 'pastry'],
  ['hrn-179', 'SLA-17', 'Sacher torta s smetano', 'desserts', 580, 'reduced', 'Klasična dunajska čokoladna torta z mareličnim nadevom', 'Gluten, mleko, jajce, soja', [], [8, 14, 3, 'kos'], undefined, 'pastry'],
  ['hrn-180', 'SLA-18', 'Čokoladna torta (hišna)', 'desserts', 590, 'reduced', 'Bogata kremna čokoladna torta s stepeno smetano', 'Gluten, mleko, jajce, soja', [], [10, 16, 3, 'kos'], undefined, 'pastry'],
  ['hrn-181', 'SLA-19', 'Pistacijeva ali mangova torta (dnevna)', 'desserts', 650, 'reduced', 'Fina slaščičarska rezina s pistacijo ali mangovim moussem', 'Gluten, mleko, jajce, oreščki', [], [8, 12, 2, 'kos'], undefined, 'pastry'],
  ['hrn-182', 'SLA-20', 'Skutin zavitek / Borovničev štrudelj', 'desserts', 540, 'reduced', 'Topel domači zavitek s skuto ali borovnicami', 'Gluten, mleko, jajce', [], [10, 16, 3, 'kos'], undefined, 'pastry'],
  ['hrn-183', 'SLA-21', 'Kaiserschmarrn (Cesarski praženec z jabolčno čežano)', 'desserts', 850, 'reduced', 'Puhast karameliziran cesarski praženec z rozinami in čežano', 'Gluten, mleko, jajce', [], undefined, [['raw-eggs', EGGS, 3, 'kos']], 'pastry'],
  ['hrn-184', 'SLA-22', 'Sladki sirovi štruklji z borovničevim prelivom', 'desserts', 750, 'reduced', 'Kuhani skutini štruklji s smetano, drobtinami in borovnicami', 'Gluten, mleko, jajce', [], undefined, undefined, 'pastry'],
  ['hrn-185', 'SLA-23', 'Baklava z orehi ali pistacijo (HR)', 'desserts', 520, 'reduced', 'Tradicionalna sočna baklava z medenim sirupom', 'Gluten, oreščki', [], [12, 20, 4, 'kos'], undefined, 'pastry'],
  ['hrn-186', 'SLA-24', 'Fritule s čokoladnim prelivom (HR / Istra)', 'desserts', 550, 'reduced', 'Topli ocvrti dalmatinski miški s čokolado in sladkorjem', 'Gluten, mleko, jajce', [], undefined, undefined, 'pastry'],
  ['hrn-187', 'SLA-25', 'Dubrovniška rožata (karamelni puding HR)', 'desserts', 580, 'reduced', 'Dalmatinska jajčna krema s karamelom in likerjem vrtnic', 'Mleko, jajce', [], [8, 12, 2, 'por.'], undefined, 'pastry'],
  ['hrn-188', 'SLA-26', 'Ledeni vetrci (Vetrovi / Profiteroli 3 kom)', 'desserts', 620, 'reduced', 'Hrustljavi profiteroli polnjeni s smetano in preliti s čokolado', 'Gluten, mleko, jajce', [], [8, 14, 3, 'por.'], undefined, 'pastry'],
  ['hrn-189', 'SLA-27', 'Vroči gozdni sadeži ali maline z vaniljevim sladoledom', 'desserts', 650, 'reduced', 'Topla jagodičevje omaka z dvema kepicama vaniljevega sladoleda', 'Mleko', [], undefined, [['raw-icecream-tub', ICECREAM, 0.16, 'l']], 'pastry'],
  ['hrn-190', 'SLA-28', 'Banana Split (3 kepice sladoleda, banana, smetana)', 'desserts', 790, 'reduced', 'Klasična sladoledna kupa z banano, čokolado in smetano', 'Mleko, oreščki', [], undefined, [['raw-icecream-tub', ICECREAM, 0.24, 'l']], 'pastry'],
  ['hrn-191', 'SLA-29', 'Sladoledna kupa Gozdni sadeži / Čokolada (3 kepice)', 'desserts', 750, 'reduced', 'Tri kepice sladoleda s sadnim ali čokoladnim prelivom in smetano', 'Mleko', [], undefined, [['raw-icecream-tub', ICECREAM, 0.24, 'l']], 'pastry'],
  ['hrn-192', 'SLA-30', 'Otroški sladoledni kup (2 kepici + pisani posip)', 'desserts', 480, 'reduced', 'Dve kepici sladoleda po izbiri s stepeno smetano in mrvicami', 'Mleko', [], undefined, [['raw-icecream-tub', ICECREAM, 0.15, 'l']], 'pastry'],
  ['hrn-193', 'SLA-31', 'Torta dnevna brez glutena / veganska rezina', 'desserts', 650, 'reduced', 'Presna ali brezglutenska sadno-čokoladna tortica', 'Oreščki', [], [6, 12, 2, 'kos'], undefined, 'pastry'],
  ['hrn-194', 'SLA-32', 'Sadna solata s stepeno smetano', 'desserts', 590, 'reduced', 'Sveže narezano sezonsko sadje z meto in smetano', 'Mleko', [], undefined, undefined, 'pastry'],
  ['hrn-195', 'SLA-33', 'Stepena smetana (porcija za kavo / sladico)', 'desserts', 140, 'reduced', 'Dodatna porcija sveže stepene sladke smetane', 'Mleko', [], undefined, undefined, 'pastry'],
];

export const FOOD_PIZZA_SIDES_DESSERTS_ITEMS: MenuItem[] =
  PIZZA_SIDES_DESSERTS_TUPLES.map(buildCatalogItem);
