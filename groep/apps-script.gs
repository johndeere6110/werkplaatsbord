/**
 * Werkplaatsbord – storingen, machines, onderhoud en keuringen delen met de groep via een Google Sheet.
 * Plak dit in de sheet via Uitbreidingen (of Extensies) > Apps Script (vervang wat er staat) en volg groep/HANDLEIDING.md.
 * Het script kan bij deze ene sheet (zie @OnlyCurrentDoc) en bij de Drive van dit account (voor de foto's).
 * Gebruik daarom een apart Google-account voor de groep.
 *
 * Blad "data", één regel per storing, machine, onderhoudsbeurt of keuring:
 *   id | soort | omschrijving | van | gewijzigd | bijgewerkt | weg | data
 *   soort = storing, machine, onderhoud of keuring; omschrijving is om te lezen; data is voor de app.
 *   gewijzigd = tijdstip van de wijziging op de telefoon (getal); de nieuwste wijziging wint.
 * Moet iets bij iedereen weg? Zet in kolom "weg" iets (bv. "ja"): bij het volgende bijwerken is het bij iedereen weg.
 *
 * Foto's: als losse bestanden in de map "Werkplaatsbord foto's" in de Drive van dit account (naam = <id>.jpg).
 *   Een telefoon haalt een foto pas op als iemand hem bekijkt. Daarom vraagt Google bij het publiceren ook om Drive.
 *
 * Blad "open storingen": overzicht om te lezen, wordt na elke keer bijwerken opnieuw gemaakt.
 *
 * Pushmeldingen: blad "telefoons" (wie meldingen wil), elke ochtend de functie dagelijks (keuringen en onderhoud),
 *   en meteen bij een nieuwe dringende storing. Aanzetten: kies de functie meldingenInstellen en klik op Uitvoeren.
 *   De melding zelf is leeg (geen versleuteling nodig); de telefoon haalt de tekst op met ?berichten=.
 * Eerste keer meteen zien: kies hierboven de functie overzichtNu en klik op Uitvoeren.
 *
 * @OnlyCurrentDoc
 */
const BLAD = 'data';
const KOP = ['id', 'soort', 'omschrijving', 'van', 'gewijzigd', 'bijgewerkt', 'weg', 'data'];
const FOTOMAP = "Werkplaatsbord foto's";
const SOORTEN = ['storing', 'machine', 'onderhoud', 'keuring']; // de app vraagt dit op: wat hier niet in staat, houdt hij zelf vast

function blad_(naam, kop) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(naam);
  if (!sh) { sh = ss.insertSheet(naam); sh.appendRow(kop); sh.setFrozenRows(1); }
  return sh;
}
function codeOk_(c) {
  const g = PropertiesService.getScriptProperties().getProperty('GROEPSCODE');
  return !!g && String(c || '').trim() === g.trim();
}
// Monteurs: scripteigenschap MONTEURSCODE. Leeg = iedereen monteur (zoals vroeger). Gewone leden mogen alleen storingen
// melden en aanvullen, hun eigen storing afvinken (en het eerste uur aanpassen/weghalen) en een urenstand doorgeven.
// Per apparaat: wie één keer de goede code stuurt, komt in blad "monteurs" (apparaat, naam, sinds); daarna hoeft de app
// de code niet meer te bewaren of mee te sturen. Regel weghalen = weer gewoon lid. Een nieuwe code laat die regels staan.
const MONTBLAD = 'monteurs', MONTKOP = ['apparaat', 'naam', 'sinds'];
function monteurVan_(app, code, naam) {
  const m = PropertiesService.getScriptProperties().getProperty('MONTEURSCODE');
  if (!m) return true;
  app = String(app || '').trim();
  const geldig = /^a_[A-Za-z0-9]{4,40}$/.test(app), sh = geldig ? blad_(MONTBLAD, MONTKOP) : null;
  if (geldig && sh.getDataRange().getValues().slice(1).some(function (r) { return String(r[0]).trim() === app; })) return true;
  if (String(code || '').trim() !== m.trim()) return false;
  if (geldig) sh.appendRow([app, tekst_(String(naam || '').slice(0, 40)), new Date()]);
  return true;
}
function rollenAan_() { return !!PropertiesService.getScriptProperties().getProperty('MONTEURSCODE'); }

// ---------- Toegang per apparaat (whitelist) ----------
// Blad "apparaten": elk apparaat dat zich meldt komt erin (apparaat, naam, soort, toegang, sinds, laatst gezien).
// toegang: ja = mag erin, nee = geblokkeerd (altijd), wacht = nog niet goedgekeurd. Scripteigenschap GOEDKEUREN = 1
// (een monteur zet dat aan in de app, of met de hand): een nieuw apparaat krijgt "wacht" en krijgt niks tot een monteur
// hem toelaat. Uit: een nieuw apparaat krijgt meteen "ja" (zo komen de bestaande apparaten er vanzelf in te staan).
// Met de hand in het blad "ja"/"nee" typen werkt ook.
const APPBLAD = 'apparaten', APPKOP = ['apparaat', 'naam', 'soort', 'toegang', 'sinds', 'laatst gezien'];
function appGeldig_(a) { return /^a_[A-Za-z0-9]{4,40}$/.test(a); }
function goedkeurenAan_() { return PropertiesService.getScriptProperties().getProperty('GOEDKEUREN') === '1'; }
function toegangVan_(st, aan) { st = String(st || '').trim().toLowerCase(); return st === 'nee' ? 'nee' : st === 'ja' || !aan ? 'ja' : 'wacht'; }
function soortOk_(s) { return /^(pc|telefoon|tablet)$/.test(String(s)) ? String(s) : ''; }
function tijdVan_(x) { return x instanceof Date ? x.getTime() : Number(x) || 0; }
function toegang_(app, naam, soort) {
  app = String(app || '').trim(); naam = String(naam || '').trim().slice(0, 40); soort = soortOk_(soort);
  const aan = goedkeurenAan_();
  if (!appGeldig_(app)) return aan ? 'wacht' : 'ja';    // zonder apparaat-id (heel oude app) alleen als goedkeuren uit staat
  const sh = blad_(APPBLAD, APPKOP);
  const zoek = function () {
    const v = sh.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) if (String(v[i][0]).trim() === app) {
      // naam/soort bijwerken als die veranderd is, en "laatst gezien" hooguit een keer per 6 uur (scheelt schrijven)
      if ((naam && naam !== String(v[i][1])) || (soort && soort !== String(v[i][2])) || Date.now() - tijdVan_(v[i][5]) > 6 * 3600000) {
        sh.getRange(i + 1, 2, 1, 2).setValues([[tekst_(naam || String(v[i][1])), soort || String(v[i][2])]]);
        sh.getRange(i + 1, 6).setValue(new Date());
      }
      return toegangVan_(v[i][3], aan);
    }
    return null;
  };
  const t = zoek(); if (t) return t;
  const lock = LockService.getDocumentLock(); lock.waitLock(20000); // niet het scriptslot: dat kan doPost al hebben
  try {
    const t2 = zoek(); if (t2) return t2;                 // net tegelijk door een ander verzoek toegevoegd
    sh.appendRow([app, tekst_(naam), soort, aan ? 'wacht' : 'ja', new Date(), new Date()]);
  } finally { lock.releaseLock(); }
  return aan ? 'wacht' : 'ja';
}
function apparatenLijst_() {
  const aan = goedkeurenAan_();
  return blad_(APPBLAD, APPKOP).getDataRange().getValues().slice(1).filter(function (r) { return appGeldig_(String(r[0]).trim()); }).map(function (r) {
    return { id: String(r[0]).trim(), naam: String(r[1]), soort: String(r[2]), toegang: toegangVan_(r[3], aan), sinds: tijdVan_(r[4]), laatst: tijdVan_(r[5]) };
  });
}
// Alleen een monteur: { goedkeuren: true/false } en/of { toegang: { id, toegang: 'ja'|'nee' } }
function toegangZet_(van, b) {
  if (!monteurVan_(van, b.monteur, b.naam)) return { ok: false, fout: 'geen monteur' };
  const props = PropertiesService.getScriptProperties(), sh = blad_(APPBLAD, APPKOP);
  if (b.goedkeuren === true && !goedkeurenAan_()) {
    // Aanzetten: wat al meedeed (meldingen aan of monteur) en nog niet in het blad staat, telt als goedgekeurd
    const v = sh.getDataRange().getValues(), er = {}, bij = [];
    v.slice(1).forEach(function (r) { er[String(r[0]).trim()] = 1; });
    const voeg = function (id, naam, soort) { id = String(id).trim(); if (appGeldig_(id) && !er[id]) { er[id] = 1; bij.push([id, tekst_(String(naam || '').slice(0, 40)), soortOk_(soort), 'ja', new Date(), '']); } };
    blad_(TELBLAD, TELKOP).getDataRange().getValues().slice(1).forEach(function (r) { voeg(r[0], r[1], r[13]); });
    blad_(MONTBLAD, MONTKOP).getDataRange().getValues().slice(1).forEach(function (r) { voeg(r[0], r[1], ''); });
    if (bij.length) sh.getRange(sh.getLastRow() + 1, 1, bij.length, APPKOP.length).setValues(bij);
    props.setProperty('GOEDKEUREN', '1');
  } else if (b.goedkeuren === false) props.deleteProperty('GOEDKEUREN');
  const t = b.toegang;
  if (t && appGeldig_(String(t.id)) && /^(ja|nee)$/.test(String(t.toegang))) {
    if (String(t.id) === String(van)) return { ok: false, fout: 'eigen apparaat' };
    const v = sh.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) if (String(v[i][0]).trim() === String(t.id)) sh.getRange(i + 1, 4).setValue(String(t.toegang));
    if (t.toegang === 'nee') afmelden_(String(t.id)); // geen meldingen meer naar dat apparaat
  }
  return { ok: true, goedkeuren: goedkeurenAan_(), apparaten: apparatenLijst_() };
}
// Apparaten die geen push meer mogen krijgen (geblokkeerd, of wachten terwijl goedkeuren aan staat)
function nietToegelaten_() {
  const aan = goedkeurenAan_(), uit = {};
  blad_(APPBLAD, APPKOP).getDataRange().getValues().slice(1).forEach(function (r) { if (toegangVan_(r[3], aan) !== 'ja') uit[String(r[0]).trim()] = 1; });
  return uit;
}
function magLid_(r, oud) {
  const soort = String(r.soort), d = r.data || {};
  const oudWeg = oud ? !!String(oud[6]).trim() : false;
  let o = null; if (oud && !oudWeg) { try { o = JSON.parse(String(oud[7])); } catch (x) { o = null; } }
  const gelijk = function (a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); };
  const sleutels = function () { const k = {}; Object.keys(o).concat(Object.keys(d)).forEach(function (x) { k[x] = 1; }); return Object.keys(k); };
  if (soort === 'storing') {
    if (!oud) return !r.weg;                                    // nieuwe melding
    if (!o) return false;                                       // weggehaald: niet terugzetten
    const van = String(r.van || '').trim().toLowerCase();
    const eigen = !!van && String(o.door || '').trim().toLowerCase() === van;
    if (eigen && Number(o.t) > Date.now() - 3600000) return true; // eigen melding, eerste uur: alles
    if (r.weg) return false;
    return sleutels().every(function (k) {
      if (gelijk(o[k], d[k]) || k === 'terug') return true;
      if (k === 'tekst') return String(d.tekst || '').indexOf(String(o.tekst || '')) === 0;   // alleen erachter
      if (k === 'fotos') return Array.isArray(d.fotos) && (o.fotos || []).every(function (f) { return d.fotos.indexOf(f) >= 0; });
      if (k === 'thumb') return !o.thumb;
      if (k === 'aanvul') return Array.isArray(d.aanvul) && (o.aanvul || []).every(function (a) { return d.aanvul.some(function (b) { return b.t === a.t && b.door === a.door; }); });
      if (k === 'status' || k === 'tKlaar' || k === 'klaarDoor') return eigen;                  // eigen storing afvinken
      return false;
    });
  }
  if (soort === 'machine') {
    if (!o || r.weg) return false;
    return sleutels().every(function (k) { return k === 'uren' || k === 'urenT' || k === 'terug' || gelijk(o[k], d[k]); });
  }
  return false;                                                 // onderhoud, keuringen: alleen monteurs
}
// Wat in bron staat aan aanvullingen en foto's, maar nog niet in doel: erbij zetten. Geeft true als doel veranderde.
function voegSamen_(bron, doel) {
  let anders = false;
  const zelfde = function (a, b) { return a.t === b.t && a.door === b.door; };
  const mis = (bron.aanvul || []).filter(function (a) { return !(doel.aanvul || []).some(function (b) { return zelfde(a, b); }); });
  if (mis.length) { doel.aanvul = (doel.aanvul || []).concat(mis).sort(function (a, b) { return a.t - b.t; }); anders = true; }
  const f = (bron.fotos || []).filter(function (x) { return (doel.fotos || []).indexOf(x) < 0; });
  if (f.length) { doel.fotos = (doel.fotos || []).concat(f); anders = true; }
  if (!doel.thumb && bron.thumb) { doel.thumb = bron.thumb; anders = true; }
  return anders;
}
// Vrije tekst in een cel: begint hij met = + - of @, dan maakt Google Sheets er een formule van. Met een ' ervoor blijft het
// gewone tekst (de ' zie je niet en komt niet mee bij getValues).
function tekst_(s) { const t = String(s == null ? '' : s); return /^[=+\-@]/.test(t) ? "'" + t : t; }
function antwoord_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Ophalen: alle regels (ook weggehaalde, zodat de telefoons ze ook weghalen), of één foto (?foto=<id>)
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!codeOk_(p.code)) return antwoord_({ ok: false, fout: 'code' });
  const toe = toegang_(p.apparaat, p.naam, p.soort);
  if (toe !== 'ja') return antwoord_({ ok: false, fout: toe === 'nee' ? 'geblokkeerd' : 'wacht' });
  if (p.foto) return antwoord_(fotoLees_(String(p.foto)));
  if (p.bestand) return antwoord_(bestandLees_(String(p.bestand)));
  if (p.berichten != null) return antwoord_(berichtenVoor_(String(p.apparaat || ''), Number(p.berichten) || 0));
  const v = blad_(BLAD, KOP).getDataRange().getValues(), rijen = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[0]) continue;
    const weg = !!String(r[6]).trim();
    rijen.push({ id: String(r[0]), soort: String(r[1]), van: String(r[3]), gewijzigd: Number(r[4]) || 0, weg: weg, data: weg ? '' : String(r[7]) });
  }
  const uit = { ok: true, rijen: rijen, soorten: SOORTEN, vapid: vapid_().pub, bestanden: true, nu: Date.now(), rollen: rollenAan_(), monteur: monteurVan_(p.apparaat, p.monteur, p.naam), apparaatRol: true,
    dagelijks: Number(PropertiesService.getScriptProperties().getProperty('DAGELIJKS_T')) || 0, goedkeuren: goedkeurenAan_() };
  if (uit.monteur) uit.apparaten = apparatenLijst_(); // alleen monteurs zien (en beheren) de apparaten
  if (p.apparaat) uit.aangemeld = !!telefoon_(String(p.apparaat)); // telefoon staat (nog) in blad "telefoons"
  return antwoord_(uit);
}

