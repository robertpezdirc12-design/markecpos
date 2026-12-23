import { MenuItem } from '../types';
import { CatalogTuple, buildCatalogItem } from './catalogHelpers';

const EGGS = 'Sveža jajca (L razred)';
const TOAST = 'Toast kruh (rezine)';
const HAM = 'Kuhana pica šunka';
const CHEESE = 'Sir Edamec / Gauda (bloki & ribani)';
const BACON = 'Prekajena slanina / panceta';
const PROSCIUTTO = 'Kraški in dalmatinski pršut';
const CALAMARI = 'Jadranski in patagonski lignji';
const BEEF_STEAK = 'Goveji zrezki (Ribeye / Ramstek / Pljučna)';
const SAUSAGE = 'Kranjske klobase in žar klobase';

const BREAKFAST_AND_STARTERS_TUPLES: CatalogTuple[] = [
  // ==================== ZAJTRKI, SENDVIČI & BUREK (breakfast) ====================
  ['hrn-001', 'ZAJ-07', 'Dvojni tost s šunko in sirom', 'breakfast', 580, 'reduced', 'Dva hrustljavo zapečena tosta s šunko in sirom', 'Gluten, mleko', [], undefined, [['raw-toast', TOAST, 4, 'kos'], ['raw-ham', HAM, 0.08, 'kg'], ['raw-cheese-edam', CHEESE, 0.08, 'kg']], 'grill'],
  ['hrn-002', 'ZAJ-08', 'Tost s pršutom in mocarelo', 'breakfast', 560, 'reduced', 'Zapečen toast s kraškim pršutom, mocarelo in rukolo', 'Gluten, mleko', [], undefined, [['raw-toast', TOAST, 2, 'kos'], ['raw-prosciutto', PROSCIUTTO, 0.05, 'kg']], 'grill'],
  ['hrn-003', 'ZAJ-09', 'Tost s tunino in koruzo', 'breakfast', 520, 'reduced', 'Topel toast s tuno, sirom in sladko koruzo', 'Gluten, mleko, ribe', [], undefined, [['raw-toast', TOAST, 2, 'kos'], ['raw-tuna', 'Tuna v oljčnem olju (gostinska)', 0.07, 'kg']], 'grill'],
  ['hrn-004', 'ZAJ-10', 'Sirni tost (vegetarijanski)', 'breakfast', 420, 'reduced', 'Hrustljavi toast z dvojnim sirom edamcem in origanom', 'Gluten, mleko', [], undefined, [['raw-toast', TOAST, 2, 'kos'], ['raw-cheese-edam', CHEESE, 0.08, 'kg']], 'grill'],
  ['hrn-005', 'ZAJ-11', 'Ham & Eggs (3 jajca s šunko)', 'breakfast', 690, 'reduced', 'Tri jajca na oko z opečeno kuhano šunko in kruhom', 'Jajce, gluten', ['mod-add-ons'], undefined, [['raw-eggs', EGGS, 3, 'kos'], ['raw-ham', HAM, 0.08, 'kg']], 'grill'],
  ['hrn-006', 'ZAJ-12', 'Bacon & Eggs (3 jajca s slanino)', 'breakfast', 720, 'reduced', 'Tri jajca na oko s hrustljavo pečeno slanino in kruhom', 'Jajce, gluten', ['mod-add-ons'], undefined, [['raw-eggs', EGGS, 3, 'kos'], ['raw-bacon', BACON, 0.08, 'kg']], 'grill'],
  ['hrn-007', 'ZAJ-13', 'Umešana jajca z drobnjakom in maslom', 'breakfast', 590, 'reduced', 'Kremna umešana jajca na maslu s popečenim kruhom', 'Jajce, mleko, gluten', ['mod-add-ons'], undefined, [['raw-eggs', EGGS, 3, 'kos'], ['raw-butter', 'Maslo (kuhinja)', 0.03, 'kg']], 'grill'],
  ['hrn-008', 'ZAJ-14', 'Poširana jajca Benedict z avokadom', 'breakfast', 950, 'reduced', 'Dve poširani jajci na briošu z avokadom in holandsko omako', 'Jajce, mleko, gluten', [], undefined, [['raw-eggs', EGGS, 2, 'kos']], 'grill'],
  ['hrn-009', 'ZAJ-15', 'Šakšuka (jajca v paradižnikovi omaki)', 'breakfast', 890, 'reduced', 'Pečena jajca v začinjeni paradižnikovi omaki s feto in kruhom', 'Jajce, mleko, gluten', [], undefined, [['raw-eggs', EGGS, 2, 'kos'], ['raw-pelati', 'Paradižnikovi pelati San Marzano', 0.2, 'kg']], 'grill'],
  ['hrn-010', 'ZAJ-16', 'Omleta s sirom (3 jajca)', 'breakfast', 640, 'reduced', 'Klasična omleta s topljenim sirom in svežo solatko', 'Jajce, mleko', [], undefined, [['raw-eggs', EGGS, 3, 'kos'], ['raw-cheese-edam', CHEESE, 0.06, 'kg']], 'grill'],
  ['hrn-011', 'ZAJ-17', 'Omleta z zelenjavo in feto', 'breakfast', 740, 'reduced', 'Omleta s papriko, bučkami, šampinjoni in feta sirom', 'Jajce, mleko', [], undefined, [['raw-eggs', EGGS, 3, 'kos'], ['raw-feta', 'Feta / Šopski beli sir', 0.06, 'kg']], 'grill'],
  ['hrn-012', 'ZAJ-18', 'Angleški zajtrk (English Breakfast)', 'breakfast', 1090, 'reduced', 'Dve jajci, slanina, žar klobasica, fižol, šampinjoni, paradižnik, toast', 'Jajce, gluten', [], undefined, [['raw-eggs', EGGS, 2, 'kos'], ['raw-bacon', BACON, 0.07, 'kg'], ['raw-sausage', SAUSAGE, 0.1, 'kg']], 'grill'],
  ['hrn-013', 'ZAJ-19', 'Dunajski zajtrk (kava + rogljiček + marmelada + maslo)', 'breakfast', 690, 'reduced', 'Klasik zajtrk z maslom, marmelado in svežim pecivom', 'Gluten, mleko, jajce', [], undefined, undefined, 'pastry'],
  ['hrn-014', 'ZAJ-20', 'Kmečki zajtrk (jajca, ocvirki, klobasa, kruh)', 'breakfast', 990, 'reduced', 'Obilen domači zajtrk z jajci, prekajeno klobaso in domačim kruhom', 'Jajce, gluten', [], undefined, [['raw-eggs', EGGS, 3, 'kos'], ['raw-sausage', SAUSAGE, 0.12, 'kg']], 'grill'],
  ['hrn-015', 'ZAJ-21', 'Rogljiček z marelično marmelado', 'breakfast', 270, 'reduced', 'Masleni rogljiček polnjen z marelično marmelado', 'Gluten, mleko, jajce', [], [16, 24, 4, 'kos'], undefined, 'pastry'],
  ['hrn-016', 'ZAJ-22', 'Rogljiček s šunko in sirom', 'breakfast', 320, 'reduced', 'Slani rogljiček s kuhano šunko in sirom', 'Gluten, mleko, jajce', [], [14, 24, 4, 'kos'], undefined, 'pastry'],
  ['hrn-017', 'ZAJ-23', 'Pistacijev rogljiček (Croissant Pistacchio)', 'breakfast', 360, 'reduced', 'Listnati rogljiček s bogato pistacijevo kremo', 'Gluten, mleko, jajce, oreščki', [], [12, 20, 4, 'kos'], undefined, 'pastry'],
  ['hrn-018', 'ZAJ-24', 'Mesni burek (porcija / četrtina)', 'breakfast', 380, 'reduced', 'Hrustljavi pečeni burek z začinjenim govejim mesom', 'Gluten', [], [12, 20, 4, 'kos'], undefined, 'pastry'],
  ['hrn-019', 'ZAJ-25', 'Sirov burek', 'breakfast', 360, 'reduced', 'Tradicionalni burek s skuto in sirom', 'Gluten, mleko', [], [12, 20, 4, 'kos'], undefined, 'pastry'],
  ['hrn-020', 'ZAJ-26', 'Pica burek / Špinačni burek', 'breakfast', 380, 'reduced', 'Pečeni burek s pica nadevom ali špinačo in skuto', 'Gluten, mleko', [], [10, 16, 3, 'kos'], undefined, 'pastry'],
  ['hrn-021', 'ZAJ-27', 'Sendvič s pršutom, sirom in olivami (lepinja)', 'breakfast', 650, 'reduced', 'Bogato obložen sendvič v sveži lepinji ali štručki', 'Gluten, mleko', [], undefined, [['raw-lepinja', 'Lepinje za žar', 1, 'kos'], ['raw-prosciutto', PROSCIUTTO, 0.06, 'kg']], 'cold'],
  ['hrn-022', 'ZAJ-28', 'Sendvič s pohanim piščancem (Crispy Chicken)', 'breakfast', 790, 'reduced', 'Ocvrti piščančji file v bombetki s solato, paradižnikom in tatarsko', 'Gluten, jajce, mleko', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.14, 'kg'], ['raw-bread-bun', 'Brioš bombetke za burgerje', 1, 'kos']], 'fry'],
  ['hrn-023', 'ZAJ-29', 'Sendvič s tuno, jajcem in kaprami', 'breakfast', 640, 'reduced', 'Hladen sendvič s tuninim namazom, jajcem in zeleno solato', 'Gluten, ribe, jajce', [], undefined, [['raw-tuna', 'Tuna v oljčnem olju (gostinska)', 0.08, 'kg']], 'cold'],
  ['hrn-024', 'ZAJ-30', 'Tortilja wrap s piščancem na žaru', 'breakfast', 780, 'reduced', 'Topla tortilja s piščančjimi trakci, koruzo, solato in jogurtovo omako', 'Gluten, mleko', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.14, 'kg']], 'grill'],
  ['hrn-025', 'ZAJ-31', 'Vegi tortilja wrap s feta sirom in zelenjavo', 'breakfast', 720, 'reduced', 'Tortilja s popečeno zelenjavo, feto in humusom', 'Gluten, mleko, sezam', [], undefined, undefined, 'grill'],
  ['hrn-026', 'ZAJ-32', 'Ovsena kaša s svežim sadjem, medom in oreščki', 'breakfast', 620, 'reduced', 'Topla ovsena kaša z banano, jagodičevjem in medom', 'Gluten, mleko, oreščki', [], undefined, undefined, 'cold'],
  ['hrn-027', 'ZAJ-33', 'Grški jogurt z granolo in medom', 'breakfast', 580, 'reduced', 'Kremni grški jogurt s hrustljavo granolo in sadjem', 'Mleko, oreščki, gluten', [], undefined, undefined, 'cold'],
  ['hrn-028', 'ZAJ-34', 'Avokadov toast s poširanim jajcem in semeni', 'breakfast', 850, 'reduced', 'Popečen kruh z drožmi, pretlačen avokado, poširano jajce, čili', 'Gluten, jajce, sezam', [], undefined, [['raw-eggs', EGGS, 1, 'kos']], 'cold'],
  ['hrn-029', 'ZAJ-35', 'Ameriške palačinke z javorjevim sirupom in borovnicami', 'breakfast', 690, 'reduced', 'Tri puhaste palačinke s sadjem in sirupom', 'Gluten, mleko, jajce', [], undefined, [['raw-eggs', EGGS, 2, 'kos']], 'pastry'],
  ['hrn-030', 'ZAJ-36', 'Hrenovki v testu / Hrenovki s senfom in žemljo', 'breakfast', 490, 'reduced', 'Parjeni hrenovki z gorčico, kečapom in svežo žemljo', 'Gluten, gorčica', [], undefined, undefined, 'grill'],

  // ==================== JUHE & ENOLONČNICE (starters) ====================
  ['hrn-031', 'JUH-01', 'Paradižnikova kremna juha s krutoni', 'starters', 490, 'reduced', 'Žametna juha iz pelatov z baziliko in kruhovimi kockami', 'Gluten, mleko', [], undefined, [['raw-pelati', 'Paradižnikovi pelati San Marzano', 0.25, 'kg']], 'grill'],
  ['hrn-032', 'JUH-02', 'Česnova juha z opečenim kruhom in sirom', 'starters', 520, 'reduced', 'Krepka česnova juha s topljenim sirom in krutoni', 'Gluten, mleko', [], undefined, undefined, 'grill'],
  ['hrn-033', 'JUH-03', 'Riblja juha (Dalmatinska ribja juha z rižem)', 'starters', 650, 'reduced', 'Bistra jadranska ribja juha z rižem in peteršiljem', 'Ribe, zelena', [], undefined, [['raw-whitefish', 'Orada in brancin (sveža riba)', 0.12, 'kg']], 'grill'],
  ['hrn-034', 'JUH-04', 'Dnevna zelenjavna juha (Mineštra)', 'starters', 480, 'reduced', 'Domača zelenjavna mineštra s testeninami', 'Gluten, zelena', [], undefined, undefined, 'grill'],
  ['hrn-035', 'JUH-05', 'Jota s klobaso ali prekajenim mesom', 'starters', 890, 'reduced', 'Tradicionalna primorska jota iz kislega zelja, fižola in krompirja', 'Brez', [], undefined, [['raw-sausage', SAUSAGE, 0.12, 'kg'], ['raw-potato', 'Krompir za peko, pire in blitvo', 0.15, 'kg']], 'grill'],
  ['hrn-036', 'JUH-06', 'Ričet s prekajenimi rebri', 'starters', 890, 'reduced', 'Klasični ješprenj z zelenjavo in prekajeno svinjino', 'Gluten', [], undefined, [['raw-pork', 'Svinjsko meso (kare, vratovina, rebrca)', 0.12, 'kg']], 'grill'],
  ['hrn-037', 'JUH-07', 'Vampi po tržaško (skodelica)', 'starters', 850, 'reduced', 'Počasi dušeni goveji vampi s slanino in parmezanom', 'Mleko', [], undefined, undefined, 'grill'],
  ['hrn-038', 'JUH-08', 'Čili con carne (skodelica s kruhom)', 'starters', 920, 'reduced', 'Pikantna mesna enolončnica z rdečim fižolom in koruzo', 'Gluten', [], undefined, [['raw-beef-minced', 'Goveji burger polpeti / mleto meso', 0.18, 'kg']], 'grill'],

  // ==================== HLADNE & TOPLE PREDJEDI, PRIGRIZKI (starters) ====================
  ['hrn-039', 'PRJ-11', 'Kraški pršut z olivami in sirom (100 g)', 'starters', 1190, 'reduced', 'Tanko rezan kraški pršut s tolminskim sirom in olivami', 'Mleko', [], undefined, [['raw-prosciutto', PROSCIUTTO, 0.1, 'kg']], 'cold'],
  ['hrn-040', 'PRJ-12', 'Paški sir / Zorjeni sir z orehi in medom', 'starters', 1090, 'reduced', 'Izbor dalmatinskih ali slovenskih sirov s suhim sadjem', 'Mleko, oreščki', [], undefined, undefined, 'cold'],
  ['hrn-041', 'PRJ-13', 'Narezek za 2 osebi (Dalmatinski / Štajerski)', 'starters', 2450, 'reduced', 'Pršut, kulen, domača salama, siri, zaseka, olive in kruh', 'Gluten, mleko', [], undefined, [['raw-prosciutto', PROSCIUTTO, 0.12, 'kg'], ['raw-spicy-salami', 'Pikantna salama / kulen', 0.1, 'kg']], 'cold'],
  ['hrn-042', 'PRJ-14', 'Goveji carpaccio z rukolo in parmezanom', 'starters', 1350, 'reduced', 'Tanko rezana goveja pljučna, rukola, Grana Padano, oljčno olje', 'Mleko', [], undefined, [['raw-beef-steak', BEEF_STEAK, 0.12, 'kg'], ['raw-parmesan', 'Parmezan Grana Padano', 0.03, 'kg']], 'cold'],
  ['hrn-043', 'PRJ-15', 'Solata hobotnice (Hobotnica na salatu HR)', 'starters', 1490, 'reduced', 'Dalmatinska solata kuhane hobotnice s krompirjem, kaprami in oljčnim oljem', 'Mehkužci', [], undefined, undefined, 'cold'],
  ['hrn-044', 'PRJ-16', 'Slani inčuni s kaprami in maslom', 'starters', 890, 'reduced', 'Marinirani jadranski inčuni s popečenim kruhom in maslom', 'Ribe, mleko, gluten', [], undefined, undefined, 'cold'],
  ['hrn-045', 'PRJ-17', 'Bakalar na belo s popečenim kruhom (HR)', 'starters', 990, 'reduced', 'Tradicionalni istrsko-dalmatinski namaz iz polenovke', 'Ribe, gluten', [], undefined, undefined, 'cold'],
  ['hrn-046', 'PRJ-18', 'Caprese solata (Mozzarella, paradižnik, bazilika)', 'starters', 890, 'reduced', 'Sveža mozzarella z zrelim paradižnikom in bazilikinim pestom', 'Mleko', [], undefined, [['raw-mozzarella', 'Mozzarella Fior di Latte', 0.125, 'kg'], ['raw-tomato-fresh', 'Sveži paradižnik, kumare in paprika', 0.18, 'kg']], 'cold'],
  ['hrn-047', 'PRJ-19', 'Bruskete s paradižnikom in baziliko (4 kom)', 'starters', 650, 'reduced', 'Popečen kruh s česnom, svežim paradižnikom in oljčnim oljem', 'Gluten', [], undefined, [['raw-tomato-fresh', 'Sveži paradižnik, kumare in paprika', 0.12, 'kg']], 'cold'],
  ['hrn-048', 'PRJ-20', 'Česnov kruh iz peči (s sirom ali brez)', 'starters', 550, 'reduced', 'Hrustljavo pečeno testo s česnovim maslom in zelišči', 'Gluten, mleko', [], undefined, [['raw-flour', 'Moka za pico Tipo 00', 0.18, 'kg']], 'grill'],
  ['hrn-049', 'PRJ-21', 'Polnjeni šampinjoni s sirom in pršutom', 'starters', 890, 'reduced', 'Pečeni šampinjoni polnjeni s sirom, pršutom in zelišči', 'Mleko', [], undefined, [['raw-mushrooms', 'Sveži šampinjoni in jurčki', 0.2, 'kg']], 'grill'],
  ['hrn-050', 'PRJ-22', 'Pohani šampinjoni s tatarsko omako', 'starters', 850, 'reduced', 'Hrustljavo ocvrti šampinjoni z domačo tatarsko omako', 'Gluten, jajce, mleko', [], undefined, [['raw-mushrooms', 'Sveži šampinjoni in jurčki', 0.2, 'kg'], ['raw-breadcrumbs', 'Krušne drobtine za paniranje', 0.06, 'kg']], 'fry'],
  ['hrn-051', 'PRJ-23', 'Mozzarella palčke (6 kom) s sladko čili omako', 'starters', 750, 'reduced', 'Ocvrte palčke mozzarelle v zeliščni skorjici', 'Gluten, mleko, jajce', [], undefined, [['raw-mozzarella', 'Mozzarella Fior di Latte', 0.14, 'kg']], 'fry'],
  ['hrn-052', 'PRJ-24', 'Čebulni obročki (Onion Rings) z omako', 'starters', 590, 'reduced', 'Hrustljavo ocvrti čebulni obročki v pivskem testu', 'Gluten', [], undefined, undefined, 'fry'],
  ['hrn-053', 'PRJ-25', 'Piščančje perutničke (BBQ / Pikantne 8 kom)', 'starters', 990, 'reduced', 'Sočne pečene perutničke v BBQ ali pikantni glazuri', 'Zelena, gorčica', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.35, 'kg']], 'fry'],
  ['hrn-054', 'PRJ-26', 'Ocvrti piščančji trakci (Chicken Fingers) s pomfrijem', 'starters', 990, 'reduced', 'Hrustljavi piščančji medaljončki z medeno gorčično omako', 'Gluten, jajce, gorčica', [], undefined, [['raw-chicken', 'Piščančji file sveži', 0.2, 'kg'], ['raw-fries', 'Krompirček za cvrtje (zamrznjen)', 0.15, 'kg']], 'fry'],
  ['hrn-055', 'PRJ-27', 'Nachos s sirom, jalapenos in salse (za delitev)', 'starters', 890, 'reduced', 'Koruzni čips zapečen s cheddar sirom, kislo smetano in salso', 'Mleko', [], undefined, undefined, 'grill'],
  ['hrn-056', 'PRJ-28', 'Dagnje na buzaro (rdeča ali bela, 500 g)', 'starters', 1390, 'reduced', 'Sveže školjke klapavice v česnovi in vinski omaki s kruhom', 'Mehkužci, gluten, sulfiti', [], undefined, undefined, 'grill'],
  ['hrn-057', 'PRJ-29', 'Škampi na buzaro (300 g)', 'starters', 2290, 'reduced', 'Jadranski škampi v paradižnikovi vinski buzari', 'Raki, gluten, sulfiti', [], undefined, [['raw-shrimp', 'Gamberi in škampi očiščeni', 0.3, 'kg']], 'grill'],
  ['hrn-058', 'PRJ-30', 'Kalamari polnjeni s pršutom in sirom (na žaru)', 'starters', 1690, 'reduced', 'Jadranski lignji polnjeni s pršutom in sirom s krompirjem z blitvo', 'Mehkužci, mleko', [], undefined, [['raw-calamari', CALAMARI, 0.28, 'kg'], ['raw-prosciutto', PROSCIUTTO, 0.04, 'kg']], 'grill'],
  ['hrn-059', 'PRJ-31', 'Pečeni štruklji s sirom (Zagorski štrukli HR)', 'starters', 890, 'reduced', 'Tradicionalni zapečeni skutini štruklji s smetano', 'Gluten, mleko, jajce', [], undefined, [['raw-cooking-cream', 'Smetana za kuhanje', 0.12, 'l']], 'grill'],
  ['hrn-060', 'PRJ-32', 'Ajdovi štruklji z orehi ali skuto (slana priloga/predjed)', 'starters', 790, 'reduced', 'Kuhani slovenski štruklji z drobtinami na maslu', 'Gluten, mleko, jajce', [], undefined, [['raw-butter', 'Maslo (kuhinja)', 0.03, 'kg']], 'grill'],
  ['hrn-061', 'PRJ-33', 'Kranjska klobasa (pol para) z žemljo', 'starters', 550, 'reduced', 'Manjša porcija kranjske klobase za malico', 'Gluten, gorčica', [], undefined, [['raw-sausage', SAUSAGE, 0.12, 'kg']], 'grill'],
  ['hrn-062', 'PRJ-34', 'Žar sir na žaru (Škripavac / Halloumi)', 'starters', 890, 'reduced', 'Pečen sir na žaru na rukoli s češnjevim paradižnikom', 'Mleko', [], undefined, undefined, 'grill'],
  ['hrn-063', 'PRJ-35', 'Pečena paprika s česnom in feta sirom', 'starters', 690, 'reduced', 'Olupjena pečena paprika v česnovem prelivu z belim sirom', 'Mleko', [], undefined, [['raw-feta', 'Feta / Šopski beli sir', 0.06, 'kg']], 'cold'],
  ['hrn-064', 'PRJ-36', 'Urnebes in kajmak z lepinjo', 'starters', 650, 'reduced', 'Pikantni sirni namaz, mladi kajmak in topla lepinja', 'Mleko, gluten', [], undefined, [['raw-kajmak', 'Mladi kajmak', 0.08, 'kg'], ['raw-lepinja', 'Lepinje za žar', 1, 'kos']], 'cold'],
  ['hrn-065', 'PRJ-37', 'Tatarski biftek (polovična porcija 100 g)', 'starters', 1190, 'reduced', 'Sveže pripravljen tatarski biftek z maslom in 4 toasti', 'Jajce, gluten, mleko, gorčica', ['mod-spice'], undefined, [['raw-beef-steak', BEEF_STEAK, 0.11, 'kg'], ['raw-toast', TOAST, 4, 'kos']], 'cold'],
  ['hrn-066', 'PRJ-38', 'Ocvrta bučka ali cvetača s tatarsko omako', 'starters', 750, 'reduced', 'Hrustljavo panirane bučke z domačo tatarsko omako', 'Gluten, jajce, mleko', [], undefined, undefined, 'fry'],
  ['hrn-067', 'PRJ-39', 'Krožnik za delitev (Snack Box za družbo)', 'starters', 1890, 'reduced', 'Čebulni obročki, mozzarella palčke, piščančji trakci, pomfri, 3 omake', 'Gluten, mleko, jajce', [], undefined, [['raw-fries', 'Krompirček za cvrtje (zamrznjen)', 0.25, 'kg'], ['raw-chicken', 'Piščančji file sveži', 0.2, 'kg']], 'fry'],
  ['hrn-068', 'PRJ-40', 'Ocvrt camembert z brusnično marmelado', 'starters', 920, 'reduced', 'Paniran sir camembert na rukoli z brusnicami', 'Gluten, mleko, jajce', [], undefined, undefined, 'fry'],
];

export const FOOD_BREAKFAST_STARTERS_ITEMS: MenuItem[] =
  BREAKFAST_AND_STARTERS_TUPLES.map(buildCatalogItem);
