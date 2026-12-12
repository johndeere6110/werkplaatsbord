# Werkplaatsbord
Web-app (PWA) voor de werkplaats: storingen melden met foto per machine, en onderhoud bijhouden. Zelfde opzet als de
Perceelkaart en de Zaaihulp (johndeere6110.github.io), maar een losse app.
- index.html bevat de pagina (HTML, CSS en JS in één bestand). Geen build-stap, geen frameworks, niets van een CDN of
  Google laden: het lettertype (Barlow, OFL) staat in fonts/.
- Taal in de app: Nederlands, komma als decimaalteken, informeel en kort.
- Opslag: localStorage wordt gedeeld met de Perceelkaart en de Zaaihulp (zelfde github.io-domein). Alleen sleutels die
  met "wpb" beginnen: wpbData ({machines, meldingen, onderhoud, keuringen, meta, dirty}), wpbNaam, wpbGroep ({code, aan}),
  wpbGroepUrl, wpbLaatst, wpbFotoWacht (foto- en bestand-id's die nog naar de groep moeten), wpbGroepUitnodiging, wpbTipWeg (installatietip weggetikt), wpbApparaat (vast id a_... per apparaat; nieuwe: 16 willekeurige tekens via crypto), wpbToegang (whitelist: "wacht" of "nee" zolang het script dit apparaat weigert, "code" als de groepscode niet (meer) klopt; weg = ok), wpbLijst (machinelijst ingelezen), wpbMonteur ({code, ok, rollen, apparaatRol}: monteurscode (leeg zodra het script het apparaat heeft goedgekeurd) en laatste antwoord van het script), wpbSchatting (onderhoud rekenen met geschatte urenstand, voor app én meldingen; schattenAan(), niet gezet = push.schatting; in Instellingen onder Onderhoud, alleen monteurs), wpbPush
  ({aan, dringend, keuring, schatting (volgt wpbSchatting, gaat mee naar het script), dagen ("1234567", 1 = ma), uur (tijd ochtendmelding: heel uur als getal, anders "7:15"; tijdLees rondt af op een kwartier, 6:30-19:00), week ("1"-"7", "dag" of "nee"), endpoint, vapid, t}). Verander bestaande
  sleutels niet. Foto's (1600 px, jpeg 0,8, data-URL) staan in IndexedDB: database "werkplaatsbord", store "fotos", sleutel = foto-id (f_...).
  Een storing heeft ook thumb: mini-voorbeeld (200 px) van de eerste foto, voor de lijst; alleen tonen als isBeeld().
- Records: storing {id s_..., machineId of machineVrij, tekst, prio dringend|tijd, status open|klaar, door, fotos [id],
  uren, t, tKlaar, klaarDoor, thumb, aanvul [{t, door, tekst}] (aanvullingen; het script voegt aanvul en fotos samen bij
  gelijktijdig schrijven: voegSamen_, dan g + 1, zodat er niks verloren gaat)}; machine {id, nr (machinenummer, bv. "0700"), naam, type (soort), model (merk en type), bouwjaar, chassis, info (vrije tekst), archief (ingeruild: datum of tekst; leeg = in gebruik), kenteken, cat, urenteller, km (teller in kilometers, bv. auto's: zelfde velden uren/urenT/interval.uren, alleen andere woorden en tikfoutgrenzen; isKm/eh/StandNaam), uren, urenT (tijdstip van de urenstand; leeg = afleiden uit de nieuwste beurt/storing met die stand),
  interval {uren, maanden}, fotos [id]}; onderhoud
  {id o_... (uit Excel: ox...), machineId, t, uren, wat, door, fotos [id], soort (leeg = beurt, "controle", "reparatie"; reparatie telt niet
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
  Ordenen (ordenen_, elke nacht na de backup, scripteigenschap GEORDEND = dagNr; met de hand fotosOrdenenNu; stopt na
  ORDEN_MAX_MS en gaat de volgende run verder): bestanden in de hoofdmap waar een niet-weggehaalde regel bij hoort
  (ordenIndex_) gaan naar submap "nr naam" (of "Overig"), naam "yyyy-MM-dd soort - tekst - <id>.ext" of
  "machinefoto - <id>.jpg"; blad "fotobestanden" (id, drive-id, map; fdZet_/fdZoek_, onderste regel wint) onthoudt waar hij
  staat. Hoort een al geordend bestand in een andere map (storing achteraf gekoppeld, machine andere naam), dan verhuist
  ordenen_ hem via dat blad (lege map = opzoeken met getParents en invullen).
  Niet in scripteigenschappen: die zijn samen max. 500 kB en BERICHTEN e.d. staan er ook in (oude FD_<id>-eigenschappen
  zet ordenen_ over naar het blad). Opzoeken (zoekBestand_): hoofdmap op naam -> blad fotobestanden ->
  DriveApp.searchFiles op het id (naam moet op " <id>.jpg/.pdf" eindigen). Het id moet dus altijd achteraan in de naam blijven.
  fotosOpruimen haalt de regels van weggegooide foto's uit het blad.
  Keuringsrapporten (PDF of foto) als d_... in dezelfde IndexedDB-store en als <id>.pdf/.jpg in dezelfde Drive-map;
  versturen als {bestand: {id, data, omschrijving}}, ophalen met ?bestand=<id>. Alleen als GET bestanden: true geeft
  (ouder script: bestanden blijven in wpbFotoWacht staan). fotosOpruimen raakt alleen f_-bestanden aan en houdt de foto's van elke niet-weggehaalde regel (storing, onderhoud, machine).
  Machine van een storing achteraf kiezen: machineKoppelen (knop "Machine koppelen"/"Andere machine", als magStoring().aanpassen;
  zelfde keuzelijst als melden: machineKiezer/machineKiezerHtml/machinesOpVolgorde; bij een andere machine gaat uren eraf).
  Foto's in een venster (.gallery): strook van 240 px met het midden van de foto (object-fit: cover, img met vaste hoogte;
  height:100% liet alleen de bovenkant zien); aantikken = hele foto in #viewer.
  Foto's bij beurt/reparatie en machine: fotoVeld/fotoKiezer (max. MAXFOTO_EXTRA = 8), Drive-omschrijving via fotoOmschr. Geen video (te groot voor Apps Script/Drive).
  POST met Content-Type text/plain (geen preflight). GET geeft ook soorten (SOORTEN uit het script): soorten die het
  script niet kent (ouder script: alleen storing, machine, onderhoud) houdt de app vast tot het script is bijgewerkt.
- Pushmeldingen (Web Push, VAPID): het script ondertekent zelf (ECDSA P-256 met BigInt, k volgens RFC 6979) en stuurt een
  lege push (dus geen versleuteling). De service worker haalt de tekst op met ?berichten=<sinds>&apparaat=<id>; adres,
  code, apparaat en laatst staan in de cache "wpb-push" (sleutel "config", gezet door de app). Abonnementen in blad
  "telefoons"; POST {abonnement}, {afmelden}, {testmelding}; GET met &apparaat= geeft aangemeld (false = opnieuw
  aanvragen). Elke POST stuurt apparaat mee (geen push naar jezelf). Trigger dagelijks() via meldingenInstellen().
  meldingenUitleg() (met de hand): logt per telefoon instellingen, laatste push en welke berichten hij nog niet kreeg.
  Meldingenlog: blad "meldingenlog" (tijd, aan, wat, gelukt), nieuwste bovenaan, max. 500 (logPush_ in pushNaar_; wie(r) mag een tekst
  teruggeven met wat die telefoon krijgt, anders de tweede parameter van pushNaar_).
  Blad telefoons heeft ook soort (pc/telefoon/tablet: apparaatSoort() in de app, bij abonnement meegestuurd; push.soort anders
  meldt pushControle opnieuw aan); telNaam_ = "naam (soort)" in meldingenlog en meldingenUitleg.
  Blad telefoons heeft ook week (dag 1-7 van het overzicht van alles wat te laat is, 'dag' = elke dag, leeg = maandag, 'nee' = nooit;
  berichtenVoor_ geeft van de overzichten alleen het nieuwste;
  push.week in de app; bereken_() levert weekK/weekMet/weekZonder, weekoverzicht_ maakt een bericht soort 'week' met dag;
  weekoverzichtNu() om uit te proberen), dagen, laatste push, uur en schatting (ja/nee; dagelijks() maakt bij verschil twee berichten met variant met/zonder) (tijd van de dagelijkse melding: getal of 'H:MM' per kwartier; trigger elk kwartier (everyMinutes(15)), scripteigenschap
  ELK_UUR = 1 gezet door meldingenInstellen, anders krijgt iedereen hem bij de oude 7-uur-trigger; stille uren 19:00-6:30 (stil_, STIL_TOT/STIL_VANAF: geen push; telTijd_ trekt oude tijden binnen 6:30-19:00;
  een dringende storing in de stille uren krijgt stil: true en gaat in de eerste run vanaf 6:30 naar iedereen met dringend = ja);
  uurOk_: vanaf 7 min vóór de tijd (nooit vóór 6:30) (de run die het dichtst bij valt; Google kiest de minuut) tot 3 uur erna; zichtbaar_: ochtendberichten
  worden per telefoon pas op zijn eigen tijd zichtbaar, in berichtenVoor_ (t = dat tijdstip, voor laatst in de service worker) en pushRonde_,
  anders liet een dringende storing vóór die tijd ze al zien en kwam er op de eigen tijd niks meer): geen push op een vrije dag; dagelijks() pusht elke telefoon die vandaag aan
  staat en nog berichten heeft van na zijn laatste push (dus ook wat er op zijn vrije dagen gebeurde).
  dagelijks() zet elke run DAGELIJKS_T = nu (GET geeft dagelijks; de app waarschuwt monteurs in Instellingen als die ouder is
  dan 3 uur, controleWaarschuwing). Rekenwerk (rekenen_: bereken_, berichten, weekoverzicht) één keer per dag in de eerste run
  vanaf 4:00 (scripteigenschap BEREKEND = dagNr), daarna backup_ (BACKUP_GEMAAKT): CSV van blad data "Werkplaatsbord backup
  <datum>.csv" in de Drive-map "Werkplaatsbord backups" (BACKUPMAP_ID), bewaart 14 dagen + de 1e van elke maand; backupNu()
  om uit te proberen. Geen spreadsheet-kopie: het script heeft @OnlyCurrentDoc. Vrije tekst in een cel gaat via tekst_ (' voor = + - @).
- Rollen: scripteigenschap MONTEURSCODE (leeg = iedereen monteur). Gewone leden (isMonteur() false): geen tabblad Machines
  (knop wordt "Uren": urenDoorgeven), storingen melden, aanvullen (tekst erachter, foto's erbij), eigen storing afvinken,
  eigen storing het eerste uur aanpassen/weghalen (magStoring). Het script controleert het ook (magLid_) en geeft
  geweigerd: [ids] terug; de app zet die terug naar wat in de groep staat. GET geeft rollen, monteur en apparaatRol.
  Monteur per apparaat (monteurVan_): blad "monteurs" (apparaat, naam, sinds); een apparaat met de goede code komt erin, daarna
  stuurt en bewaart de app de code niet meer (veld gMont verdwijnt). Regel weghalen = weer gewoon lid; nieuwe code laat
  goedgekeurde apparaten staan (bekend en geaccepteerd: het apparaat-id is met F12 na te doen; de werkplaats-pc blijft monteur). "+ Machine toevoegen" (#addMach) staat bovenaan het tabblad Machines. Categorierijen (.cats)
  krijgen met een muis pijltjes ‹ › (catPijltjes, .catwrap met min-width:0, anders schuift de header-grid de pagina opzij).
- Whitelist (versie 90): blad "apparaten" (apparaat, naam, soort, toegang ja/nee/wacht, sinds, laatst gezien). toegang_ in doGet
  en doPost direct na codeOk_: elk verzoek (ook foto's en ?berichten=) moet een toegelaten apparaat-id hebben, anders
  {fout: 'wacht'} of {fout: 'geblokkeerd'}. Nieuw apparaat: "ja" zolang scripteigenschap GOEDKEUREN leeg is, anders "wacht".
  "nee" blokkeert altijd. GET geeft goedkeuren en (alleen monteurs) apparaten; POST {goedkeuren: bool} / {toegang: {id,
  toegang}} via toegangZet_ (alleen monteur, niet het eigen apparaat; aanzetten neemt telefoons/monteurs mee als ja;
  blokkeren haalt de regel uit telefoons). pushNaar_ slaat niet-toegelaten apparaten over (nietToegelaten_). App: vraag()
  stuurt altijd apparaat, naam en soort mee; bij wacht/nee alleen een melding in #view (geen onderbalk), sync elke 20 s
  (wacht) of 5 min (nee); monteurs: melding bovenin als er een wacht, en apparatenScherm (Instellingen → Apparaten beheren).
  Ook niks tonen (versie 91) als de groepscode niet meer klopt (fout 'code': wpbToegang "code", pas opnieuw proberen na een
  andere code) en zonder groep als dit apparaat al eens bijwerkte (wpbLaatst). Gegevens blijven staan (niet wissen).
  Bij code of geblokkeerd zegt pushHierAf het push-abonnement op (410 ruimt de regel op); push.aan blijft, zodat
  pushControle hem met de goede code weer aanmeldt.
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