// Versturen: { code, rijen: [...] } of { code, foto: { id, data } }
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return antwoord_({ ok: false, fout: 'json' }); }
  if (!codeOk_(b && b.code)) return antwoord_({ ok: false, fout: 'code' });
  const toe = toegang_(b.apparaat, b.naam, b.soort);
  if (toe !== 'ja') return antwoord_({ ok: false, fout: toe === 'nee' ? 'geblokkeerd' : 'wacht' });
  const geweigerd = [];
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (b.foto) return antwoord_(fotoSchrijf_(b.foto));
    if (b.bestand) return antwoord_(bestandSchrijf_(b.bestand));
    if (b.abonnement) return antwoord_(abonneer_(String(b.apparaat || ''), b.abonnement));
    if (b.afmelden) return antwoord_(afmelden_(String(b.apparaat || '')));
    if (b.testmelding) return antwoord_(testmelding_(String(b.apparaat || '')));
    if (b.toegang || typeof b.goedkeuren === 'boolean') return antwoord_(toegangZet_(String(b.apparaat || ''), b));
    const dringend = [], isMonteur = monteurVan_(b.apparaat, b.monteur, b.naam);
    const sh = blad_(BLAD, KOP), v = sh.getDataRange().getValues(), waar = {};
    for (let i = 1; i < v.length; i++) if (v[i][0]) waar[String(v[i][0])] = i + 1;
    // Bestaande regels meteen bijwerken; nieuwe regels verzamelen en in één keer onderaan zetten (veel sneller dan appendRow)
    const nieuw = [], inNieuw = {};
    const zet = function (n, id, rij) {
      if (n) { sh.getRange(n, 1, 1, KOP.length).setValues([rij]); v[n - 1] = rij; }
      else if (inNieuw[id] != null) nieuw[inNieuw[id]] = rij;
      else { inNieuw[id] = nieuw.length; nieuw.push(rij); }
    };
    (Array.isArray(b.rijen) ? b.rijen : []).slice(0, 500).forEach(function (r) {
      if (!r || !r.id || SOORTEN.indexOf(String(r.soort)) < 0) return;
      const id = String(r.id).slice(0, 100), n = waar[id];
      const oud = n ? v[n - 1] : (inNieuw[id] != null ? nieuw[inNieuw[id]] : null);
      const oudG = oud ? Number(oud[4]) || 0 : 0;
      const oudWeg = oud ? String(oud[6]).trim() : '';
      let g = Number(r.gewijzigd) || Date.now();
      // Storing: aanvullingen en foto's gaan nooit verloren. Schreven twee telefoons tegelijk, dan komt wat de ander
      // erbij zette er alsnog bij (met een nieuwere tijd, zodat iedereen de samengevoegde versie krijgt).
      const isSt = r.soort === 'storing' && !r.weg && r.data && oud && !String(oud[6]).trim();
      let od = null; if (isSt) { try { od = JSON.parse(String(oud[7])); } catch (x) { od = null; } }
      if (oud && g < oudG) {                              // er staat al iets nieuwers
        if (od && voegSamen_(r.data, od)) zet(n, id, [oud[0], oud[1], tekst_(oud[2]), tekst_(oud[3]), oudG + 1, new Date(), '', JSON.stringify(od).slice(0, 49000)]);
        return;
      }
      if (od && voegSamen_(od, r.data)) g = Math.max(g, oudG) + 1;
      if (!isMonteur && !magLid_(r, oud)) { geweigerd.push(id); return; } // mag een gewoon lid niet
      const d = r.data || {};
      if (!oud && !r.weg && r.soort === 'storing' && d.prio === 'dringend' && d.status !== 'klaar' && Number(d.t) > Date.now() - DAG) dringend.push(d);
      if (oudWeg && oudWeg !== 'verwijderd') return;      // door jou weggehaald in de sheet: blijft weg
      if (r.weg) {
        zet(n, id, oud ? [oud[0], oud[1], tekst_(oud[2]), tekst_(oud[3]), g, new Date(), 'verwijderd', oud[7]]
          : [id, String(r.soort), '', tekst_(String(r.van || '').slice(0, 40)), g, new Date(), 'verwijderd', '']);
        return;
      }
      zet(n, id, [id, String(r.soort), tekst_(String(r.omschrijving || '').slice(0, 300)), tekst_(String(r.van || '').slice(0, 40)),
        g, new Date(), '', JSON.stringify(r.data || {}).slice(0, 49000)]);
    });
    if (nieuw.length) sh.getRange(sh.getLastRow() + 1, 1, nieuw.length, KOP.length).setValues(nieuw);
    overzicht_();
    if (dringend.length) { try { meldDringend_(dringend, String(b.apparaat || ''), v); } catch (x) { /* melding mag het bijwerken nooit tegenhouden */ } }
  } finally { lock.releaseLock(); }
  return antwoord_({ ok: true, geweigerd: geweigerd });
}

// ---------- Foto's (Drive) ----------
function fotoMap_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('FOTOMAP_ID');
  if (id) { try { const m = DriveApp.getFolderById(id); if (!m.isTrashed()) return m; } catch (x) {} }
  const it = DriveApp.getFoldersByName(FOTOMAP), m = it.hasNext() ? it.next() : DriveApp.createFolder(FOTOMAP);
  props.setProperty('FOTOMAP_ID', m.getId());
  return m;
}
function fotoBestand_(map, id) { return zoekBestand_(map, id, [id + '.jpg']); }
// Blad "fotobestanden": foto-/rapport-id -> Drive-id van het bestand (blijft gelijk bij hernoemen en verplaatsen).
// In een blad en niet in de scripteigenschappen: die kunnen samen maar 500 kB aan, en daar staan ook de berichten in.
const FDBLAD = 'fotobestanden', FDKOP = ['id', 'drive-id', 'map']; // map: waar ordenen_ hem neerzette (leeg = onbekend)
function fdZoek_(id) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FDBLAD);
  if (!sh || sh.getLastRow() < 2) return null;
  const c = sh.getRange(1, 1, sh.getLastRow(), 1).createTextFinder(id).matchEntireCell(true).findAll();
  return c.length ? String(sh.getRange(c[c.length - 1].getRow(), 2).getValue()) : null; // de onderste is de nieuwste
}
function fdZet_(id, fid, map) { blad_(FDBLAD, FDKOP).appendRow([id, fid, map || '']); }
// Een foto/rapport zoeken: eerst in de hoofdmap (nog niet gesorteerd), dan via blad fotobestanden (waar ordenen_ hem
// neerzette), als laatste via zoeken in Drive (bv. regel kwijt). Het id staat altijd achteraan in de naam.
function zoekBestand_(map, id, namen) {
  for (let i = 0; i < namen.length; i++) { const it = map.getFilesByName(namen[i]); while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; } }
  const fid = fdZoek_(id);
  if (fid) { try { const f = DriveApp.getFileById(fid); if (!f.isTrashed()) return f; } catch (x) {} }
  try {
    const re = new RegExp('(^| )' + id + '\\.(jpg|pdf)$'), it = DriveApp.searchFiles("title contains '" + id + "' and trashed = false");
    while (it.hasNext()) { const f = it.next(); if (re.test(f.getName())) { fdZet_(id, f.getId()); return f; } }
  } catch (x) {}
  return null;
}
function fotoLees_(id) {
  if (!/^f_[A-Za-z0-9_]+$/.test(id)) return { ok: false, fout: 'foto' };
  const f = fotoBestand_(fotoMap_(), id);
  if (!f) return { ok: false, fout: 'geen' };
  const blob = f.getBlob();
  return { ok: true, id: id, data: 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}
function fotoSchrijf_(foto) {
  const id = String(foto.id || '').slice(0, 60), data = String(foto.data || '');
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data);
  if (!/^f_[A-Za-z0-9_]+$/.test(id) || !m || data.length > 6000000) return { ok: false, fout: 'foto' };
  const map = fotoMap_(), oud = fotoBestand_(map, id);
  if (oud) return { ok: true };                      // staat er al (bv. opnieuw verstuurd na een storing in het bereik)
  const f = map.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], id + '.jpg'));
  if (foto.omschrijving) f.setDescription(String(foto.omschrijving).slice(0, 500));
  return { ok: true };
}
// ---------- Keuringsrapporten (PDF of foto): <id>.pdf of <id>.jpg in dezelfde map ----------
function bestandZoek_(map, id) { return zoekBestand_(map, id, [id + '.pdf', id + '.jpg']); }

