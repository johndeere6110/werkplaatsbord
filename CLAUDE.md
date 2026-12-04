# Werkplaatsbord
Web-app (PWA) voor de werkplaats: storingen melden met foto per machine, en onderhoud bijhouden. Zelfde opzet als de
Perceelkaart en de Zaaihulp (johndeere6110.github.io), maar een losse app.
- index.html bevat de pagina (HTML, CSS en JS in één bestand). Geen build-stap, geen frameworks, niets van een CDN of
  Google laden: het lettertype (Barlow, OFL) staat in fonts/.
- Taal in de app: Nederlands, komma als decimaalteken, informeel en kort.
- Opslag: localStorage wordt gedeeld met de Perceelkaart en de Zaaihulp (zelfde github.io-domein). Alleen sleutels die
  met "wpb" beginnen: wpbData ({machines, meldingen, onderhoud, keuringen, meta, dirty}), wpbNaam, wpbGroep ({code, aan}),
  wpbGroepUrl, wpbLaatst, wpbFotoWacht (foto- en bestand-id's die nog naar de groep moeten), wpbGroepUitnodiging, wpbTipWeg (installatietip weggetikt), wpbApparaat (vast id a_... per apparaat), wpbLijst (machinelijst ingelezen), wpbMonteur ({code, ok, rollen}: monteurscode en laatste antwoord van het script), wpbPush
  ({aan, dringend, keuring, schatting (onderhoudsmelding met geschatte urenstand, standaard aan), dagen ("1234567", 1 = ma), week ("1"-"7", "dag" of "nee"), endpoint, vapid, t}). Verander bestaande
  sleutels niet. Foto's (1600 px, jpeg 0,8, data-URL) staan in IndexedDB: database "werkplaatsbord", store "fotos", sleutel = foto-id (f_...).
  Een storing heeft ook thumb: mini-voorbeeld (200 px) van de eerste foto, voor de lijst; alleen tonen als isBeeld().
- Records: storing {id s_..., machineId of machineVrij, tekst, prio dringend|tijd, status open|klaar, door, fotos [id],
  uren, t, tKlaar, klaarDoor, thumb, aanvul [{t, door, tekst}] (aanvullingen; het script voegt aanvul en fotos samen bij
  gelijktijdig schrijven: voegSamen_, dan g + 1, zodat er niks verloren gaat)}; machine {id, nr (machinenummer, bv. "0700"), naam, type (soort), model (merk en type), bouwjaar, chassis, info (vrije tekst), archief (ingeruild: datum of tekst; leeg = in gebruik), kenteken, cat, urenteller, km (teller in kilometers, bv. auto's: zelfde velden uren/urenT/interval.uren, alleen andere woorden en tikfoutgrenzen; isKm/eh/StandNaam), uren, urenT (tijdstip van de urenstand; leeg = afleiden uit de nieuwste beurt/storing met die stand),
  interval {uren, maanden}}; onderhoud
  {id o_... (uit Excel: ox...), machineId, t, uren, wat, door, soort (leeg = beurt, "controle", "reparatie"; reparatie telt niet
  als laatste beurt)}; keuring {id k_..., machineId, soort, tot (geldig tot), maanden, vooraf
  (dagen waarschuwen, standaard 30), notitie, hist [{t, tot, door, opm, bestanden [{id d_..., naam}]}]}; de nieuwste hist bepaalt tot. De startmachines hebben vaste id's v1..v17 (een nieuwe telefoon begint leeg; zonder groep staat er niks in, alleen een melding om de groepscode in te vullen; machinelijst en Excel pas na de eerste geslaagde sync; de allereerste sync stuurt eigen wijzigingen met g = 2; een nieuwe telefoon bij een bestaande groep (wpbLijst/wpbExcel = 0 en
  er staan al n…/ox…-records) voegt alleen toe wat ontbreekt en doet geen eenmalige aanpassingen, Excel-gegevens of -urenstanden). De machinelijst van de werkplaats (MACHINELIJST in index.html, 246 stuks; LIJST_VERVALLEN = weggehaalde nummers; LIJST_TERUG = per ongeluk weggehaald, terugzetten als dat vóór het tijdstip was; LIJST_AANVUL = lege velden aanvullen; LIJST_VERBETER = [veld, oud, nieuw] als er nog precies oud staat; LIJST_ARCHIEF = naar het archief, ook terugzetten als weggehaald vóór ARCHIEF_TERUG_TOT; daarna weggehaald = zo laten).
  Onderhoudsschema's uit Excel: excel-import.json, één keer per apparaat ingelezen (excelInlezen, wpbExcel = EXCEL_VERSIE),
  na de machinelijst; ingeruilde machines zonder nummer krijgen id x_.... Machines met archief staan alleen in het tabje Ingeruild (niet in Alles, zoeken, melden, aan de beurt, PDF, ochtendmelding
  wordt één keer per apparaat ingelezen (lijstInlezen, sleutel wpbLijst = LIJST_VERSIE): bestaande machines krijgen via
  kenteken/LIJST_KOPPEL/naam alleen nr, model, bouwjaar en lege kentekens; nieuwe krijgen id n<nr> met g = 1. Met groep pas
  na een geslaagde sync. Categorieën: CATS; UREN_CATS krijgen standaard een urenteller. Standaard interval STANDAARD_IV (500 uur / 12 maanden) voor nieuwe machines met urenteller; lijst 12 vulde het eenmalig aan waar het leeg was; lijst 13 gaf auto's zonder teller een kilometerteller. meta[id] = {s: soort, g:
  tijdstip laatste wijziging, weg: 1}. Elke wijziging gaat via wijzig(soort, obj) of verwijder(soort, id).
