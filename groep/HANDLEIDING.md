# Groep instellen (Google Sheet)

Met de groep ziet iedereen in de werkplaats dezelfde storingen, machines en onderhoud, met de foto's erbij.
Alles komt in één Google Sheet, de foto's in een map in Google Drive. De app stuurt en haalt op via een klein script
in die sheet. Gebruik een **apart Google-account** voor de groep: het script kan bij de Drive van dat account.
Eenmalig instellen, daarna gaat het vanzelf. Dit is een eigen groep, los van de Perceelkaart en de Zaaihulp.

## 1. Sheet maken
1. Log in bij Google met het aparte account voor de werkplaats (niet je eigen account). Zet bij dat account een
   herstel-telefoonnummer en herstel-e-mail, en tweestapsverificatie.
2. Ga naar [sheets.new](https://sheets.new). Geef de sheet een naam, bv. **Werkplaatsbord groep**.

## 2. Script erin zetten
1. In de sheet: **Uitbreidingen → Apps Script** (in sommige versies heet het menu **Extensies**).
2. Haal de voorbeeldtekst weg en plak de inhoud van [`apps-script.gs`](apps-script.gs). Klik op opslaan (schijfje).
3. Links: **Projectinstellingen** (tandwiel) → onderaan **Scripteigenschappen** → **Scripteigenschap toevoegen**:
   - Eigenschap: `GROEPSCODE`
   - Waarde: een code die je zelf verzint, bv. `werkplaats-2026-sleutel`. Niet te kort: wie de code kent, kan alles
     lezen en aanpassen. Gebruik een andere code dan bij de Perceelkaart.

## 3. Publiceren als web-app
1. Rechtsboven **Implementeren → Nieuwe implementatie**.
2. Type (tandwiel): **Web-app**.
3. Uitvoeren als: **Ik**. Wie heeft toegang: **Iedereen**.
4. **Implementeren**. Google vraagt toestemming: kies je account → *Geavanceerd* → *Ga naar … (onveilig)* → *Toestaan*.
   (Google waarschuwt omdat het een eigen script is. Het vraagt om de sheet en om Google Drive: daar zet het script
   de foto's in de map **Werkplaatsbord foto's**.)
5. Kopieer de **URL van de web-app** (eindigt op `/exec`).
   - Stuur hem naar de ontwikkelaar: die zet hem vast in de app, daarna hoeft niemand er meer iets mee.
   - Wil je meteen testen: in de app, tandwiel rechtsboven → **Web-app-URL** plakken. Dat veld verdwijnt zodra de URL
     vast in de app staat.

## 4. Meedoen
- In de app: tandwiel rechtsboven (bij je naam) → vinkje **Meedoen met de groep**, groepscode invullen, **Opslaan**.
- Of: iemand die al in de groep zit tikt bij Instellingen op **Link met groep** en stuurt die (bv. via WhatsApp).
  Wie die link opent, installeert de app en doet meteen mee; de app vraagt alleen nog de naam.
- De eerste telefoon die meedoet zet de machinelijst in de sheet. Storingen die je al op je telefoon had, gaan mee.

## Hoe het samenvoegen werkt
- Per storing, machine en onderhoudsbeurt: de nieuwste wijziging wint.
- Haalt iemand iets weg, dan verdwijnt het bij iedereen.
- De app werkt vanzelf bij als je hem opent of terughaalt van de achtergrond, elke 2 minuten zolang hij openstaat,
  en een paar seconden na een wijziging. Zonder bereik bewaart de telefoon het en stuurt hij het later.
- Foto's worden verkleind tot 1600 pixels (zo'n 300–500 kB, scherp genoeg voor een typeplaatje) en komen als losse
  bestanden in de map **Werkplaatsbord foto's** in Drive (naam = foto-id, met in de beschrijving de machine en de
  storing). Een telefoon haalt een grote foto pas op als iemand de storing opent, en bewaart hem daarna zelf.
  In de lijst staat een mini-voorbeeld dat in de storing zelf zit. 15 GB is ruim voor tienduizenden foto's.