// ---------- Foto's en rapporten ordenen: een map per machine, leesbare namen ----------
// "Werkplaatsbord foto's/0705 Valtra N154/2026-12-07 storing - lekt olie - f_abc.jpg". De telefoon zet een nieuw bestand
// als <id>.jpg/.pdf in de hoofdmap; dagelijks() (en fotosOrdenenNu) verhuist het zodra het record in blad data staat.
// Niet gekoppeld (record weg, of nog niet binnen): blijft in de hoofdmap. Machine hernoemd: oude bestanden blijven in de oude map.
const ORDEN_MAX_MS = 3.5 * 60000;
function veiligNaam_(s, max) { return String(s == null ? '' : s).replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 60).trim(); }
function ordenIndex_() {
  const v = blad_(BLAD, KOP).getDataRange().getValues(), machines = {}, recs = [], idx = {};
  const dat = function (t) { return t ? Utilities.formatDate(new Date(Number(t)), 'Europe/Amsterdam', 'yyyy-MM-dd') : ''; };
  for (let i = 1; i < v.length; i++) {
    let d; try { d = JSON.parse(String(v[i][7])); } catch (x) { continue; }
    if (!d) continue;
    const soort = String(v[i][1]), id = String(v[i][0]);
    if (soort === 'machine') machines[id] = veiligNaam_((d.nr ? d.nr + ' ' : '') + (d.naam || 'Machine'), 60);
    if (!String(v[i][6]).trim()) recs.push([soort, id, d]);
  }
  const zet = function (fid, mid, delen, overig) { idx[fid] = { map: (mid && machines[mid]) || (overig ? 'Overig' : 'Zonder machine'), delen: delen }; };
  recs.forEach(function (x) {
    const soort = x[0], id = x[1], d = x[2];
    if (soort === 'storing') (d.fotos || []).forEach(function (f) { zet(f, d.machineId, [dat(d.t) + ' storing', veiligNaam_(d.tekst, 40)], true); });
    else if (soort === 'onderhoud') (d.fotos || []).forEach(function (f) { zet(f, d.machineId, [dat(d.t) + ' ' + (d.soort || 'beurt'), veiligNaam_(d.wat, 40)]); });
    else if (soort === 'machine') (d.fotos || []).forEach(function (f) { zet(f, id, ['machinefoto']); });
    else if (soort === 'keuring') (d.hist || []).forEach(function (h) {
      (h.bestanden || []).forEach(function (b) { zet(b.id, d.machineId, [dat(h.t) + ' keuring ' + veiligNaam_(d.soort, 30), veiligNaam_(String(b.naam || '').replace(/\.[A-Za-z0-9]+$/, ''), 40)]); });
    });
  });
  return idx;
}
function ordenen_() { // true = alles gedaan; false = tijd op (de volgende run gaat verder)
  const start = Date.now(), map = fotoMap_(), props = PropertiesService.getScriptProperties(), idx = ordenIndex_(), mappen = {}, los = [];
  props.getKeys().forEach(function (k) { // eerste versie (v82) zette dit in de scripteigenschappen: naar het blad
    if (k.indexOf('FD_') === 0) { fdZet_(k.slice(3), props.getProperty(k)); props.deleteProperty(k); }
  });
  const sub = function (naam) {
    if (mappen[naam]) return mappen[naam];
    const it = map.getFoldersByName(naam);
    return (mappen[naam] = it.hasNext() ? it.next() : map.createFolder(naam));
  };
  const it = map.getFiles(); while (it.hasNext()) los.push(it.next());
  let n = 0;
  for (let i = 0; i < los.length; i++) {
    if (Date.now() - start > ORDEN_MAX_MS) { Logger.log('Ordenen: ' + n + ' verplaatst, tijd op, de volgende run gaat verder.'); return false; }
    const f = los[i], m = /^((?:f|d)_[A-Za-z0-9_]+)\.(jpg|pdf)$/.exec(f.getName()), r = m && idx[m[1]];
    if (!r || f.isTrashed()) continue;
    f.setName(r.delen.filter(Boolean).join(' - ') + ' - ' + m[1] + '.' + m[2]);
    f.moveTo(sub(r.map));
    fdZet_(m[1], f.getId(), r.map);
    n++;
  }
  // Al geordend, maar hoort nu in een andere map (storing achteraf aan een machine gekoppeld, andere machine gekozen,
  // machine heeft een andere naam): verhuizen. Via het blad, dan hoeven niet alle mappen elke nacht langs.
  const fd = blad_(FDBLAD, FDKOP);
  if (fd.getRange(1, 3).getValue() !== 'map') fd.getRange(1, 3).setValue('map'); // blad van v83 had twee kolommen
  const v = fd.getDataRange().getValues(), laatst = {};
  for (let i = 1; i < v.length; i++) laatst[String(v[i][0])] = { rij: i + 1, fid: String(v[i][1]), map: String(v[i][2] || '') };
  let m2 = 0;
  const ids = Object.keys(laatst);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i], l = laatst[id], r = idx[id];
    if (!r || l.map === r.map) continue;
    if (Date.now() - start > ORDEN_MAX_MS) { Logger.log('Ordenen: tijd op, de volgende run gaat verder.'); return false; }
    let f; try { f = DriveApp.getFileById(l.fid); if (f.isTrashed()) continue; } catch (x) { continue; }
    if (!l.map) { // nog niet bekend: opzoeken en onthouden
      const p = f.getParents(); l.map = p.hasNext() ? p.next().getName() : '';
      fd.getRange(l.rij, 3).setValue(l.map);
      if (l.map === r.map) continue;
    }
    const ext = (/\.(jpg|pdf)$/.exec(f.getName()) || [, 'jpg'])[1];
    f.setName(r.delen.filter(Boolean).join(' - ') + ' - ' + id + '.' + ext);
    f.moveTo(sub(r.map));
    fd.getRange(l.rij, 3).setValue(r.map);
    m2++;
  }
  if (n) Logger.log('Ordenen: ' + n + ' foto\'s/rapporten in de machinemappen gezet.');
  if (m2) Logger.log('Ordenen: ' + m2 + ' naar een andere machinemap verhuisd.');
  return true;
}
// Met de hand: nu meteen ordenen (anders gebeurt het vanzelf in de nachtrun). Bij heel veel bestanden een paar keer uitvoeren.
function fotosOrdenenNu() { Logger.log(ordenen_() ? 'Klaar: alles staat in de machinemappen.' : 'Nog niet alles: voer hem nog een keer uit.'); }
function bestandLees_(id) {
  if (!/^d_[A-Za-z0-9_]+$/.test(id)) return { ok: false, fout: 'bestand' };
  const f = bestandZoek_(fotoMap_(), id);
  if (!f) return { ok: false, fout: 'geen' };
  const blob = f.getBlob();
  return { ok: true, id: id, data: 'data:' + (blob.getContentType() || 'application/pdf') + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}
function bestandSchrijf_(b) {
  const id = String(b.id || '').slice(0, 60), data = String(b.data || '');
  const m = /^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data);
  if (!/^d_[A-Za-z0-9_]+$/.test(id) || !m || data.length > 15000000) return { ok: false, fout: 'bestand' };
  const map = fotoMap_();
  if (bestandZoek_(map, id)) return { ok: true };       // staat er al
  const f = map.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], id + (m[1] === 'application/pdf' ? '.pdf' : '.jpg')));
  if (b.omschrijving) f.setDescription(String(b.omschrijving).slice(0, 500));
  return { ok: true };
}

