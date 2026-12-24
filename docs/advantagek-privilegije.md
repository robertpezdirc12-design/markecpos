# Advantagek 4.0 ↔ MarkecPOS: prvi del — uporabniki, vloge in pravice

Vir: Advantagekove navodila za blagajno za gostinstvo (Microgramm, Advantagek 4.0, obnovitev 23. 11. 2023). Besedilo je dostopno do 44. strani; strani 45–76 so posneti zasloni. Ta dokument je zasnovan na besedilu, ne na posnetih.

Status:
- **IMAMO** — MarkecPOS to zna in je to vidno v kodi.
- **DELNO** — obstaja osnova, vendar je zavarovanje ali pokritev nepolno.
- **MANJKA** — v MarkecPOSu ni ustrezne funkcije.
- **ZAVRNI** — nimam podatkov, da bi to presojal (npr. fizična oprema).

## 1. Prijava uporabnika

| Advantagek | MarkecPOS | Status |
|---|---|---|
| Prijava z geslom, iButtonom/RFID ali HRITRO prijavo | 4-znamenkata PIN koda; izbor uporabnika; zaklenjen zaslon z vnosom PIN-a | **DELNO** — PIN je v redu, geslo/iButton/RFID so fizična ali dodatna integracija |
| Hitro prijava z uporabniškim imenom (po želji z dodatnim geslom) | Modal z istim uporabniki; uporabniki v aktivnem delovnem času so na vrhu (“Hitro prijava”); še vedno je potreben PIN | **DELNO** — hitra izbira je tam, obvezna PIN verifikacija pa ni |
| Zamenjava uporabnika brez izpodbivanja celotne blagajne | “Zamenjaj uporabnika” v naslovni vrstici; zahteva PIN izbranega uporabnika; ob ponovnem vklopu strani je zaslon zaklenjen | **IMAMO** za PIN, brez ročne “zamrzni zaslon” gumbav in brez avtomatske zamrzovanja po neaktivnosti |
| Posodabljanje PIN-a/gesla po vlogi | PIN je urejan v Nastavitveh > Uporabniki; spremembe se shranijo za tega uporabnika | **IMAMO** (PIN; geslo ni) |

Dokazi:
- `src/types.ts` — `Operator.pin`, `role`, `permissions`.
- `src/components/OperatorAccessModal.tsx` — izbor uporabnika, PIN-deska, hitra prijava, napake.
- `src/App.tsx` — zaklenjen zaslon pred aplikacijo in “Zamenjaj uporabnika”.
- `src/lib/operatorAuth.ts` — preverjanje PIN-a in izbira uporabnikov v delovnem času.
- `src/components/SettingsView.tsx` — urejanje PIN-a uporabnika.

## 2. Vloge in matrika pravic

| Advantagek | MarkecPOS | Status |
|---|---|---|
| Ločene vloge in polna matrika pravic po dejanjih | Vloge `manager`, `cashier`, `server`; privzete pravice po vlogi; 12 pravic: storno, sprememba plačila, ponovni izpis, poročila, popusti, gratis/osebja, vnos cene ob prodaji, prenos naročil, združevanje, lastna poraba, reprezentanca, dobavnice | **DELNO** — matrika obstaja in je urejena, vendar jo trenutno uporabljamo za izbranega množiča dejanji, ne za vse funkcionalnosti |
| Enkratna avtorizacija vodje za občutna dejanja | `ManagerPinDialog` za storno/spremembo plačila/ponovni izpis/poročila; nove pravice za popuste, gratis, vnos cene, prenos/združevanje in nefakturirane dokumente | **DELNO** — implementirano za te dejanja; še ni za celoten katalog (npr. urejanje jedilnika, zaloge, rezervacij) |
| Prijava vodje za posebna dejanja | Vodjinski PIN 4 znamke; po uspehu se dejanje izvede z `approvedBy` | **IMAMO** za implementirane dejanja |
| Odvisnost pravic od postejših nastavitev (npr. popusti) | Pravice so neodvisne od nastavitev popustov; stroškovni/omejitveni popusti še vedno veljavajo | **DELNO** — pravica in nastavitev sta dva ločena mehanska; pri popustih je zdaj potreben bodisi `discounts` bodisi vodjinski PIN |

Dokazi:
- `src/lib/permissions.ts` — meta, privzetosti po vlogah in `getOperatorPermissions`.
- `src/components/OrdersView.tsx` — prenos/združevanje prek pravice ali vodjinskega PIN-a.
- `src/components/PaymentDialog.tsx` — interna poraba, reprezentanca in dobavnica prek pravice.
- `RegisterView`: popust na postavko zahteva `discounts` ali vodjinski PIN; gratis postavka zahteva `comps` ali vodjinski PIN.
- `src/components/SettingsView.tsx` — preklopi pravic pri urejanju uporabnika.