- **Mappen per machine** (vanaf app-versie 82): elke nacht zet het script de nieuwe foto's en keuringsrapporten uit
  de hoofdmap in een submap per machine, bv. **Werkplaatsbord foto's / 0705 Valtra N154**, met een leesbare naam:
  `2026-12-07 storing - lekt olie links achter - f_abc123.jpg`, `2026-12-07 reparatie - koppeling vervangen - f_….jpg`,
  `2026-12-07 keuring APK - APK rapport - d_….pdf` of `machinefoto - f_….jpg`. Storingen zonder machine uit de lijst
  gaan naar **Overig**. Wat net binnenkomt staat tot de volgende nacht in de hoofdmap; foto's waar (nog) geen storing,
  beurt of machine bij hoort blijven daar ook staan. Meteen ordenen: functie **fotosOrdenenNu** uitvoeren (staat er
  "Nog niet alles", dan nog een keer). Zoeken in Drive op machinenummer of een woord uit de storing werkt ook.
  - **Laat het stukje `f_…`/`d_…` aan het eind van de naam staan.** Daaraan vindt de app de foto terug. Verder mag je
    bestanden gerust hernoemen of naar een andere map slepen (binnen deze Drive), de app vindt ze dan nog steeds.
  - Heet een machine later anders, dan blijven de oude foto's in de map met de oude naam; nieuwe komen in de nieuwe map.
  - Het blad **fotobestanden** in de sheet onthoudt per foto waar hij in Drive staat (vanaf app-versie 83). Niet
    aanpassen of weghalen; raakt het toch kwijt, dan zoekt het script de foto's op naam in Drive en vult het weer aan.

## Beheer
- Blad **data**: één regel per storing, machine of onderhoudsbeurt. Kolom *omschrijving* is leesbaar, kolom *data*
  is voor de app, kolom *van* is wie het laatst iets aanpaste.
- Blad **open storingen**: overzicht om te lezen (machine, storing, hoe dringend, wie, wanneer). Wordt na elke keer
  bijwerken opnieuw gemaakt. Meteen zien: in de Apps Script-editor de functie `overzichtNu` kiezen en *Uitvoeren*.
- **Iets bij iedereen weghalen:** zet in kolom **weg** bijvoorbeeld `ja`. Bij het volgende bijwerken is het bij
  iedereen weg. Terugzetten: kolom *weg* weer leegmaken (het script zet er dan een terug-stempel bij, zodat ook een
  telefoon die het weghalen nog onthoudt hem terugneemt).
- **Regels met `verwijderd` nooit uit de sheet halen** (geen *Rij verwijderen*). Zo'n regel is het geheugen dat iets weg
  is. Haal je hem weg, dan zet een nieuwe telefoon (of een telefoon die lang uit stond) hem gewoon weer terug: die leest
  de machinelijst en de Excel-schema's zelf in en ziet dan niet meer dat dat ding ooit is weggehaald.
- **Foto's opruimen:** in de Apps Script-editor de functie `fotosOpruimen` kiezen en *Uitvoeren*. Dat zet foto's van
  verwijderde storingen, beurten/reparaties en machines in de prullenbak van Drive. Afgevinkte storingen houden hun
  foto's. **Eerst het nieuwe script plakken:** het oude kijkt alleen naar storingen en zou foto's van beurten en machines weggooien.
- **Meldingenlog:** het blad *meldingenlog* laat zien welke pushmelding het script wanneer naar wie stuurde, en of
  Google/Apple hem aannam (*gelukt*). Nieuwste bovenaan, de laatste 500. Staat hij er op tijd met *ja* en kwam hij later
  binnen, dan hield de telefoon hem vast (energiebesparing, focus).
- **Zelf ook bij de sheet kunnen:** deel de sheet (knop **Delen** rechtsboven) met je eigen Google-account als
  **Bewerker**. Dan kun je er altijd bij, ook zonder het wachtwoord van het groepsaccount.
- **Script aangepast?** Plak de nieuwe [`apps-script.gs`](apps-script.gs) over de oude heen en sla op. Daarna
  Implementeren → *Implementaties beheren* → potloodje → Versie: *Nieuwe versie* → Implementeren. Zo blijft de URL
  hetzelfde. (Alleen opslaan is niet genoeg: de app praat met de geïmplementeerde versie.)