// Met de hand starten vanuit de editor: foto's van verwijderde storingen naar de prullenbak van Drive (rapporten blijven staan)
// Eenmalig, zelf uitvoeren in de editor: keuringen (en storingen/onderhoud) terugzetten die mee weg gingen toen hun
// machine werd weggehaald. Ze worden gekoppeld aan de machine die ervoor in de plaats kwam (VERVANG). Keuringen waarvan
// de machine er nog is, zijn bewust weggehaald en blijven weg. De app neemt ze over dankzij "terug" (tijdstempel).
// Herstel 30-11: kies deze functie en klik op Uitvoeren (één keer). Zet terug wat per ongeluk weg is gegaan:
// - machines die app-versie 54-56 weer weghaalde nadat ze in de sheet waren teruggezet (zonder hun geschiedenis,
//   dat doet de verwijderknop nooit): New Holland T7.245 (0701), Valtra T214 Herder (0708), T214 *** (0709),
//   Krone Big M (0217), Mengmesttank Kaweco (0401);
// - de Excel-geschiedenis van de Kobelco (1106) die 's ochtends mee wegging met de dubbele;
// - keuringen, storingen en beurten die mee weggingen met de dubbele Doosan/Kobelco (v5/v7 -> 1104/1106).
// Alles krijgt een terug-stempel, dan nemen ook telefoons die nog op een oude versie zitten het over.
function terugzetten() {
  const MACHINES = ['n0701', 'n0708', 'n0709', 'n0217', 'n0401'];
  const ONDERHOUD = ['ox86a6d83f20', 'ox0294c33ff4', 'oxdefbfd4ac6', 'ox634c6d0322']; // Kobelco 210 uit Excel
  const VERVANG = { v5: 'n1104', v7: 'n1106' }; // dubbele Doosan (***) -> 1104, Kobelco (***) -> 1106
  const sh = blad_(BLAD, KOP), v = sh.getDataRange().getValues(), nu = Date.now(), log = [];
  const zetTerug = function (i, d) {
    d.terug = nu;
    const rij = [v[i][0], v[i][1], tekst_(v[i][2]), tekst_(v[i][3]), nu + i, new Date(), '', JSON.stringify(d)];
    sh.getRange(i + 1, 1, 1, KOP.length).setValues([rij]); v[i] = rij;
  };
  const lees = function (i) { try { return JSON.parse(String(v[i][7])); } catch (x) { return null; } };
  // 1. de machines en de Kobelco-geschiedenis
  for (let i = 1; i < v.length; i++) {
    const id = String(v[i][0]);
    if (MACHINES.indexOf(id) < 0 && ONDERHOUD.indexOf(id) < 0) continue;
    if (String(v[i][6]).trim() !== 'verwijderd') continue;          // staat er al (of met de hand weggehaald: zo laten)
    const d = lees(i); if (!d) { log.push('NIET teruggezet (geen gegevens): ' + id); continue; }
    zetTerug(i, d);
    log.push((MACHINES.indexOf(id) >= 0 ? 'Machine teruggezet: ' + (d.nr ? d.nr + ' ' : '') + d.naam : 'Beurt teruggezet: ' + id));
  }
  // 2. keuringen, storingen en beurten van een machine die er niet meer is
  const machines = {};
  for (let i = 1; i < v.length; i++) if (String(v[i][1]) === 'machine') machines[String(v[i][0])] = { weg: !!String(v[i][6]).trim(), naam: (lees(i) || {}).naam || '' };
  const tel = { storing: 0, onderhoud: 0 };
  for (let i = 1; i < v.length; i++) {
    const soort = String(v[i][1]);
    if (['keuring', 'storing', 'onderhoud'].indexOf(soort) < 0 || String(v[i][6]).trim() !== 'verwijderd' || !String(v[i][7]).trim()) continue;
    const d = lees(i); if (!d) continue;
    const m = machines[d.machineId];
    if (m && !m.weg) continue;                                   // machine bestaat nog: bewust weggehaald
    const doel = VERVANG[d.machineId];
    if (!doel || !machines[doel] || machines[doel].weg) { if (soort === 'keuring') log.push('NIET teruggezet (machine onbekend): ' + (d.soort || d.id) + ' van ' + d.machineId); continue; }
    d.machineId = doel; zetTerug(i, d);
    if (soort === 'keuring') log.push('Keuring teruggezet: ' + (d.soort || d.id) + ' -> ' + machines[doel].naam); else tel[soort]++;
  }
  if (tel.onderhoud || tel.storing) log.push('Ook teruggezet: ' + tel.onderhoud + ' beurten/reparaties en ' + tel.storing + ' storingen.');
  overzicht_();
  Logger.log(log.length ? log.join('\n') : 'Niks gevonden om terug te zetten.');
}
function keuringenTerugzetten() { terugzetten(); } // oude naam: doet hetzelfde

// Herstel 30-11 (2): een nieuwe telefoon zette om 10:40 zijn eigen startgegevens over die van de werkplaats heen
// (urenstanden uit Excel, standaardnamen, weggehaalde machines terug). Vergeleken met de versie van 29-11 avond.
// Per veld alleen als er nog precies de overschreven waarde staat: wat iemand daarna zelf aanpaste blijft staan.
function overschrevenTerugzetten() {
  const IV0 = { uren: null, maanden: null }, IV500 = { uren: 500, maanden: 12 };
  const ZET = [ // [id, veld, wat er nu (overschreven) staat, wat er stond]
    ['v8', 'uren', 7789, 8120], ['v8', 'urenT', 1796032229934, 1795865515068],
    ['v9', 'uren', 8193, 9091], ['v9', 'urenT', 1772362800000, 1795855468913],
    ['v10', 'uren', 6275, 7241], ['v10', 'urenT', 1769943600000, 1795865434262], ['v10', 'naam', 'Valtra N175', 'Valtra N174'],
    ['v14', 'uren', 18791, 18853], ['v14', 'urenT', 1791885600000, 1795855468948], ['v14', 'naam', 'John Deere 6140', 'John Deere 6140R'],
    ['v16', 'uren', 3738, 3820], ['v16', 'urenT', 1791972000000, 1795845887213],
    ['v6', 'naam', 'Doosan rupskraan', 'Doosan rups (***)'],
    ['v13', 'naam', 'New Holland T7070', 'New Holland T7030'],
    ['n0709', 'uren', 5166, 5225], ['n0709', 'urenT', 1791972000000, 1795855468928], // T214 *** stond op v11
    ['n1100', 'uren', 5157, 5600], ['n1100', 'urenT', 1786442400000, 1795846834867],
    ['n1219', 'uren', null, 367], ['n1219', 'urenT', null, 1795855469017],
    ['n0200', 'naam', 'Balenpers New Holland 8090', 'Balenpers New Holland BB9080'], ['n0200', 'model', 'New Holland 8090', 'New Holland BB9080'],
    ['n0200', 'kenteken', '', 'LBK-68-N'], ['n0200', 'bouwjaar', '', '2010'],
    ['n0313', 'archief', null, '2026-11-27'], ['n0313', 'interval', IV500, IV0],
    ['n0316', 'urenteller', true, false], ['n0316', 'interval', IV500, IV0],
    ['n1425', 'urenteller', true, false], ['n1425', 'interval', IV500, IV0],
    ['n0101', 'naam', 'Spitmachine Selevatici', 'Spitmachine Selvatici'], ['n0101', 'model', 'Selevatici', 'Selvatici'],
    ['n0102', 'naam', 'Greppelfrees Maletti', 'Greppelfrees Schouten Ridder'],
    ['n0304', 'naam', 'Maaikorf Herder (3m) ew140', 'Maaikorf Herder 4,30 m John Deere'], ['n0304', 'model', 'Herder (3m) ew140', 'Herder'],
    ['n0305', 'naam', 'Maaikorf Herder (4,3m) 215', 'Maaikorf Herder 4,30 m ***'],
    ['n0402', 'model', 'Zunhammer MIKE 15,5 PU', 'Zunhammer MKE 15,5 PU']
  ];
  // 27-11 bewust weggehaald (0217 = dubbel met 0206, 0401), door de nieuwe telefoon teruggekomen; 0703 staat al als v11 in Ingeruild
  const WEG = ['n0217', 'n0401', 'n0703'];
  const sh = blad_(BLAD, KOP), v = sh.getDataRange().getValues(), nu = Date.now(), log = [], per = {};
  ZET.forEach(function (z) { (per[z[0]] = per[z[0]] || []).push(z); });
  const gelijk = function (a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); };
  for (let i = 1; i < v.length; i++) {
    const id = String(v[i][0]), weg = String(v[i][6]).trim();
    let d; try { d = JSON.parse(String(v[i][7])); } catch (x) { continue; }
    if (per[id] && !weg) {
      const gedaan = [];
      per[id].forEach(function (z) {
        if (gelijk(d[z[1]], z[3])) return;                                   // staat al goed
        if (!gelijk(d[z[1]], z[2])) { log.push('Overgeslagen (intussen aangepast): ' + id + ' ' + z[1] + ' = ' + JSON.stringify(d[z[1]])); return; }
        d[z[1]] = z[3]; gedaan.push(z[1] + ' ' + JSON.stringify(z[3]));
      });
      if (gedaan.length) {
        d.terug = nu;
        sh.getRange(i + 1, 1, 1, KOP.length).setValues([[v[i][0], v[i][1], tekst_(v[i][2]), tekst_(v[i][3]), nu + i, new Date(), '', JSON.stringify(d)]]);
        log.push('Teruggezet ' + (d.nr ? d.nr + ' ' : '') + d.naam + ': ' + gedaan.join(', '));
      }
    }
    if (String(v[i][1]) === 'machine' && WEG.indexOf(id) >= 0 && !weg) {
      sh.getRange(i + 1, 5, 1, 3).setValues([[nu + i, new Date(), 'verwijderd']]);
      log.push('Weer weggehaald: ' + (d.nr ? d.nr + ' ' : '') + d.naam);
    }
  }
  overzicht_();
  Logger.log(log.length ? log.join('\n') : 'Niks gevonden om terug te zetten.');
}
// Herstel 1-12: de NH T7.245 (0701) stond er twee keer in. n0701 (uit de machinelijst, met alle beurten uit de Excel)
// werd op 30-11 om 19:11 weggehaald, de losse dubbele m_mwxttcetsv8h7 ("New Holland T7.245 AC", zonder beurten) kwam
// om 20:24 terug. Deze functie maakt dat andersom: n0701 terug met de gegevens van de dubbele (naam, urenstand, interval
// zoals ze nu zijn), de dubbele weg, en alles wat aan een van de twee hing komt bij n0701 (met een nieuw tijdstip, dan
// neemt elke telefoon het over). Nog een keer uitvoeren kan geen kwaad: staat n0701 er al, dan doet hij niks.
function herstel0701() {
  const GOED = 'n0701', DUBBEL = 'm_mwxttcetsv8h7';
  const sh = blad_(BLAD, KOP), v = sh.getDataRange().getValues(), nu = Date.now(), log = [];
  const lees = function (i) { try { return JSON.parse(String(v[i][7])); } catch (x) { return null; } };
  let iG = -1, iD = -1;
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]) === GOED && String(v[i][1]) === 'machine') iG = i;
    if (String(v[i][0]) === DUBBEL && String(v[i][1]) === 'machine') iD = i;
  }
  if (iG < 0) { Logger.log('NIET gedaan: ' + GOED + ' staat niet in het blad.'); return; }
  const gWeg = !!String(v[iG][6]).trim(), dWeg = iD < 0 || !!String(v[iD][6]).trim();
  if (!gWeg && dWeg) { Logger.log('Niks te doen: 0701 staat er al goed in (één keer, met de beurten).'); return; }
  const g = lees(iG); if (!g) { Logger.log('NIET gedaan: geen gegevens bij ' + GOED + '.'); return; }
  // 1. n0701 terug, met wat er nu bij de dubbele staat (die is het laatst bijgewerkt); hoogste urenstand wint
  const d = iD >= 0 ? (lees(iD) || {}) : {};
  const m = Object.assign({}, g, dWeg ? {} : d, { id: GOED, nr: '0701', terug: nu });
  if (!dWeg && g.uren != null && (d.uren == null || g.uren > d.uren)) { m.uren = g.uren; m.urenT = g.urenT; }
  const van = String(v[dWeg ? iG : iD][3]);
  sh.getRange(iG + 1, 1, 1, KOP.length).setValues([[GOED, 'machine', m.nr + ' ' + m.naam + ' (' + (m.cat || 'Trekkers') + ')', van, nu, new Date(), '', JSON.stringify(m)]]);
  log.push('Teruggezet: 0701 ' + m.naam + ' (' + (m.uren != null ? m.uren + ' uur' : 'geen urenstand') + ', chassis ' + (m.chassis || '-') + ')');
  // 2. de dubbele weg (de gegevens blijven in de rij staan)
  if (!dWeg) { sh.getRange(iD + 1, 5, 1, 3).setValues([[nu + 1, new Date(), 'verwijderd']]); log.push('Weggehaald: de dubbele ' + DUBBEL + ' (' + (d.naam || '') + ')'); }
  // 3. beurten, storingen en keuringen van allebei bij n0701, met een nieuw tijdstip
  const tel = {};
  for (let i = 1; i < v.length; i++) {
    const soort = String(v[i][1]);
    if (['onderhoud', 'storing', 'keuring'].indexOf(soort) < 0 || String(v[i][6]).trim()) continue;
    const x = lees(i); if (!x || (x.machineId !== GOED && x.machineId !== DUBBEL)) continue;
    x.machineId = GOED;
    sh.getRange(i + 1, 5, 1, 4).setValues([[nu + 1 + i, new Date(), '', JSON.stringify(x)]]);
    tel[soort] = (tel[soort] || 0) + 1;
  }
  log.push('Bij 0701: ' + (tel.onderhoud || 0) + ' beurten/reparaties, ' + (tel.storing || 0) + ' storingen, ' + (tel.keuring || 0) + ' keuringen.');
  overzicht_();
  Logger.log(log.join('\n'));
}
function fotosOpruimen() {
  const v = blad_(BLAD, KOP).getDataRange().getValues(), nodig = {};
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][6]).trim()) continue; // weggehaald: foto's mogen weg (storingen, beurten/reparaties en machines)
    try { (JSON.parse(String(v[i][7])).fotos || []).forEach(function (f) { nodig[f] = true; }); } catch (x) {}
  }
  // hoofdmap en de machinemappen; het id staat achteraan in de naam (f_abc.jpg of "... - f_abc.jpg")
  const map = fotoMap_(), mappen = [map], sub = map.getFolders(), weg = {};
  while (sub.hasNext()) mappen.push(sub.next());
  let n = 0;
  mappen.forEach(function (mp) {
    const it = mp.getFiles();
    while (it.hasNext()) {
      const f = it.next(), m = /(?:^| )(f_[A-Za-z0-9_]+)\.jpg$/.exec(f.getName());
      if (m && !nodig[m[1]]) { f.setTrashed(true); weg[m[1]] = true; n++; }
    }
  });
  const fd = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FDBLAD); // regels van weggegooide foto's eruit
  if (fd && n) {
    const v = fd.getDataRange().getValues(), hou = v.filter(function (r, i) { return i === 0 || !weg[r[0]]; });
    if (hou.length < v.length) { fd.clearContents(); fd.getRange(1, 1, hou.length, 3).setValues(hou.map(function (r) { return [r[0], r[1], r[2] || '']; })); }
  }
  Logger.log(n + " foto's naar de prullenbak.");
}

