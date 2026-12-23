import { MenuItem } from './types';
import { CatalogTuple, buildCatalogItem } from './catalog/catalogHelpers';
import { FOOD_BREAKFAST_STARTERS_ITEMS } from './catalog/foodBreakfastAndStarters';
import { FOOD_MAINS_AND_GRILL_ITEMS } from './catalog/foodMainsAndGrill';
import { FOOD_PIZZA_SIDES_DESSERTS_ITEMS } from './catalog/foodPizzaSidesDesserts';

const EXTRA_FOOD_TUPLES: CatalogTuple[] = [
  // Dnevne malice, domače jedi & hitra ponudba
  ['hrn-196', 'MAL-01', 'Pasulj s klobaso in kruhom', 'mains', 950, 'reduced', 'Krepka fižolova enolončnica s prekajeno klobaso', 'Gluten', [], undefined, [['raw-sausage', 'Kranjske klobase in žar klobase', 0.14, 'kg']], 'grill'],
  ['hrn-197', 'MAL-02', 'Segedin golaž s polento ali krompirjem', 'mains', 1190, 'reduced', 'Počasi dušeno kislo zelje s svinjino v smetanovi omaki', 'Mleko', [], undefined, [['raw-pork', 'Svinjsko meso (kare, vratovina, rebrca)', 0.18, 'kg']], 'grill'],
  ['hrn-198', 'MAL-03', 'Sarma (2 kom) s pire krompirjem', 'mains', 1190, 'reduced', 'Zvitki kislega zelja z mletim mesom, rižem in pirejem', 'Mleko', [], undefined, [['raw-beef-minced', 'Goveji burger polpeti / mleto meso', 0.18, 'kg'], ['raw-potato', 'Krompir za peko, pire in blitvo', 0.22, 'kg']], 'grill'],
  ['hrn-199', 'MAL-04', 'Telečja obara z ajdovimi ali kruhovimi žličniki', 'mains', 1090, 'reduced', 'Tradicionalna slovenska obara z zelenjavo in žličniki', 'Gluten, jajce, zelena', [], undefined, [['raw-veal', 'Teletina (stegno / zrezki)', 0.15, 'kg']], 'grill'],
  ['hrn-200', 'MAL-05', 'Goveji zrezek v čebulni omaki s praženim krompirjem', 'mains', 1490, 'reduced', 'Mehko dušena govedina v bogati čebulni omaki', 'Gluten', [], undefined, [['raw-beef-steak', 'Goveji zrezki (Ribeye / Ramstek / Pljučna)', 0.2, 'kg'], ['raw-potato', 'Krompir za peko, pire in blitvo', 0.25, 'kg']], 'grill'],
  ['hrn-201', 'MAL-06', 'Pečenica s kislim zeljem in ocvirki', 'mains', 1190, 'reduced', 'Popečena kmečka pečenica s kislim zeljem in restanim krompirjem', 'Brez', [], undefined, [['raw-sausage', 'Kranjske klobase in žar klobase', 0.2, 'kg']], 'grill'],
  ['hrn-202', 'MAL-07', 'Krvavica s kislim zeljem ali repo in žganci', 'mains', 1150, 'reduced', 'Tradicionalna zimska krvavica z ocvirki in ajdovimi žganci', 'Gluten', [], undefined, undefined, 'grill'],
  ['hrn-203', 'MAL-08', 'Puranji zrezek na žaru s sirovo omako in kroketi', 'mains', 1350, 'reduced', 'Nežen puranji file s kremno sirovo omako in kroketi', 'Gluten, mleko', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.2, 'kg']], 'grill'],
  ['hrn-204', 'MAL-09', 'Polnjena paprika (2 kom) v paradižnikovi omaki s pirejem', 'mains', 1150, 'reduced', 'Domača polnjena paprika z mletim mesom in pire krompirjem', 'Mleko', [], undefined, [['raw-beef-minced', 'Goveji burger polpeti / mleto meso', 0.18, 'kg']], 'grill'],
  ['hrn-205', 'MAL-10', 'Ocvrta piščančja bedra (2 kom) s krompirjevo solato', 'mains', 1290, 'reduced', 'Hrustljavo ocvrta piščančja bedra po štajersko', 'Gluten, jajce', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.3, 'kg']], 'fry'],
  ['hrn-206', 'MAL-11', 'Piščančji medaljoni Chicken Nuggets (9 kom) s pomfrijem', 'mains', 950, 'reduced', 'Hrustljavi nuggets s kečapom in pomfrijem', 'Gluten, jajce', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.18, 'kg'], ['raw-fries', 'Krompirček za cvrtje (zamrznjen)', 0.15, 'kg']], 'fry'],
  ['hrn-207', 'MAL-12', 'Hot Dog klasik (hrenovka, gorčica, kečap, žemlja)', 'breakfast', 450, 'reduced', 'Topel hot dog v mehki štručki', 'Gluten, gorčica', [], undefined, undefined, 'grill'],
  ['hrn-208', 'MAL-13', 'Kebab v lepinji (piščančji ali goveji)', 'mains', 790, 'reduced', 'Meso kebaba v topli lepinji z zelenjavo in jogurtovo omako', 'Gluten, mleko', [], undefined, [['raw-lepinja', 'Lepinje za žar', 1, 'kos']], 'grill'],
  ['hrn-209', 'MAL-14', 'Jufka kebab (zavitek v tortilji)', 'mains', 850, 'reduced', 'Zavitek s kebab mesom, zeljem, paradižnikom in omako', 'Gluten, mleko', [], undefined, undefined, 'grill'],
  ['hrn-210', 'MAL-15', 'Quesadilla s piščancem in cheddar sirom', 'mains', 1090, 'reduced', 'Zapečena tortilja s piščancem, koruzo, sirom in kislo smetano', 'Gluten, mleko', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.14, 'kg']], 'grill'],
  ['hrn-211', 'MAL-16', 'Wok z zelenjavo in piščancem v sojini omaki', 'mains', 1290, 'reduced', 'Hitro popečena zelenjava s piščancem, rižem in sezamom', 'Soja, sezam', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.15, 'kg'], ['raw-rice', 'Riž Arborio / Carnaroli (rižote)', 0.1, 'kg']], 'grill'],
  ['hrn-212', 'MAL-17', 'Vegi Wok s tofujem ali sezonsko zelenjavo', 'mains', 1150, 'reduced', 'Zelenjava iz woka z rezanci ali rižem', 'Soja, sezam', [], undefined, undefined, 'grill'],

  // Dodatne pice & priloge
  ['hrn-213', 'PIC-28', 'Pica Prosciutto (pelati, sir, kuhana šunka)', 'pizza', 1120, 'reduced', 'Klasična pica brez gob s kuhano šunko', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.2, 'kg'], ['raw-ham', 'Kuhana pica šunka', 0.09, 'kg']], 'grill'],
  ['hrn-214', 'PIC-29', 'Pica Salame (pikantna ali navadna suha salama)', 'pizza', 1190, 'reduced', 'Pelati, mozzarella in suha salama', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.2, 'kg'], ['raw-spicy-salami', 'Pikantna salama / kulen', 0.08, 'kg']], 'grill'],
  ['hrn-215', 'PIC-30', 'Pica Bianca (smetana, slanina, čebula, mozzarella)', 'pizza', 1290, 'reduced', 'Bela pica brez paradižnika s kislo smetano in panceto', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.2, 'kg'], ['raw-bacon', 'Prekajena slanina / panceta', 0.07, 'kg']], 'grill'],
  ['hrn-216', 'PIC-31', 'Pica Rustica (gobe, slanina, kisla smetana, česen)', 'pizza', 1340, 'reduced', 'Kmečka pica s slanino, šampinjoni, česnom in smetano', 'Gluten, mleko', ['mod-pizza-extra'], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.2, 'kg'], ['raw-mushrooms', 'Sveži šampinjoni in jurčki', 0.09, 'kg']], 'grill'],
  ['hrn-217', 'PIC-32', 'Pica Škampi & Rukola (pelati, kozice, česen, rukola)', 'pizza', 1490, 'reduced', 'Morska pica s pečenimi kozicami, česnom in svežo rukolo', 'Gluten, mleko, raki', ['mod-pizza-extra'], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.2, 'kg'], ['raw-shrimp', 'Gamberi in škampi očiščeni', 0.1, 'kg']], 'grill'],
  ['hrn-218', 'PIC-33', 'Pica Gorgonzola & Orehi (bela pica)', 'pizza', 1350, 'reduced', 'Bela pica z mozzarello, gorgonzolo, orehi in medom', 'Gluten, mleko, oreščki', [], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.2, 'kg']], 'grill'],
  ['hrn-219', 'PRL-21', 'Pečen krompir v oblicah s kislo smetano in drobnjakom', 'sides', 520, 'reduced', 'Zapečena polovica krompirja z zeliščno kislo smetano', 'Mleko', [], undefined, [['raw-potato', 'Krompir za peko, pire in blitvo', 0.28, 'kg']], 'grill'],
  ['hrn-220', 'PRL-22', 'Česnov kruhek s parmezanom (4 kosi)', 'sides', 450, 'reduced', 'Popečeni kruhki s česnovim maslom in parmezanom', 'Gluten, mleko', [], undefined, undefined, 'grill'],
  ['hrn-221', 'SOL-10', 'Krompirjeva solata s čebulo in bučnim oljem', 'sides', 450, 'reduced', 'Domača topla ali hladna krompirjeva solata', 'Brez', [], undefined, [['raw-potato', 'Krompir za peko, pire in blitvo', 0.25, 'kg']], 'cold'],
  ['hrn-222', 'SOL-11', 'Motovilec s kuhanim jajcem, fižolom in ocvirki', 'sides', 650, 'reduced', 'Sezonski motovilec z bučnim oljem in ocvirki', 'Jajce', [], undefined, [['raw-eggs', 'Sveža jajca (L razred)', 1, 'kos'], ['raw-lettuce', 'Zelena solata, rukola in zelje', 0.12, 'kg']], 'cold'],
  ['hrn-223', 'SOL-12', 'Rukola s češnjevim paradižnikom in parmezanom', 'sides', 620, 'reduced', 'Sveža rukola z lističi parmezana in balzamičnim prelivom', 'Mleko', [], undefined, [['raw-lettuce', 'Zelena solata, rukola in zelje', 0.1, 'kg'], ['raw-parmesan', 'Parmezan Grana Padano', 0.03, 'kg']], 'cold'],

  // Posamezne kepice sladoleda & dodatne sladice (desserts)
  ['hrn-224', 'SLD-01', 'Kepica sladoleda Vanilija', 'desserts', 260, 'reduced', 'Kepica kremnega vanilijevega sladoleda', 'Mleko', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-225', 'SLD-02', 'Kepica sladoleda Čokolada', 'desserts', 260, 'reduced', 'Kepica bogatega čokoladnega sladoleda', 'Mleko', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-226', 'SLD-03', 'Kepica sladoleda Jagoda', 'desserts', 260, 'reduced', 'Kepica sadnega jagodnega sladoleda', 'Mleko', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-227', 'SLD-04', 'Kepica sladoleda Stracciatella', 'desserts', 260, 'reduced', 'Mlečni sladoled s koščki temne čokolade', 'Mleko, soja', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-228', 'SLD-05', 'Kepica sladoleda Pistacija', 'desserts', 290, 'reduced', 'Obrtniški sladoled sicilijanske pistacije', 'Mleko, oreščki', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-229', 'SLD-06', 'Kepica sladoleda Mango / Limona (Sorbet)', 'desserts', 260, 'reduced', 'Osvežilni sadni sorbet brez mleka', 'Brez', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-230', 'SLA-34', 'Palačinka s skuto in rozinami (2 kom)', 'desserts', 590, 'reduced', 'Dve palačinki s sladkim skutnim nadevom', 'Gluten, mleko, jajce', [], undefined, [['raw-eggs', 'Sveža jajca (L razred)', 1, 'kos']], 'pastry'],
  ['hrn-231', 'SLA-35', 'Palačinka s pistacijevo kremo in belo čokolado (2 kom)', 'desserts', 750, 'reduced', 'Razkošni palačinki s pistacijevo kremo', 'Gluten, mleko, jajce, oreščki', [], undefined, [['raw-eggs', 'Sveža jajca (L razred)', 1, 'kos']], 'pastry'],
  ['hrn-232', 'SLA-36', 'Dunajski jabolčni štrudelj z vaniljevim sladoledom', 'desserts', 640, 'reduced', 'Topel jabolčni zavitek s kepico vanilijevega sladoleda in smetano', 'Gluten, mleko, jajce', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.08, 'l']], 'pastry'],
  ['hrn-233', 'SLA-37', 'Torta Črni gozdiček (Schwarzwald)', 'desserts', 590, 'reduced', 'Čokoladni biskvit z višnjami in stepeno smetano', 'Gluten, mleko, jajce', [], [8, 12, 2, 'kos'], undefined, 'pastry'],
  ['hrn-234', 'SLA-38', 'Topla jabolčna pita z vaniljevim sladoledom', 'desserts', 650, 'reduced', 'Krhka jabolčna pita s cimetom in kepico vanilje', 'Gluten, mleko, jajce', [], [8, 12, 2, 'kos'], undefined, 'pastry'],
  ['hrn-235', 'SLA-39', 'Sladoledna kupa Breskev Melba / Amarena', 'desserts', 760, 'reduced', 'Vaniljev sladoled s kompotsko breskvijo ali višnjami amarena', 'Mleko', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.22, 'l']], 'pastry'],
  ['hrn-236', 'SLA-40', 'Sladoledna kupa Ledena čokolada', 'desserts', 760, 'reduced', 'Čokoladni in stracciatella sladoled z vročo čokolado in smetano', 'Mleko, soja', [], undefined, [['raw-icecream-tub', 'Sladoled vanilja / čokolada / jagoda (banjice)', 0.22, 'l']], 'pastry'],
];

const EXTRA_FOOD_ITEMS: MenuItem[] = EXTRA_FOOD_TUPLES.map(buildCatalogItem);

export const HOSPITALITY_FOOD_ITEMS: MenuItem[] = [
  ...FOOD_BREAKFAST_STARTERS_ITEMS,
  ...FOOD_MAINS_AND_GRILL_ITEMS,
  ...FOOD_PIZZA_SIDES_DESSERTS_ITEMS,
  ...EXTRA_FOOD_ITEMS,
];