- Groep: groep/apps-script.gs in een eigen Google Sheet (zie groep/HANDLEIDING.md), web-app-URL in GROEP_URL_VAST in
  index.html (zolang die leeg is staat er een veld Web-app-URL in Instellingen). Per record wint de nieuwste g; bij een
  gelijke g wint de groep (als de inhoud verschilt; bv. Excel-regels met g = 1 die op een telefoon aan een andere machine hingen);
  weggehaald = rij met weg "verwijderd". Nieuwste g wint, ook bij terugzetten: met de hand "verwijderd"
  weghalen in de sheet (onEdit zet gewijzigd = nu en terug = nu in de data) zet hem terug. Herstel van 30-11: terugzetten()
  in het script (machines die versie 54-56 weer weghaalde + Kobelco-Excel + VERVANG v5/v7). Herstel van 1-12: herstel0701() (dubbele 0701: n0701
  terug met de gegevens van m_mwxttcetsv8h7, die weg, beurten van allebei naar n0701). Een regel "weghalen is
  blijvend" in de app (versie 54-56) haalde teruggezette machines weer weg; niet terugzetten zonder goed na te denken. Foto's als bestand <id>.jpg in de Drive-map "Werkplaatsbord foto's" (id in scripteigenschap FOTOMAP_ID); versturen
  als {foto: {id, data, omschrijving}}, ophalen met ?foto=<id> (data-URL terug).
  Keuringsrapporten (PDF of foto) als d_... in dezelfde IndexedDB-store en als <id>.pdf/.jpg in dezelfde Drive-map;
  versturen als {bestand: {id, data, omschrijving}}, ophalen met ?bestand=<id>. Alleen als GET bestanden: true geeft
  (ouder script: bestanden blijven in wpbFotoWacht staan). fotosOpruimen raakt alleen f_-bestanden aan.
  POST met Content-Type text/plain (geen preflight). GET geeft ook soorten (SOORTEN uit het script): soorten die het
  script niet kent (ouder script: alleen storing, machine, onderhoud) houdt de app vast tot het script is bijgewerkt.
- Pushmeldingen (Web Push, VAPID): het script ondertekent zelf (ECDSA P-256 met BigInt, k volgens RFC 6979) en stuurt een
  lege push (dus geen versleuteling). De service worker haalt de tekst op met ?berichten=<sinds>&apparaat=<id>; adres,
  code, apparaat en laatst staan in de cache "wpb-push" (sleutel "config", gezet door de app). Abonnementen in blad
  "telefoons"; POST {abonnement}, {afmelden}, {testmelding}; GET met &apparaat= geeft aangemeld (false = opnieuw
  aanvragen). Elke POST stuurt apparaat mee (geen push naar jezelf). Trigger dagelijks() via meldingenInstellen().
  Blad telefoons heeft ook week (dag 1-7 van het overzicht van alles wat te laat is, 'dag' = elke dag, leeg = maandag, 'nee' = nooit;
  berichtenVoor_ geeft van de overzichten alleen het nieuwste;
  push.week in de app; bereken_() levert weekK/weekMet/weekZonder, weekoverzicht_ maakt een bericht soort 'week' met dag;
  weekoverzichtNu() om uit te proberen), dagen, laatste push, uur en schatting (ja/nee; dagelijks() maakt bij verschil twee berichten met variant met/zonder) (tijd van de dagelijkse melding; trigger elk uur, scripteigenschap
  ELK_UUR = 1 gezet door meldingenInstellen, anders krijgt iedereen hem bij de oude 7-uur-trigger): geen push op een vrije dag; dagelijks() pusht elke telefoon die vandaag aan
  staat en nog berichten heeft van na zijn laatste push (dus ook wat er op zijn vrije dagen gebeurde).