// ---------- Overzicht: blad "open storingen" ----------
function overzicht_() {
  try {
    const v = blad_(BLAD, KOP).getDataRange().getValues(), machines = {}, open = [];
    const leesData = function (r) { try { return JSON.parse(String(r[7])); } catch (x) { return null; } };
    for (let i = 1; i < v.length; i++) {
      const r = v[i];
      if (!r[0] || String(r[6]).trim() || String(r[1]) !== 'machine') continue;
      const d = leesData(r); if (d) machines[String(r[0])] = d.naam || '';
    }
    for (let i = 1; i < v.length; i++) {
      const r = v[i];
      if (!r[0] || String(r[6]).trim() || String(r[1]) !== 'storing') continue;
      const d = leesData(r); if (!d || d.status === 'klaar') continue;
      open.push([tekst_(d.machineId ? (machines[d.machineId] || '?') : (d.machineVrij || 'Overig')), tekst_(d.tekst || ''), d.prio === 'dringend' ? 'dringend' : 'als er tijd is',
        tekst_(d.door || ''), d.t ? new Date(d.t) : '', (d.fotos || []).length]);
    }
    open.sort(function (a, b) { return (a[2] === 'dringend' ? 0 : 1) - (b[2] === 'dringend' ? 0 : 1) || String(a[0]).localeCompare(String(b[0])); });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName('open storingen');
    if (!sh) { sh = ss.insertSheet('open storingen'); sh.setFrozenRows(1); sh.setColumnWidth(1, 200); sh.setColumnWidth(2, 420); sh.setColumnWidth(3, 110); sh.setColumnWidth(4, 110); sh.setColumnWidth(5, 140); }
    sh.clearContents();
    const alles = [['machine', 'storing', 'hoe dringend', 'gemeld door', 'gemeld op', "foto's"]].concat(open.length ? open : [['(niks open)', '', '', '', '', '']]);
    sh.getRange(1, 1, alles.length, 6).setValues(alles);
  } catch (x) { /* het overzicht mag het bijwerken nooit tegenhouden */ }
}
// Met de hand starten vanuit de editor (eerste keer, of als je het blad kwijt bent)
function overzichtNu() { overzicht_(); }
// Jij past iets aan in blad "data" (bv. kolom weg): tijdstip bijwerken zodat de telefoons het overnemen, en overzicht vernieuwen.
function onEdit(e) {
  if (!e || !e.range || e.range.getSheet().getName() !== BLAD || e.range.getRow() < 2) return;
  if (e.range.getColumn() <= 7 && e.range.getLastColumn() >= 7) {
    const sh = e.range.getSheet();
    for (let n = e.range.getRow(); n <= e.range.getLastRow(); n++) {
      const nu = Date.now();
      sh.getRange(n, 5).setValue(nu);
      // "weg" leeggemaakt = met de hand teruggezet: terug-stempel in de gegevens, dan neemt elke telefoon het over
      // (ook een die het weghalen nog onthoudt) en haalt niemand hem meteen weer weg
      const r = sh.getRange(n, 7, 1, 2).getValues()[0];
      if (!String(r[0]).trim() && String(r[1]).trim()) {
        try { const d = JSON.parse(String(r[1])); d.terug = nu; sh.getRange(n, 8).setValue(JSON.stringify(d)); } catch (x) {}
      }
    }
  }
  overzicht_();
}

// ---------- Pushmeldingen ----------
const DAG = 86400000;
const TELBLAD = 'telefoons';
const TELKOP = ['apparaat', 'naam', 'endpoint', 'p256dh', 'auth', 'dringend', 'keuring', 'bijgewerkt', 'dagen', 'laatste push', 'uur', 'schatting', 'week', 'soort'];
// Naam met wat voor apparaat het is (soort komt mee bij het aanmelden; oudere app: leeg tot hij zich opnieuw aanmeldt)
function telNaam_(r) { return String(r[1] || r[0]) + (r[13] ? ' (' + r[13] + ')' : ''); }
// week: op welke dag (1 = ma ... 7 = zo) het overzicht komt van alles wat te laat is; 'dag' = elke dag; leeg = maandag, 'nee' = nooit
function weekDag_(r) { const w = String(r[12] == null ? '' : r[12]).trim(); return w === 'nee' ? '' : /^([1-7]|dag)$/.test(w) ? w : '1'; }
function wilOverzicht_(week, dag) { return !!week && (week === 'dag' || dag === '*' || week === dag); }
// schatting: 'ja' (of leeg) = onderhoud rekenen met een geschatte urenstand van nu als de stand oud is; 'nee' = met de stand zelf
function variant_(r) { return String(r[11] == null ? '' : r[11]).trim() === 'nee' ? 'zonder' : 'met'; }
// uur: hoe laat de ochtendmelding komt: een heel uur (7) of een kwartier ("7:15"); leeg = 7:00. Werkt pas als de trigger
// vaker draait (meldingenInstellen zet ELK_UUR); met de oude trigger (één keer om 7 uur) krijgt iedereen hem dan.
// Vanaf die tijd: de eerste run daarna pusht (de trigger loopt elk kwartier op een minuut die Google kiest).
function tijdMin_(v) { // minuten na middernacht
  if (v instanceof Date) { const t = Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'H:mm').split(':'); return Number(t[0]) * 60 + Math.round(Number(t[1]) / 15) * 15; }
  const m = /^(\d{1,2})(?:[:.](\d{1,2}))?$/.exec(String(v == null ? '' : v).trim());
  if (!m || Number(m[1]) > 23) return 7 * 60;
  return Number(m[1]) * 60 + Math.min(45, Math.round(Number(m[2] || 0) / 15) * 15);
}
function nuMin_() { const t = Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'H:m').split(':'); return Number(t[0]) * 60 + Number(t[1]); }
// Stille uren: tussen 19:00 en 6:30 geen pushmeldingen (niemand wakker maken). Een dringende storing in die tijd komt om 6:30.
const STIL_TOT = 6 * 60 + 30, STIL_VANAF = 19 * 60;
function stil_() { const n = nuMin_(); return n < STIL_TOT || n >= STIL_VANAF; }
function telTijd_(r) { return Math.min(STIL_VANAF, Math.max(STIL_TOT, tijdMin_(r[10]))); } // oude tijden (5:00-22:00) binnen de grenzen
function uurOk_(r) {
  if (stil_()) return false;
  if (PropertiesService.getScriptProperties().getProperty('ELK_UUR') !== '1') return true;
  const n = nuMin_(), t = telTijd_(r);
  // de trigger draait elk kwartier op een minuut die Google kiest (bv. :12, :27, :42, :57): de run die het dichtst bij de tijd
  // valt pusht, dus tot 7 minuten ervoor; tot 3 uur erna (lukte de push niet, dan niet de hele dag elk kwartier opnieuw)
  return n >= Math.max(STIL_TOT, t - 7) && n < t + 180;
}
// Wat de app stuurt (getal = heel uur, of "7:15") netjes voor de sheet: heel uur als getal, anders tekst met ' ervoor
function tijdCel_(u) {
  if (/^\d{1,2}$/.test(String(u)) && Number(u) < 24) return Number(u);
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(u || ''));
  if (!m || Number(m[1]) > 23 || [0, 15, 30, 45].indexOf(Number(m[2])) < 0) return 7;
  return Number(m[2]) ? "'" + Number(m[1]) + ':' + m[2] : Number(m[1]);
}
// dagen: cijfers 1 (ma) t/m 7 (zo) waarop deze telefoon meldingen wil; leeg = elke dag
function vandaagDag_() { return Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'u'); }
function dagOk_(r) { const d = String(r[8] || '').trim(); return !d || d.indexOf(vandaagDag_()) >= 0; }
function telBlad_() { // oudere bladen hebben nog niet alle kolommen in de kop
  const sh = blad_(TELBLAD, TELKOP);
  if (sh.getRange(1, 1, 1, TELKOP.length).getValues()[0].join('|') !== TELKOP.join('|')) sh.getRange(1, 1, 1, TELKOP.length).setValues([TELKOP]);
  return sh;
}
const SITE_URL = 'https://johndeere6110.github.io/werkplaatsbord/';

// Eén keer met de hand uitvoeren: geeft het script toestemming om meldingen te versturen en zet de ochtendcontrole aan.
function meldingenInstellen() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dagelijks') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dagelijks').timeBased().everyMinutes(15).create(); // elk kwartier: iedereen krijgt hem op zijn eigen tijd
  PropertiesService.getScriptProperties().setProperty('ELK_UUR', '1');
  vapid_(); blad_(TELBLAD, TELKOP);
  Logger.log('Klaar: elk kwartier een controle, iedereen krijgt de melding op zijn eigen tijd. Implementeer nu een nieuwe versie (zie handleiding).');
}