## 3. Pregled implementiranih poti blagajne

| Pot | Pravica | Kje je preverjeno |
|---|---|---|
| Popust na postavko | `discounts` | `RegisterView.handleSaveItemDiscount` |
| Gratis postavka / osebja | `comps` | `RegisterView.handleSaveComp` |
| Vnos cene ob prodaji | `priceOverride` | `RegisterView.handleAddItem` (`priceAtSale`) |
| Storno, dobropis, popravek računa | `storno` | `OrdersView` |
| Sprememba načina plačila na izdanem računu | `changePayment` | `OrdersView` |
| Ponovni izpis računa | `reprint` | `OrdersView` (zgodovina in odprti naročili) |
| Prenos naročila | `transferOrders` | `OrdersView` |
| Združevanje naročil | `mergeOrders` | `OrdersView` |
| Interna poraba, reprezentanca, dobavnica | `internalConsumption`, `representation`, `deliveryNotes` | `PaymentDialog` |
| Poročila | `reports` | `App` / `ReportsView` |

Vseh 12 pravic je v matriki in so trenutno povezane s prej navedenimi potmi. Še niso vezane na urejanje jedilnika/cen, zaloge, rezervacije ali morebitna ločena dejanja spremembe cene postavke; to je naslednji katalog, ne nujen za osnovno blagajno.

## 4. Kaj manjka ali bi ga bilo smiselno dodati

1. **Geslo ali druga kredenciala poleg PIN-a.** PIN je 4 znamke in ga lahko vporoča nekdo, ki ga pozna. Geslo bi dalo večjo lovljivost, a bi spremenilo uporabniški tok; priporočljivo je najprej polica PIN-a + enkratna avtorizacija.
2. **iButton/RFID/HRITRO.** To je fizična integracija (bralnik, kartice, kendži). Brez opreme je le integracijski nalog, ne funkcionalnost v tej aplikaciji.
3. **Avtomatsko zaklenjenje zaslonom in ročni “Zamrzni” gumb.** Zdaj se zaslon zaklenji ob ponovnem vklopu strani; med delovnim časom pa ostane odklenjen. Za odkupniško varnost bi bil smiselen timeout (npr. 5–10 min) in gumb v naslovni vrstici.
4. **Polna matrika za vse dejanja.** Trenutno sta pokriti storno/sprememba plačila/ponovni izpis/poročila, popusti, prenos/združevanje in nefakturirani dokumenti. Še ni vezana pravica za urejanje jedilnika/cen, zaloge/posodobitve, rezervacije ali spremembe cene postavke. To je naslednji logičen korak, ne nova aplikacija.
5. **Per-uporabniški jezik in LTR/RTL.** To zahteva i18n in osnovno preverjanje smeri besedila; trenutno je vse v slovenščini in LTR. Dodali smemo le, ko bo obstajal prevod, sicer bi bili samo “prazni” preklopi.
6. **Popoln audit/podpisni log.** `approvedBy` je shranjen pri nekaterih dejanjah; za popolno revizijo bi potrebovali skupni zapisnik (kdo, kdaj, kaj, izbrani uporabnik, rezultat) in njegovo prikazovanje.
7. **Zaščita PIN-a v pretvorbi.** V tej iteraciji ni spremenjen način shranjevanja PIN-a (obstoječe lokalno shranjevanje). Za produkcijo bi bil smiselen hashing/šifriranje oziroma upravljalnik gesel, a to je ločena varnostna naloga.

## 4. Kaj smo v tej iteraciji spremenili

- Zaklenjen zaslon pri vklopu aplikacije in zamenjava uporabnika z PIN-om.
- Hitro prijava za uporabnike v aktivnem delovnem času.
- 12 pravic z privzetimi vrednostmi po vlogah in možnostjo ročnih odstopkov.
- Enkratna avtorizacija za: popuste na postavke, gratis postavke, vnos cene ob prodaji, prenos/združevanje naročil ter interno porabo/reprezentanco/dobavnice.
- Testi za privzetosti pravic in za PIN/hitro prijava.
- Preverjanje v brskalniku: prijava Maja (1234), zamenjava z Ano (2468), ponovni vklop strani je spet zaklenjen; brez page errorjev.

## 5. Naslednji korak

Nato na blagajno/narčila: preveriti, da so pravice res enake na vseh potkih (popust, prenos, združevanje, nefakturi), in šele potem na kuhinjo/izmene/dokumente. Ni smiselo širitve matrike na vse funkcije, dokaz ne bodo preverili na istih testih.