- Rollen: scripteigenschap MONTEURSCODE (leeg = iedereen monteur). Gewone leden (isMonteur() false): geen tabblad Machines
  (knop wordt "Uren": urenDoorgeven), storingen melden, aanvullen (tekst erachter, foto's erbij), eigen storing afvinken,
  eigen storing het eerste uur aanpassen/weghalen (magStoring). Het script controleert het ook (magLid_) en geeft
  geweigerd: [ids] terug; de app zet die terug naar wat in de groep staat. GET geeft rollen en monteur.
- Uitnodiging: installeren.html?groep=<code> zet wpbGroepUitnodiging; de app pakt die op bij starten,
  visibilitychange en het storage-event. De app zelf met ?groep=<code> werkt ook.
- Urenstand is een momentopname: urenDatum(m) (urenT of afgeleid). Is die ouder dan een week, dan rekent ohStatus met een
  schatting van nu (gebruik(m): gemiddelde uren/dag uit beurten, reparaties en storingen van de laatste 2 jaar; met
  jaargetijden: de uren in dezelfde periode vorig jaar / 2 jaar terug als de metingen die dekken, urenOp). Script: schatting_ hetzelfde.
- Gebruik geen alert(), confirm() of prompt(); bevestigen met armed() (twee keer tikken) en foutteksten in het venster.
- Bij elke wijziging: verhoog VERSIE in index.html én CACHE in sw.js (werkplaatsbord-v1 -> v2), anders krijgen
  geïnstalleerde apps de update niet. Cachenamen beginnen met "werkplaatsbord-": de service worker ruimt alleen die op.
- Eén tabblad tegelijk per browser (BroadcastChannel "wpb-tab"): een zichtbaar geopend nieuw venster neemt het meteen over (het oude toont "Hier verder"); op de achtergrond geladen vraagt het eerst; het stilgezette
  tabblad (tabActief = false) slaat niets op en synct niet.
- versieCheck(): de app leest het nummer uit sw.js (werkplaatsbord-v<n>) en herlaadt zelf als dat hoger is dan VERSIE
  (bij terugkomen, elke 5 min). VERSIE en het CACHE-nummer moeten dus altijd gelijk zijn.
- Eigen app-identiteit: manifest.webmanifest met "id": "/werkplaatsbord/". Niet veranderen.
- Icoon: icon.svg is de bron (dakje met gekruiste steeksleutels); icon-192/512.png en apple-touch-icon.png (180) zijn
  daaruit gemaakt.
- Push direct naar main, zonder pull request (GitHub Pages draait vanaf main).
- Open (later bekijken, 3-12): monteurscode beter afschermen. Nu staat hij leesbaar in Instellingen (veld gMont) en gaat
  hij bij elke sync mee (GET &monteur=, POST monteur), dus zichtbaar met F12. Voorstel: per apparaat goedkeuren: code één
  keer insturen, script zet het apparaat (wpbApparaat) in een blad "monteurs" (apparaat, naam, sinds), daarna stuurt en
  bewaart de app de code niet meer; regel weghalen = weer gewoon lid; nieuwe code zetten laat goedgekeurde apparaten staan;
  bestaande monteur-apparaten bij de eerste sync vanzelf goedkeuren. Lost niet op: wie aan een goedgekeurde (werkplaats-)pc
  zit is monteur, en het apparaatnummer is met F12 na te doen. Besloten: de werkplaats-pc blijft monteur (de
  monteurs gebruiken hem veel); het doel is dat de code daar niet meer af te lezen is.
- Open (later, samen met de monteurscode doen): knop "+ Machine toevoegen" staat nu helemaal onderaan het tabblad Machines
  (in de actions-rij met "Alles als PDF", renderMachines). Monteurs willen hem bovenaan: tussen de zoekbalk (#mzoek) en
  het blok Keuringen. Alleen voor monteurs (tabblad Machines is er alleen voor hen).
- Open (deze week, 3-12): op 3-12 bleek er geen trigger te staan (Apps Script > Triggers leeg), dus dagelijks() draaide
  niet: geen ochtendmeldingen en geen overzicht, alleen dringende storingen (die gaan direct bij doPost). Oplossing:
  meldingenInstellen opnieuw uitvoeren. Twee dingen nog te doen:
  1. Waarschuwing als de ochtendcontrole stilvalt: dagelijks() zet scripteigenschap DAGELIJKS_T = nu, GET geeft die mee;
     de app toont in Instellingen (alleen monteurs) een waarschuwing als die meer dan een paar uur oud is (zonder veld =
     ouder script: niks tonen).
  2. weekoverzichtNu pusht naar iedereen met keuring = ja, ook als week = 'nee'; die krijgt dan alleen de algemene melding
     "Er is iets nieuws" (berichtenVoor_ filtert het overzicht weg). Filter in weekoverzichtNu ook op weekDag_(r) niet leeg.
- Open (wens 3-12): tijd van de ochtendmelding per kwartier (nu alleen hele uren: select #pUur in instellingen, 5:00-22:00,
  push.uur = getal, blad telefoons kolom uur, abonneer_ accepteert alleen /^\d{1,2}$/). Liever een veld om te typen
  (bv. "7:15", "715", "7.15", "7") dat bij verlaten afrondt naar het dichtstbijzijnde kwartier. Let op: de trigger draait nu
  elk uur op een minuut die Google kiest ("7:00" = ergens tussen 7 en 8); voor kwartieren everyMinutes(15) en in dagelijks()
  uur + minuut vergelijken, oude waarden (alleen uur) blijven werken, oudere app-versies sturen nog een getal. Rekenwerk
  (bereken_, GEMELD, berichten maken, weekoverzicht) één keer per dag: in de eerste run vanaf 4:00 die het vandaag nog niet
  deed (scripteigenschap met dagNr, zoals WEEK_GEMAAKT; mislukt een run, dan doet de volgende het). 4:00 = vóór de
  vroegste kiesbare tijd (5:00). Besloten (3-12): geen tweede keer om 12:00, iedereen heeft zijn melding 's ochtends, dus
  wat overdag bijkomt komt toch pas de volgende ochtend. De andere runs alleen kijken wie nu aan de beurt is en pushen.
- Open (wens 3-12): de categorierijen (.cats: #mcats in het tabblad Machines, #fcats bij melden "Welke machine?") schuiven
  alleen opzij met vegen of een muis die opzij kan; met een gewone muis kom je niet bij de rest. Besloten (3-12): één rij
  houden met pijltjes ‹ › aan de zijkant, alleen zichtbaar met een muis (@media (hover:hover) and (pointer:fine)) en
  alleen aan de kant waar nog meer staat (bijwerken bij scroll en resize); klik = scrollBy met ongeveer de breedte van de
  rij, smooth. Op de telefoon blijft vegen. (Niet gekozen: ombreken over 2 regels.)
- Open (3-12, beveiliging, klein): het script zet vrije tekst (omschrijving en van, kolom 3 en 4) met setValues in de sheet;
  begint die met = (of + - @), dan maakt Google Sheets er een formule van (bv. =IMPORTXML(...) als naam). Alleen groepsleden
  kunnen dat, risico klein. Oplossing: in doPost (en waar het script nog meer vrije tekst in een cel zet) zo'n waarde
  beginnen met een ' (zoals csvCel in de app al doet bij de CSV-export). Data in kolom 8 is JSON (begint met {), dat is goed.
- Open (3-12, backup, voorstel): nu zijn er versiegeschiedenis, prullenbak (30 dagen) en de kopie op elke telefoon (stap 4
  in syncNu zet wat in de groep ontbreekt terug). Dat dekt niet: een foute wijziging (die gaat naar iedereen), foto's en
  rapporten (alleen Drive), de hele sheet weg (script, scripteigenschappen en blad telefoons zitten eraan vast) en het
  Google-account kwijt. Besloten (4-12): in het script, in het rekenrondje van 4:00 een nieuwe spreadsheet
  "Werkplaatsbord backup <datum>" in de map "Werkplaatsbord backups" (SpreadsheetApp.create + copyTo van blad data en
  telefoons, dus zonder script-kopie); bewaren: laatste 14 dagen + de eerste van elke maand (oudere opruimen). Google Drive
  kan dat niet zelf. Geen kopie buiten Google (geen HA/NAS/Takeout, misschien later). Foto's niet apart. Tegen account
  kwijt: tweestapsverificatie staat aan op het Google-account (gedaan 4-12).
- Volgorde voor de open punten (in één sessie; script eerst, want de app leunt erop):
  1. Script, klein: formules tegenhouden (' ervoor) en weekoverzichtNu-filter (week niet 'nee').
  2. Script, ochtendcontrole: rekenwerk één keer per dag vanaf 4:00 (dagNr-eigenschap), in datzelfde rondje de backup
     (14 dagen + 1e van de maand) en DAGELIJKS_T = nu; GET geeft DAGELIJKS_T mee.
  3. Script, kwartier: meldingenInstellen -> everyMinutes(15); dagelijks() vergelijkt uur + minuut; abonneer_ accepteert
     "7:15" en nog steeds een getal (oude app-versies).
  4. App: waarschuwing in Instellingen als DAGELIJKS_T oud is; tijdveld per kwartier (typen + afronden) i.p.v. #pUur.
  5. App: pijltjes bij .cats; "+ Machine toevoegen" bovenaan het tabblad Machines.
  6. Script + app: monteurscode per apparaat goedkeuren (grootste klus, als laatste).
  Daarna: VERSIE en CACHE één keer ophogen, testen, pushen; de eigenaar plakt het script, implementeert een nieuwe versie
  en voert meldingenInstellen opnieuw uit (nieuwe trigger elk kwartier). Klare punten uit deze lijst halen.