function abonneer_(app, a) {
  if (!/^a_[A-Za-z0-9]{4,40}$/.test(app) || !a || !/^https:\/\/[^\s"]{10,800}$/.test(String(a.endpoint || ''))) return { ok: false, fout: 'abonnement' };
  const sh = telBlad_(), v = sh.getDataRange().getValues();
  const dagen = /^[1-7]{1,7}$/.test(String(a.dagen || '')) ? String(a.dagen) : '1234567';
  const uur = tijdCel_(a.uur);
  const rij = [app, tekst_(String(a.naam || '').slice(0, 40)), String(a.endpoint), String(a.p256dh || '').slice(0, 200), String(a.auth || '').slice(0, 100),
    a.dringend ? 'ja' : 'nee', a.keuring ? 'ja' : 'nee', new Date(), dagen, Date.now(), uur, a.schatting === false ? 'nee' : 'ja',
    /^([1-7]|dag|nee)$/.test(String(a.week)) ? String(a.week) : '1', /^(pc|telefoon|tablet)$/.test(String(a.soort)) ? String(a.soort) : ''];
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === app) { rij[9] = Number(v[i][9]) || Date.now(); sh.getRange(i + 1, 1, 1, TELKOP.length).setValues([rij]); return { ok: true }; }
  sh.appendRow(rij);
  return { ok: true };
}
function afmelden_(app) {
  const sh = blad_(TELBLAD, TELKOP), v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === app) sh.deleteRow(i + 1);
  return { ok: true };
}
function telefoon_(app) {
  const v = blad_(TELBLAD, TELKOP).getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === app) return { dringend: String(v[i][5]) === 'ja', keuring: String(v[i][6]) === 'ja', variant: variant_(v[i]), week: weekDag_(v[i]), rij: v[i] };
  return null;
}
function testmelding_(app) {
  if (!telefoon_(app)) return { ok: false, fout: 'geen abonnement' };
  bericht_({ soort: 'test', voor: app, titel: 'Werkplaatsbord', tekst: 'Testmelding: meldingen werken op deze telefoon.' });
  const codes = pushNaar_(function (r) { return String(r[0]) === app; }, 'Testmelding');
  return { ok: true, status: codes[0] || 0 };
}

// Berichten: de laatste paar, een week lang (scripteigenschap BERICHTEN). De telefoon haalt op wat voor hem is.
function bericht_(b) {
  const props = PropertiesService.getScriptProperties(), nu = Date.now();
  let l = []; try { l = JSON.parse(props.getProperty('BERICHTEN') || '[]'); } catch (x) {}
  b.id = 'b' + nu.toString(36) + Math.floor(Math.random() * 1e6).toString(36); b.t = nu;
  b.titel = String(b.titel || '').slice(0, 80); b.tekst = String(b.tekst || '').slice(0, b.soort === 'week' ? 900 : 300);
  l.push(b);
  l = l.filter(function (x) { return nu - x.t < 7 * DAG; }).slice(-15);
  while (l.length > 1 && JSON.stringify(l).length > 8500) l.shift(); // een scripteigenschap mag niet groter dan 9 kB
  props.setProperty('BERICHTEN', JSON.stringify(l));
  return b;
}
// Wanneer een bericht voor telefoon-rij r zichtbaar wordt. De ochtendberichten (keuringen/onderhoud, overzicht) maakt het
// script om ±4:00, maar elke telefoon krijgt ze pas op zijn eigen tijd (tot 7 min ervoor, zoals uurOk_). Anders liet een
// dringende storing om 6:30 ze al zien, en kwam er op de eigen tijd niks meer. Dringend en testmeldingen: meteen.
function zichtbaar_(b, r, elkUur) {
  if (b.soort === 'dringend' || b.voor || !r || !elkUur) return b.t;
  const hm = Utilities.formatDate(new Date(b.t), 'Europe/Amsterdam', 'H:m').split(':');
  const begin = b.t - (b.t % 60000) - (Number(hm[0]) * 60 + Number(hm[1])) * 60000; // middernacht van die dag
  const t = telTijd_(r);
  return Math.max(b.t, begin + Math.max(STIL_TOT, t - 7) * 60000);
}
function berichtenVoor_(app, sinds) {
  const tel = telefoon_(app), nu = Date.now(), elk = PropertiesService.getScriptProperties().getProperty('ELK_UUR') === '1';
  let l = []; try { l = JSON.parse(PropertiesService.getScriptProperties().getProperty('BERICHTEN') || '[]'); } catch (x) {}
  // t = wanneer hij voor deze telefoon zichtbaar wordt (de service worker onthoudt de hoogste t als "laatst")
  l = l.map(function (b) { const z = zichtbaar_(b, tel && tel.rij, elk); return z === b.t ? b : Object.assign({}, b, { t: z }); });
  l = l.filter(function (b) {
    if (b.t <= sinds || b.t > nu) return false;
    if (b.voor) return b.voor === app;
    if (!tel) return false;
    if (b.variant && b.variant !== tel.variant) return false;
    if (b.soort === 'week') return tel.keuring && wilOverzicht_(tel.week, b.dag);
    return b.soort === 'dringend' ? tel.dringend && b.niet !== app : tel.keuring;
  });
  // van het overzicht alleen het nieuwste (wie een paar dagen niks kreeg, krijgt er niet een hele rij)
  const lw = l.filter(function (b) { return b.soort === 'week'; }).pop();
  l = l.filter(function (b) { return b.soort !== 'week' || b === lw; });
  return { ok: true, berichten: l, nu: Date.now() };
}

function meldDringend_(lijst, app, v) {
  const machines = {};
  for (let i = 1; i < v.length; i++) if (String(v[i][1]) === 'machine') { try { machines[String(v[i][0])] = JSON.parse(String(v[i][7])).naam; } catch (x) {} }
  const titels = [];
  lijst.forEach(function (d) {
    const naam = d.machineId ? (machines[d.machineId] || 'Machine') : (d.machineVrij || 'Overig');
    titels.push('Dringend: ' + naam);
    bericht_({ soort: 'dringend', niet: app, titel: 'Dringend: ' + naam, tekst: (d.tekst || '') + (d.door ? ' (' + d.door + ')' : ''), stil: stil_() || undefined });
  });
  if (stil_()) return; // stille uren: pushRonde_ stuurt hem om 6:30
  const wat = titels.join(' | ');
  pushNaar_(function (r) { return String(r[5]) === 'ja' && String(r[0]) !== app && dagOk_(r); }, wat);
}

// Elke ochtend (trigger van meldingenInstellen): keuringen die gaan verlopen en onderhoud dat te laat is.
// Per keuring een melding bij de eerste waarschuwing, 14 en 7 dagen van tevoren, de dag ervoor, op de dag zelf en als hij verlopen is.
// De trigger draait elk kwartier. Het rekenwerk (en de backup) één keer per dag, in de eerste run vanaf REKEN_UUR die het
// vandaag nog niet deed; mislukt die, dan doet de volgende het. Elke run: tijdstip onthouden (de app waarschuwt als het
// stilvalt) en pushen naar wie aan de beurt is.
const REKEN_UUR = 4;
function dagelijks() {
  const props = PropertiesService.getScriptProperties(), vandaag = String(dagNr_(Date.now()));
  props.setProperty('DAGELIJKS_T', String(Date.now()));
  if (Math.floor(nuMin_() / 60) >= REKEN_UUR) {
    if (props.getProperty('BEREKEND') !== vandaag) { rekenen_(props); props.setProperty('BEREKEND', vandaag); }
    if (props.getProperty('BACKUP_GEMAAKT') !== vandaag) {
      try { backup_(); props.setProperty('BACKUP_GEMAAKT', vandaag); } catch (e) { Logger.log('Backup lukte niet: ' + e); }
    }
    if (props.getProperty('GEORDEND') !== vandaag) { // foto's en rapporten in de machinemappen; lukt het niet in één run, dan de volgende
      try { if (ordenen_()) props.setProperty('GEORDEND', vandaag); } catch (e) { Logger.log('Ordenen lukte niet: ' + e); }
    }
  }
  pushRonde_(props);
}
function rekenen_(props) {
  const x = bereken_();
  props.setProperty('GEMELD', JSON.stringify(x.nieuw));
  const regels = x.regels, met = x.met, zonder = x.zonder;
  const stuur = function (l, variant) {
    if (!l.length) return;
    const b = { soort: 'keuring', titel: l.length === 1 ? 'Werkplaats: let op' : 'Werkplaats: ' + l.length + ' dingen', tekst: l.join('\n') };
    if (variant) b.variant = variant;
    bericht_(b);
  };
  if (met.join('\n') === zonder.join('\n')) stuur(regels.concat(met)); // geen verschil: één bericht voor iedereen
  else { stuur(regels.concat(met), 'met'); stuur(regels.concat(zonder), 'zonder'); }
  // Weekoverzicht: alleen als er een telefoon is die hem vandaag wil
  const dagW = vandaagDag_();
  const wil = telBlad_().getDataRange().getValues().slice(1).some(function (r) { return r[0] && String(r[6]) === 'ja' && wilOverzicht_(weekDag_(r), dagW); });
  if (wil) weekoverzicht_(x.weekK, x.weekMet, x.weekZonder, dagW);
}
function pushRonde_(props) {
  // Elke telefoon die vandaag aan staat en nog berichten heeft die hij niet kreeg (ook van zijn vrije dagen) krijgt een push
  let l = []; try { l = JSON.parse(props.getProperty('BERICHTEN') || '[]'); } catch (e) {}
  const nu = Date.now(), elk = props.getProperty('ELK_UUR') === '1';
  if (stil_()) return;
  pushNaar_(function (r) {
    if (!dagOk_(r)) return false;
    const sinds = Number(r[9]) || (nu - DAG), app = String(r[0]);
    // dringende storingen uit de stille uren: in de eerste run vanaf 6:30, wat de eigen tijd ook is
    const nacht = String(r[5]) === 'ja' ? l.filter(function (b) { return b.stil && b.soort === 'dringend' && b.t > sinds && b.niet !== app; }) : [];
    const voorHem = !uurOk_(r) ? nacht : l.filter(function (b) { const z = zichtbaar_(b, r, elk); return z > sinds && z <= nu && !b.voor && (!b.variant || b.variant === variant_(r)) && (b.soort === 'dringend' ? String(r[5]) === 'ja' && b.niet !== app : b.soort === 'week' ? String(r[6]) === 'ja' && wilOverzicht_(weekDag_(r), b.dag) : String(r[6]) === 'ja'); });
    return voorHem.length ? voorHem.map(function (b) { return b.titel; }).join(' | ') : false; // tekst = wat er in het meldingenlog komt
  });
}
// ---------- Backup: elke nacht blad data als CSV in de map "Werkplaatsbord backups" ----------
// Geen kopie van de hele spreadsheet: dan gaat het script mee, en een nieuwe spreadsheet maken mag het script niet
// (@OnlyCurrentDoc). Openen: in Drive rechtsklikken > Openen met > Google Spreadsheets.
// Bewaard: de laatste 14 dagen en van elke maand de backup van de 1e.
const BACKUPMAP = 'Werkplaatsbord backups';
function backup_() {
  const props = PropertiesService.getScriptProperties();
  let map = null;
  const id = props.getProperty('BACKUPMAP_ID');
  if (id) { try { map = DriveApp.getFolderById(id); if (map.isTrashed()) map = null; } catch (x) { map = null; } }
  if (!map) { const it = DriveApp.getFoldersByName(BACKUPMAP); map = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUPMAP); props.setProperty('BACKUPMAP_ID', map.getId()); }
  const datum = Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'yyyy-MM-dd'), naam = 'Werkplaatsbord backup ' + datum + '.csv';
  const cel = function (x) {
    const t = x instanceof Date ? Utilities.formatDate(x, 'Europe/Amsterdam', 'yyyy-MM-dd HH:mm:ss') : String(x == null ? '' : x);
    return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const csv = blad_(BLAD, KOP).getDataRange().getValues().map(function (r) { return r.map(cel).join(','); }).join('\r\n');
  const oud = map.getFilesByName(naam); while (oud.hasNext()) oud.next().setTrashed(true); // vandaag al eens gemaakt
  map.createFile(Utilities.newBlob(csv, 'text/csv', naam));
  // Opruimen
  const grens = Utilities.formatDate(new Date(Date.now() - 14 * DAG), 'Europe/Amsterdam', 'yyyy-MM-dd'), it = map.getFiles();
  while (it.hasNext()) {
    const f = it.next(), m = /^Werkplaatsbord backup (\d{4}-\d{2}-(\d{2}))\.csv$/.exec(f.getName());
    if (m && m[1] < grens && m[2] !== '01') f.setTrashed(true);
  }
}
// Uitproberen: kies deze functie en klik op Uitvoeren.
function backupNu() { backup_(); Logger.log('Backup gemaakt in de map "' + BACKUPMAP + '".'); }