- **Pushmeldingen aanzetten** (vanaf app-versie 16), één keer:
  1. Plak de nieuwe `apps-script.gs` en sla op.
  2. Kies bovenin de functie **meldingenInstellen** en klik op **Uitvoeren**. Google vraagt opnieuw toestemming (nu ook
     voor "verbinding maken met een externe service": dat is het versturen van de meldingen, en voor triggers). Dit zet
     de ochtendcontrole aan (elke dag tussen 7 en 8 uur) en maakt het sleutelpaar voor de meldingen.
  3. Implementeer een nieuwe versie (zie hieronder).
  4. Op elke telefoon: Instellingen (tandwieltje) → **Meldingen aanzetten** → toestaan. Met **Testmelding** zie je meteen
     of het werkt. Op een iPhone alleen als de app op het beginscherm staat (iOS 16.4 of nieuwer).
  - Blad **telefoons**: wie meldingen krijgt (ja/nee per soort). Een regel weghalen = die telefoon krijgt niks meer
    (tot hij de app weer opent: dan meldt hij zich vanzelf opnieuw aan, als meldingen daar nog aan staan).
  - Scripteigenschappen **VAPID_D** en **VAPID_PUB** zijn het sleutelpaar. Niet aanpassen of weggooien: dan moet iedereen
    meldingen opnieuw aanzetten. **BERICHTEN** en **GEMELD** houdt het script zelf bij.
- **Meldingstijd per telefoon** (vanaf app-versie 37, per kwartier vanaf 77): na het plakken van het script
  **meldingenInstellen** nog één keer uitvoeren. Dan draait de controle elk kwartier en krijgt iedereen de melding binnen
  een kwartier na de tijd die hij in de app koos. Het rekenwerk (wat te laat is, keuringen) doet het script één keer per
  dag, vanaf 4 uur 's nachts. Zonder meldingenInstellen blijft het één keer per dag rond 7 uur, voor iedereen.
  - Kijk bij **Triggers** (wekkertje links in Apps Script): daar hoort precies één regel `dagelijks` te staan. Valt de
    controle stil, dan zien monteurs een waarschuwing in Instellingen (vanaf app-versie 77).
- **Backup** (vanaf app-versie 77): elke nacht zet het script blad data als CSV-bestand in de Drive-map
  **Werkplaatsbord backups** ("Werkplaatsbord backup 2026-12-05.csv"). Bewaard: de laatste 14 dagen en de backup van de
  1e van elke maand; oudere gaan naar de prullenbak. Bekijken: in Drive rechtsklikken → Openen met → Google Spreadsheets.
  Meteen een maken: functie **backupNu** uitvoeren. Terugzetten niet zomaar met de hand: een teruggezette regel moet een
  nieuwe tijd in kolom gewijzigd krijgen, anders nemen de telefoons hem niet over. Vraag het liever na.
- **Geschatte urenstand in de onderhoudsmelding** (vanaf app-versie 45): is de urenstand van een machine ouder dan een
  week, dan rekent het script met een schatting van nu (gemiddeld gebruik uit de beurten, reparaties en storingen met
  uren). Per telefoon uit te zetten in de app; dat staat in de kolom **schatting** van het blad telefoons (ja/nee).
  Alleen het script opnieuw plakken en een nieuwe versie implementeren; meldingenInstellen hoeft niet opnieuw.
- **Herstel 30-11:** functie **terugzetten** (of de oude naam keuringenTerugzetten) één keer uitvoeren. Zet terug:
  de machines die app-versie 54-56 opnieuw weghaalde (0701 New Holland T7.245, 0708 T214 Herder, 0709 T214 ***,
  0217 Krone Big M, 0401 Mengmesttank Kaweco), de Excel-geschiedenis van de Kobelco 1106, en keuringen, storingen en
  beurten die mee weg gingen met de dubbele Doosan/Kobelco (naar 1104/1106, zie VERVANG). Bewust weggehaalde dingen
  (machine bestaat nog) blijven weg. Het logboek zegt wat er is teruggezet.
- **Herstel 30-11 (2):** functie **overschrevenTerugzetten** één keer uitvoeren. Zet de urenstanden, namen en
  instellingen terug die een nieuwe telefoon om 10:40 overschreef (vergeleken met de versie van 29-11), alleen waar nog
  precies de overschreven waarde staat. Haalt 0217, 0401 (op 27-11 bewust weggehaald) en de dubbele 0703 weer weg.
- **Herstel 1-12:** functie **herstel0701** één keer uitvoeren. De NH T7.245 (0701) stond er dubbel in en de verkeerde
  bleef over (zonder beurten). Zet n0701 terug met naam, urenstand en interval zoals ze nu zijn ("New Holland T7.245 AC"),
  haalt de dubbele m_mwxttcetsv8h7 weg en hangt alle beurten (7 uit de Excel) weer aan 0701. Nog een keer uitvoeren doet niks.