// Wat er te melden is: nieuwe stappen (keuring bijna verlopen, onderhoud binnenkort / te laat; nieuw = wat al gemeld is)
// en voor het weekoverzicht alles wat nu te laat is
function bereken_() {
  const v = blad_(BLAD, KOP).getDataRange().getValues(), machines = {}, onderhoud = {}, keuringen = [], metingen = {};
  for (let i = 1; i < v.length; i++) {
    const r = v[i]; if (!r[0] || String(r[6]).trim()) continue;
    let d; try { d = JSON.parse(String(r[7])); } catch (x) { continue; }
    const s = String(r[1]);
    if ((s === 'onderhoud' || s === 'storing') && d.machineId && d.uren != null && d.t) (metingen[d.machineId] = metingen[d.machineId] || []).push({ t: Number(d.t), u: Number(d.uren) });
    if (s === 'machine') machines[d.id] = d;
    else if (s === 'onderhoud' && d.soort !== 'reparatie') (onderhoud[d.machineId] = onderhoud[d.machineId] || []).push(d); // reparatie telt niet als beurt
    else if (s === 'keuring') keuringen.push(d);
  }
  const props = PropertiesService.getScriptProperties(), vandaag = dagNr_(Date.now()), nieuw = {}, regels = [], met = [], zonder = [];
  const weekK = [], weekMet = [], weekZonder = []; // weekoverzicht: alles wat nu te laat is (ook al eerder gemeld)
  let oud = {}; try { oud = JSON.parse(props.getProperty('GEMELD') || '{}'); } catch (x) {}
  const melden = function (sleutel, stap, tekst, lijst) {
    const vorige = oud[sleutel];
    nieuw[sleutel] = vorige == null ? stap : Math.min(vorige, stap);
    if (vorige == null || stap < vorige) (lijst || regels).push(tekst);
  };
  keuringen.sort(function (a, b) { return a.tot - b.tot; }).forEach(function (k) {
    const m = machines[k.machineId]; if (!m || m.archief || !k.tot) return;
    const d = dagNr_(k.tot) - vandaag, voor = k.vooraf == null ? 30 : Number(k.vooraf);
    if (d > voor) return;
    const stap = d < 0 ? -1 : d === 0 ? 0 : d === 1 ? 1 : d <= 7 ? 7 : d <= 14 ? 14 : 99;
    if (d < 0) weekK.push(m.naam + ': ' + k.soort + ' verlopen (' + datum_(k.tot) + ')');
    melden(k.id + '|' + k.tot, stap, m.naam + ': ' + k.soort + ' ' + (d < 0 ? 'is verlopen' : d === 0 ? 'verloopt vandaag' : d === 1 ? 'verloopt morgen' : 'verloopt over ' + d + ' dagen') + ' (' + datum_(k.tot) + ')');
  });
  Object.keys(machines).forEach(function (id) {
    const m = machines[id], iv = m.interval || {};
    if (m.archief) return; // ingeruild / niet meer in gebruik
    if (!iv.uren && !iv.maanden) return;
    const l = (onderhoud[id] || []).sort(function (a, b) { return b.t - a.t; })[0]; if (!l) return;
    const sch = iv.uren && l.uren != null ? schatting_(m, metingen[id] || []) : null;
    // twee keer: met de geschatte stand van nu (als die er is) en met de stand zelf; elke telefoon krijgt zijn eigen keuze
    [['met', sch, met], ['zonder', null, zonder]].forEach(function (x) {
      const s = x[1]; let lvl = 2; const delen = [];
      if (iv.uren && m.uren != null && l.uren != null) {
        const rest = s ? Math.round((l.uren + iv.uren - s.nu) / 10) * 10 : Math.round(l.uren + iv.uren - m.uren), g = s ? '± ' : '', gs = s ? ' (geschat)' : '';
        const eh = m.km ? ' km' : ' uur';
        delen.push(rest >= 0 ? 'nog ' + g + rest + eh + gs : g + (-rest) + eh + ' over tijd' + gs);
        lvl = Math.min(lvl, rest < 0 ? 0 : rest <= Math.max(m.km ? 1500 : 50, s ? s.perDag * 14 : 0) ? 1 : 2);
      }
      if (iv.maanden) {
        const dt = new Date(l.t); dt.setMonth(dt.getMonth() + Number(iv.maanden));
        const d = dagNr_(dt.getTime()) - vandaag;
        delen.push(d >= 0 ? 'over ' + d + ' dagen' : (-d) + ' dagen te laat'); lvl = Math.min(lvl, d < 0 ? 0 : d <= 30 ? 1 : 2);
      }
      if (lvl < 2) melden((x[0] === 'met' ? 'os|' : 'o|') + id + '|' + l.id, lvl, m.naam + ': onderhoud ' + (lvl === 0 ? 'te laat' : 'binnenkort') + ' (' + delen.join(' of ') + ')', x[2]);
      if (lvl === 0) (x[0] === 'met' ? weekMet : weekZonder).push(m.naam + ': ' + delen.filter(function (t) { return /over tijd|te laat/.test(t); }).join(' en '));
    });
  });
  return { nieuw: nieuw, regels: regels, met: met, zonder: zonder, weekK: weekK, weekMet: weekMet, weekZonder: weekZonder };
}
function weekoverzicht_(weekK, weekMet, weekZonder, dag) {
  const maak = function (l, variant) {
    if (!l.length) return;
    const b = { soort: 'week', dag: dag, titel: 'Werkplaats: ' + l.length + ' te laat (overzicht)', tekst: l.join('\n') };
    if (variant) b.variant = variant;
    bericht_(b);
  };
  const a = weekK.concat(weekMet), z = weekK.concat(weekZonder);
  if (a.join('\n') === z.join('\n')) maak(a); else { maak(a, 'met'); maak(z, 'zonder'); }
}
// Uitproberen: kies deze functie en klik op Uitvoeren. Stuurt het weekoverzicht nu naar elke telefoon met keuringen/onderhoud aan.
function weekoverzichtNu() {
  const voor = Date.now(), x = bereken_();               // GEMELD blijft zoals het was
  weekoverzicht_(x.weekK, x.weekMet, x.weekZonder, '*');  // '*' = voor iedereen, welke dag hij ook koos
  let l = []; try { l = JSON.parse(PropertiesService.getScriptProperties().getProperty('BERICHTEN') || '[]'); } catch (e) {}
  const nieuw = l.filter(function (b) { return b.soort === 'week' && b.t >= voor; });
  if (!nieuw.length) { Logger.log('Er is niks te laat: geen weekoverzicht.'); return; }
  const codes = pushNaar_(function (r) { return String(r[6]) === 'ja' && !!weekDag_(r); }, 'Overzicht (weekoverzichtNu, met de hand)'); // niet wie het overzicht uit heeft
  Logger.log('Weekoverzicht verstuurd naar ' + codes.length + ' telefoon(s):\n' + nieuw.map(function (b) { return b.titel + '\n' + b.tekst; }).join('\n---\n'));
}
// Gemiddeld gebruik (uren per dag) uit de metingen van de laatste 2 jaar, na een eventuele vervangen urenklok; met jaargetijden
// (zelfde periode vorig jaar) als de metingen dat dekken; zelfde als in de app. perDag = verwacht gebruik de komende 2 weken.
// Is de stand ouder dan een week: geschatte stand van nu. Tijdstip van de stand: urenT, anders de nieuwste meting met precies die stand.
function schatting_(m, metingen) {
  if (m.uren == null) return null;
  let ud = Number(m.urenT) || 0;
  if (!ud) metingen.forEach(function (x) { if (x.u === Number(m.uren) && x.t > ud) ud = x.t; });
  if (!ud || Date.now() - ud < 7 * DAG) return null;
  const pt = metingen.concat([{ t: ud, u: Number(m.uren) }]).sort(function (a, b) { return a.t - b.t; });
  let start = 0; for (let i = 1; i < pt.length; i++) if (pt[i].u < pt[i - 1].u) start = i;
  const l = pt.slice(start); if (l.length < 2) return null;
  const eind = l[l.length - 1];
  const begin = l.filter(function (x) { return eind.t - x.t <= 730 * DAG && eind.t - x.t >= 60 * DAG; })[0] || l[0];
  const dg = (eind.t - begin.t) / DAG, gem = (eind.u - begin.u) / dg;
  if (!(dg >= 60 && gem > 0 && gem < (m.km ? 2000 : 24))) return null; // km: auto's
  // jaargetijden: de uren uit dezelfde periode vorig jaar (of twee jaar terug), als de metingen dat dekken
  const op = function (t) {
    for (let i = 1; i < l.length; i++) if (l[i - 1].t <= t && t <= l[i].t) return l[i].t === l[i - 1].t ? l[i].u : l[i - 1].u + (l[i].u - l[i - 1].u) * (t - l[i - 1].t) / (l[i].t - l[i - 1].t);
    return null;
  };
  const nu = Date.now(), dagen = (nu - ud) / DAG, jaren = [365, 730];
  for (let j = 0; j < jaren.length; j++) {
    const a = op(ud - jaren[j] * DAG), b = op(nu - jaren[j] * DAG), c = op(nu - (jaren[j] - 14) * DAG);
    if (a == null || b == null || b < a) continue;
    return { nu: Math.round(Number(m.uren) + (b - a)), perDag: c != null && c >= b ? (c - b) / 14 : (b - a) / dagen };
  }
  return { nu: Math.round(Number(m.uren) + gem * dagen), perDag: gem };
}
function dagNr_(ts) { return Math.round(Date.parse(Utilities.formatDate(new Date(ts), 'Europe/Amsterdam', 'yyyy-MM-dd') + 'T00:00:00Z') / DAG); }
function datum_(ts) { return Utilities.formatDate(new Date(ts), 'Europe/Amsterdam', 'd-M-yyyy'); }