- **Monteurs en gewone leden:** voeg bij de scripteigenschappen `MONTEURSCODE` toe (zelf een code bedenken, anders dan de
  groepscode). Wie die code invult in de app (Instellingen → Monteurscode) is monteur en kan alles. De rest is gewoon lid:
  storingen melden en bekijken, iets aanvullen bij een storing, een eigen storing afvinken (en het eerste uur nog
  aanpassen of weghalen) en urenstanden doorgeven (knop **Uren** onderin). Geen tabblad Machines. Het script controleert
  dit ook. Geen `MONTEURSCODE` = iedereen mag alles (zoals vroeger).
  - **Per apparaat** (vanaf app-versie 77): wie de code één keer goed invult, komt in blad **monteurs** (apparaat, naam,
    sinds). Daarna onthoudt het script dat apparaat en haalt de app de code weg: hij staat niet meer in Instellingen en
    gaat niet meer mee bij het bijwerken (dus niet meer af te lezen met F12). Apparaten die al monteur waren, komen er bij
    het eerste bijwerken vanzelf in.
  - Iemand geen monteur meer? Haal zijn regel weg in blad monteurs. Een nieuwe code laat de regels in blad monteurs
    staan; die is alleen voor nieuwe apparaten. Let op: wie aan een goedgekeurd apparaat zit (bv. de werkplaats-pc), is
    monteur.
- **Apparaten goedkeuren (whitelist, vanaf app-versie 90):** elk apparaat dat bijwerkt komt in blad **apparaten**
  (apparaat, naam, soort, toegang, sinds, laatst gezien). Een monteur zet in de app bij Instellingen → **Apparaten
  beheren** het vinkje **Nieuwe apparaten eerst goedkeuren** aan (scripteigenschap `GOEDKEUREN` = 1). Daarna ziet een
  nieuw apparaat niks, ook niet met de goede groepscode, tot een monteur hem toelaat. De monteurs zien bovenin de app een
  melding als er een wacht. Zo maakt een uitgelekte groepscode niet meer uit.
  - Volgorde: eerst dit script plakken en een nieuwe versie implementeren, dan iedereen de app een keer laten openen
    (dan komen ze met toegang **ja** in het blad), en pas dan het vinkje aanzetten. Bij aanzetten tellen apparaten uit
    blad telefoons en monteurs ook als goedgekeurd. Kijk daarna de lijst even na en blokkeer wat je niet kent.
  - **Blokkeren** (iemand weg, telefoon kwijt): in de app bij Apparaten beheren, of zet in blad apparaten bij toegang
    **nee**. Dat geldt altijd, ook als goedkeuren uit staat. Zo'n apparaat krijgt niks meer en ook geen meldingen.
  - Met de hand toelaten: zet toegang op **ja**. Een monteur kan zijn eigen apparaat niet blokkeren.
- **Weekoverzicht:** naast de ochtendmelding (die elk ding maar één keer meldt) komt er één keer per week een melding met
  alles wat nog te laat is: onderhoud en verlopen keuringen. Welke dag kies je per telefoon in de app (Meldingen →
  Overzicht van wat te laat is: elke dag, één dag per week (standaard maandag) of niet). Uitproberen: kies de functie **weekoverzichtNu** en klik op Uitvoeren; dan krijgt
  elke telefoon met keuringen/onderhoud aan hem meteen.
- **Keuringsrapporten** (PDF of foto, vanaf app-versie 23) komen in dezelfde Drive-map als de foto's, als <id>.pdf; in de
  beschrijving van het bestand staat de machine, de keuring en de datum. Met een ouder script blijven ze op de telefoon
  tot het script is bijgewerkt. **fotosOpruimen** laat rapporten staan.
- **Keuringen** worden pas gedeeld als het script ze kent (vanaf app-versie 15). Met een ouder script blijven ze op de
  telefoon waar ze zijn ingevuld, met een melding in het machinevenster; na het bijwerken worden ze vanzelf verstuurd.
- **Code veranderen:** pas `GROEPSCODE` aan bij de scripteigenschappen. Iedereen moet dan de nieuwe code invullen
  (of een nieuwe link met groep krijgen).