// Lege push naar de telefoons waarvoor wie(rij) true geeft. Weg-abonnementen (404/410) worden opgeruimd.
// wie(r) geeft true/false, of een tekst met wat hij krijgt (voor het meldingenlog); anders staat daar wat.
function pushNaar_(wie, wat) {
  const sh = telBlad_(), v = sh.getDataRange().getValues(), doelen = [], nee = nietToegelaten_();
  for (let i = v.length - 1; i >= 1; i--) {
    if (!v[i][0] || !v[i][2] || nee[String(v[i][0]).trim()]) continue;
    const w = wie(v[i]);
    if (w) doelen.push({ rij: i + 1, endpoint: String(v[i][2]), naam: telNaam_(v[i]), wat: typeof w === 'string' ? w : (wat || '') });
  }
  if (!doelen.length) return [];
  const sl = vapid_(), jwt = {};
  const verzoeken = doelen.map(function (t) {
    const aud = t.endpoint.match(/^https:\/\/[^\/]+/)[0];
    jwt[aud] = jwt[aud] || vapidJwt_(aud, sl);
    return { url: t.endpoint, method: 'post', payload: '', muteHttpExceptions: true,
      headers: { Authorization: 'vapid t=' + jwt[aud] + ', k=' + sl.pub, TTL: '86400', Urgency: 'high' } };
  });
  const codes = UrlFetchApp.fetchAll(verzoeken).map(function (r) { return r.getResponseCode(); });
  doelen.forEach(function (t, i) { if (codes[i] >= 200 && codes[i] < 300) sh.getRange(t.rij, 10).setValue(Date.now()); }); // laatste push
  doelen.forEach(function (t, i) { if (codes[i] === 404 || codes[i] === 410) sh.deleteRow(t.rij); }); // van onder naar boven
  const nu = new Date();
  logPush_(doelen.map(function (t, i) {
    const c = codes[i], ok = c >= 200 && c < 300 ? 'ja' : c === 404 || c === 410 ? 'nee: telefoon afgemeld (' + c + '), regel weg' : 'nee (' + c + ')';
    return [nu, tekst_(t.naam), tekst_(t.wat), ok];
  }));
  return codes;
}
// Met de hand uitvoeren: per telefoon waarom hij wel/geen ochtendmelding krijgt (dezelfde regels als pushRonde_).
function meldingenUitleg() {
  const props = PropertiesService.getScriptProperties(), nu = Date.now(), elk = props.getProperty('ELK_UUR') === '1';
  const fmt = function (t) { return Number(t) ? Utilities.formatDate(new Date(Number(t)), 'Europe/Amsterdam', 'EEE d-M H:mm') : '-'; };
  const hm = function (m) { return Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2); };
  let l = []; try { l = JSON.parse(props.getProperty('BERICHTEN') || '[]'); } catch (e) {}
  const regels = ['Laatste run dagelijks: ' + fmt(props.getProperty('DAGELIJKS_T')) + (elk ? '' : ' (LET OP: ELK_UUR staat niet aan, voer meldingenInstellen uit)'),
    'Vandaag is dag ' + vandaagDag_() + ' (1 = ma). Berichten van de laatste dagen:'];
  l.filter(function (b) { return b.t > nu - 4 * DAG && b.soort !== 'test'; }).forEach(function (b) {
    regels.push('  ' + fmt(b.t) + ' ' + b.soort + (b.dag ? ' (overzicht voor dag ' + b.dag + ')' : '') + (b.variant ? ' [' + b.variant + ']' : '') + (b.stil ? ' [nacht]' : '') + ': ' + b.titel);
  });
  const v = telBlad_().getDataRange().getValues();
  regels.push('Telefoons (' + (v.length - 1) + '):');
  for (let i = 1; i < v.length; i++) {
    const r = v[i]; if (!r[0]) continue;
    const sinds = Number(r[9]) || (nu - DAG), app = String(r[0]), waarom = [];
    if (!r[2]) waarom.push('geen endpoint');
    if (!dagOk_(r)) waarom.push('vandaag staat uit (dagen ' + r[8] + ')');
    if (String(r[6]) !== 'ja') waarom.push('ochtendmelding staat uit');
    const krijgt = l.filter(function (b) {
      const z = zichtbaar_(b, r, elk);
      return z > sinds && !b.voor && (!b.variant || b.variant === variant_(r)) && (b.soort === 'dringend' ? String(r[5]) === 'ja' && b.niet !== app : b.soort === 'week' ? String(r[6]) === 'ja' && wilOverzicht_(weekDag_(r), b.dag) : String(r[6]) === 'ja');
    });
    regels.push('- ' + telNaam_(r) + ': tijd ' + hm(telTijd_(r)) + ', dagen ' + (r[8] || 'alle') + ', overzicht ' + (weekDag_(r) || 'nooit') + ', dringend ' + r[5] + ', laatste push ' + fmt(r[9]) +
      (waarom.length ? ' | GEEN ochtendmelding: ' + waarom.join(', ') : '') + ' | nog niet gekregen: ' + (krijgt.length ? krijgt.map(function (b) { return b.titel + ' (vanaf ' + fmt(zichtbaar_(b, r, elk)) + ')'; }).join('; ') : 'niks'));
  }
  Logger.log(regels.join('\n'));
}
// ---------- Meldingenlog: blad "meldingenlog", nieuwste bovenaan, de laatste 500 ----------
// Tijd = wanneer het script hem verstuurde en Google/Apple hem aannam (gelukt = ja). Kwam hij veel later binnen, dan lag het aan de telefoon.
const LOGBLAD = 'meldingenlog', LOGKOP = ['tijd', 'aan', 'wat', 'gelukt'], LOGMAX = 500;
function logPush_(regels) {
  if (!regels.length) return;
  try {
    const sh = blad_(LOGBLAD, LOGKOP);
    sh.insertRowsAfter(1, regels.length);
    sh.getRange(2, 1, regels.length, LOGKOP.length).setValues(regels);
    sh.getRange(2, 1, regels.length, 1).setNumberFormat('d-m-yyyy H:mm'); // anders zie je alleen de datum
    const teVeel = sh.getLastRow() - 1 - LOGMAX;
    if (teVeel > 0) sh.deleteRows(LOGMAX + 2, teVeel);
  } catch (e) { Logger.log('Meldingenlog lukte niet: ' + e); } // het log mag een push nooit tegenhouden
}

// ---------- VAPID: ECDSA P-256 (ES256) met BigInt; k volgens RFC 6979 (HMAC-SHA256), dus geen toevalsgetal nodig ----------
const B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3);
const EC_P = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
const EC_N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const EC_A = EC_P - B3;
const EC_G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
function ecMod_(a, m) { const r = a % m; return r < B0 ? r + m : r; }
function ecInv_(a, m) {
  let lm = B1, hm = B0, low = ecMod_(a, m), high = m;
  while (low > B1) { const q = high / low, nm = hm - lm * q, nw = high - low * q; hm = lm; high = low; lm = nm; low = nw; }
  return ecMod_(lm, m);
}
function ecAdd_(p, q) {
  if (!p) return q; if (!q) return p;
  let l;
  if (p[0] === q[0]) {
    if (ecMod_(p[1] + q[1], EC_P) === B0) return null;
    l = ecMod_(B3 * p[0] * p[0] + EC_A, EC_P) * ecInv_(B2 * p[1], EC_P);
  } else l = ecMod_(q[1] - p[1], EC_P) * ecInv_(q[0] - p[0], EC_P);
  l = ecMod_(l, EC_P);
  const x = ecMod_(l * l - p[0] - q[0], EC_P);
  return [x, ecMod_(l * (p[0] - x) - p[1], EC_P)];
}
function ecMul_(k, p) { let r = null, a = p; while (k > B0) { if (k & B1) r = ecAdd_(r, a); a = ecAdd_(a, a); k >>= B1; } return r; }
function ub_(b) { return b.map(function (x) { return x & 255; }); }
function sb_(b) { return b.map(function (x) { return x > 127 ? x - 256 : x; }); }
function bigVan_(b) { let h = ''; b.forEach(function (x) { h += (x & 255).toString(16).padStart(2, '0'); }); return BigInt('0x' + (h || '0')); }
function bytesVan_(n, len) { const h = n.toString(16).padStart(len * 2, '0'), r = []; for (let i = 0; i < len; i++) r.push(parseInt(h.substr(i * 2, 2), 16)); return r; }
function sha256_(b) { return ub_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sb_(b))); }
function hmac_(key, data) { return ub_(Utilities.computeHmacSha256Signature(sb_(data), sb_(key))); }
function utf8_(s) { return ub_(Utilities.newBlob(String(s)).getBytes()); }
function b64u_(b) { return Utilities.base64EncodeWebSafe(sb_(b)).replace(/=+$/, ''); }
function ecdsaTeken_(d, bericht) {
  const z = bigVan_(sha256_(bericht)), x = bytesVan_(d, 32), h = bytesVan_(ecMod_(z, EC_N), 32);
  let V = [], K = [];
  for (let i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = hmac_(K, V.concat([0], x, h)); V = hmac_(K, V);
  K = hmac_(K, V.concat([1], x, h)); V = hmac_(K, V);
  for (;;) {
    V = hmac_(K, V);
    const k = bigVan_(V);
    if (k > B0 && k < EC_N) {
      const r = ecMod_(ecMul_(k, EC_G)[0], EC_N);
      if (r !== B0) { const s = ecMod_(ecInv_(k, EC_N) * (z + r * d), EC_N); if (s !== B0) return bytesVan_(r, 32).concat(bytesVan_(s, 32)); }
    }
    K = hmac_(K, V.concat([0])); V = hmac_(K, V);
  }
}
// Sleutelpaar van deze groep, gemaakt bij het eerste gebruik (scripteigenschappen VAPID_D en VAPID_PUB). Niet veranderen:
// dan moeten alle telefoons meldingen opnieuw aanzetten.
function vapid_() {
  const props = PropertiesService.getScriptProperties();
  let d = props.getProperty('VAPID_D'), pub = props.getProperty('VAPID_PUB');
  if (!d || !pub) {
    const lock = LockService.getDocumentLock(); lock.waitLock(20000); // niet het scriptslot: dat kan doPost al hebben
    try {
      d = props.getProperty('VAPID_D'); pub = props.getProperty('VAPID_PUB');
      if (!d || !pub) {
        const zaad = utf8_([Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), Date.now(), Math.random(), Math.random()].join('|'));
        const dn = ecMod_(bigVan_(sha256_(zaad)), EC_N - B1) + B1, Q = ecMul_(dn, EC_G);
        d = dn.toString(16); pub = b64u_([4].concat(bytesVan_(Q[0], 32), bytesVan_(Q[1], 32)));
        props.setProperties({ VAPID_D: d, VAPID_PUB: pub });
      }
    } finally { lock.releaseLock(); }
  }
  return { d: BigInt('0x' + d), pub: pub };
}
function vapidJwt_(aud, sl) {
  const kop = b64u_(utf8_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const inh = b64u_(utf8_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE_URL })));
  return kop + '.' + inh + '.' + b64u_(ecdsaTeken_(sl.d, utf8_(kop + '.' + inh)));
}
