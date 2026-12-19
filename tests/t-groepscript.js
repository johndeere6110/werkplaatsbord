// Het groepsscript (groep/apps-script.gs) zelf, nagebootst in Node: code, whitelist, rollen, samenvoegen, ophalen
// wat veranderd is, foto's, pushmeldingen (VAPID-handtekening) en de ochtendcontrole. Alleen verzonnen gegevens.
const crypto = require("crypto");
const { maak } = require("./groep-harness.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const CODE = "nep-groepscode-123", A = "a_PietTelefoon01", B = "a_KeesTelefoon02", M = "a_WerkplaatsPc003";
const T0 = Date.parse("2026-03-10T09:00:00Z"); // dinsdag 10:00 in Nederland
let nu = T0; const klok = { nu: () => nu };
const metKlok = o => maak(Object.assign({ nu: klok.nu }, o));
const vraag = (G, app, naam, extra) => G.get(Object.assign({ code: CODE, apparaat: app, naam, soort: "telefoon" }, extra || {}));
const stuur = (G, app, naam, body) => G.post(Object.assign({ code: CODE, apparaat: app, naam, soort: "telefoon" }, body));
const rij = (G, id) => (G.blad("data") || []).find(r => r[0] === id);
const machine = { id: "m_nep1", nr: "0100", naam: "Testtrekker 1", cat: "Trekkers", urenteller: true, uren: 1000, interval: { uren: 500, maanden: 12 } };
const storing = (id, extra) => Object.assign({ id, machineId: "m_nep1", tekst: "Slang lekt (test)", prio: "tijd", status: "open", door: "Piet", fotos: [], t: nu }, extra || {});

// ---------- groepscode ----------
{
  const G = metKlok({ props: { GROEPSCODE: CODE } });
  ok(G.get({ code: "fout", apparaat: A }).fout === "code" && G.post({ code: "", apparaat: A, rijen: [] }).fout === "code", "verkeerde of lege groepscode: fout 'code' (GET en POST)");
  ok(G.post("geen json").fout === "json", "kapotte POST: fout 'json'");
  const r = vraag(G, A, "Piet");
  ok(r.ok && Array.isArray(r.rijen) && r.soorten.join() === "storing,machine,onderhoud,keuring" && r.bestanden === true && r.nu === nu, "goede code: ok, soorten, bestanden en nu (klok van het script)");
  ok(r.rollen === false && r.monteur === true, "zonder MONTEURSCODE is iedereen monteur");
  ok(/^[A-Za-z0-9_-]{87}$/.test(r.vapid) && G.props.VAPID_PUB === r.vapid, "VAPID-sleutel gemaakt en in GET");
}

// ---------- foute codes raden ----------
{
  const G = metKlok({ props: { GROEPSCODE: CODE } });
  ok(vraag(G, A, "Piet").ok, "Piet is al toegelaten");
  for (let i = 0; i < 5; i++) G.get({ code: "zelfde-fout", apparaat: "a_Herhaal0001" });
  ok(JSON.parse(G.props.CODEFOUT).p.length === 1, "zelfde apparaat met steeds dezelfde foute code telt één keer");
  ok(!/zelfde-fout/.test(G.props.CODEFOUT), "de foute code zelf staat niet in de scripteigenschap");
  for (let i = 0; i < 9; i++) ok(G.get({ code: "raad" + i, apparaat: "a_Rader" + i + "xyz" }).fout === "code", "foute poging " + (i + 2) + ": fout 'code'");
  ok(G.get({ code: CODE, apparaat: "a_Rader99xyz", naam: "Raad" }).fout === "druk", "na 10 foute pogingen: nieuw apparaat krijgt 'druk', ook met de goede code");
  ok(G.post({ code: CODE, apparaat: "a_Rader99xyz", rijen: [] }).fout === "druk", "ook bij POST");
  ok(!(G.blad("apparaten") || []).some(r => r[0] === "a_Rader99xyz"), "dicht: nieuw apparaat komt niet in blad apparaten");
  ok(vraag(G, A, "Piet").ok, "toegelaten apparaat merkt er niks van");
  ok(G.get({ code: "nog-fout", apparaat: A }).fout === "code", "toegelaten apparaat met foute code: gewoon 'code'");
  nu += 61 * 60000;
  ok(vraag(G, "a_Rader99xyz", "Raad").ok, "na een uur weer open");
  for (let i = 0; i < 10; i++) G.get({ code: "x" + i, apparaat: "a_Nogeen" + i + "xyz" });
  ok(G.get({ code: CODE, apparaat: "a_Laat00001" }).fout === "druk", "weer 10 fout: weer dicht");
  delete G.props.CODEFOUT;
  ok(vraag(G, "a_Laat00001", "Laat").ok, "scripteigenschap CODEFOUT weghalen: meteen weer open");
  nu = T0;
}
{
  const G = metKlok({ props: { GROEPSCODE: CODE, MONTEURSCODE: "nep-monteur-9" } });
  ok(vraag(G, A, "Piet", { monteur: "fout" }).monteur === false && vraag(G, A, "Piet", { monteur: "fout" }).monteur === false, "foute monteurscode: geen monteur");
  ok(JSON.parse(G.props.MONTFOUT).p.length === 1, "steeds dezelfde foute monteurscode telt één keer");
  for (let i = 0; i < 9; i++) vraag(G, A, "Piet", { monteur: "m" + i });
  ok(vraag(G, B, "Kees", { monteur: "nep-monteur-9" }).monteur === false, "na 10 foute monteurscodes: ook de goede code werkt dat uur niet");
  nu += 61 * 60000;
  ok(vraag(G, B, "Kees", { monteur: "nep-monteur-9" }).monteur === true, "na een uur: goede monteurscode werkt weer");
  ok(vraag(G, B, "Kees").monteur === true, "en Kees blijft monteur (blad monteurs)");
  nu = T0;
}

// ---------- whitelist ----------
{
  const G = metKlok({ props: { GROEPSCODE: CODE } });
  ok(vraag(G, M, "Werkplaats").ok, "goedkeuren uit: nieuw apparaat mag meteen");
  ok(stuur(G, M, "Werkplaats", { goedkeuren: true }).goedkeuren === true && G.props.GOEDKEUREN === "1", "monteur zet goedkeuren aan");
  ok(vraag(G, A, "Piet").fout === "wacht", "goedkeuren aan: nieuw apparaat krijgt 'wacht'");
  ok(vraag(G, A, "Piet", { foto: "f_x" }).fout === "wacht" && vraag(G, A, "Piet", { berichten: "0" }).fout === "wacht" && stuur(G, A, "Piet", { rijen: [] }).fout === "wacht", "ook foto's, berichten en POST: 'wacht'");
  const ap = G.blad("apparaten").find(r => r[0] === A);
  ok(ap && ap[1] === "Piet" && ap[2] === "telefoon" && ap[3] === "wacht", "blad apparaten: Piet (telefoon) staat op wacht");
  const lijst = vraag(G, M, "Werkplaats").apparaten || [];
  ok(lijst.some(a => a.id === A && a.toegang === "wacht"), "monteur ziet het wachtende apparaat in GET");
  ok(stuur(G, M, "Werkplaats", { toegang: { id: M, toegang: "nee" } }).fout === "eigen apparaat", "eigen apparaat blokkeren kan niet");
  stuur(G, M, "Werkplaats", { toegang: { id: A, toegang: "ja" } });
  ok(vraag(G, A, "Piet").ok, "toegelaten: Piet mag erin");
  stuur(G, M, "Werkplaats", { toegang: { id: A, toegang: "nee" } });
  ok(vraag(G, A, "Piet").fout === "geblokkeerd", "geblokkeerd: fout 'geblokkeerd'");
  ok(vraag(G, "geen-id", "Oud").fout === "wacht", "zonder geldig apparaat-id en goedkeuren aan: wacht");
}

// ---------- rijen versturen en ophalen ----------
{
  const G = metKlok({ props: { GROEPSCODE: CODE } });
  stuur(G, A, "Piet", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu, omschrijving: "0100 Testtrekker 1", van: "Piet", data: machine }] });
  ok(rij(G, machine.id) && JSON.parse(rij(G, machine.id)[7]).naam === "Testtrekker 1", "machine staat in blad data");
  stuur(G, B, "Kees", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu - 1000, data: Object.assign({}, machine, { naam: "Oud" }) }] });
  ok(JSON.parse(rij(G, machine.id)[7]).naam === "Testtrekker 1", "oudere wijziging (lagere g) wint niet");
  stuur(G, B, "Kees", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu + 1000, data: Object.assign({}, machine, { uren: 1100 }) }] });
  ok(JSON.parse(rij(G, machine.id)[7]).uren === 1100, "nieuwere wijziging wint");
  stuur(G, A, "Piet", { rijen: [{ id: "s_nep1", soort: "storing", gewijzigd: nu, omschrijving: "=SOM(A1)", van: "-Piet", data: storing("s_nep1") }] });
  ok(rij(G, "s_nep1")[2] === "'=SOM(A1)" && rij(G, "s_nep1")[3] === "'-Piet", "tekst die op een formule lijkt krijgt een ' ervoor");
  ok((G.blad("open storingen") || []).some(r => r[0] === "Testtrekker 1" && /Slang lekt/.test(r[1])), "blad open storingen bijgewerkt");
  // Twee telefoons vullen tegelijk aan: niks gaat verloren
  const aP = { t: nu + 10, door: "Piet", tekst: "ook olie" }, aK = { t: nu + 20, door: "Kees", tekst: "en lucht" };
  stuur(G, A, "Piet", { rijen: [{ id: "s_nep1", soort: "storing", gewijzigd: nu + 2000, data: storing("s_nep1", { aanvul: [aP], fotos: ["f_piet1"] }) }] });
  stuur(G, B, "Kees", { rijen: [{ id: "s_nep1", soort: "storing", gewijzigd: nu + 1500, data: storing("s_nep1", { aanvul: [aK], fotos: ["f_kees1"] }) }] });
  const d = JSON.parse(rij(G, "s_nep1")[7]);
  ok(d.aanvul.length === 2 && d.fotos.length === 2 && rij(G, "s_nep1")[4] === nu + 2001, "gelijktijdig aanvullen: beide aanvullingen en foto's samengevoegd, g + 1");
  // Weghalen
  stuur(G, A, "Piet", { rijen: [{ id: "s_nep1", soort: "storing", gewijzigd: nu + 3000, weg: true }] });
  const g = vraag(G, A, "Piet").rijen.find(r => r.id === "s_nep1");
  ok(rij(G, "s_nep1")[6] === "verwijderd" && g.weg === true && g.data === "", "weghalen: weg = verwijderd, GET geeft weg zonder data");
  ok(stuur(G, A, "Piet", { rijen: [{ id: "x_1", soort: "onzin", data: {} }] }).ok && !rij(G, "x_1"), "onbekende soort wordt overgeslagen");
  // Ophalen wat veranderd is (versie 96)
  nu += 20 * 60000;
  const zs = vraag(G, A, "Piet").nu;
  nu += 60000;
  ok(vraag(G, A, "Piet", { sinds: String(zs) }).rijen.length === 0, "niks veranderd sinds de vorige keer: lege lijst");
  stuur(G, B, "Kees", { rijen: [{ id: "s_nep2", soort: "storing", gewijzigd: nu, data: storing("s_nep2", { door: "Kees" }) }] });
  const deel = vraag(G, A, "Piet", { sinds: String(zs) });
  ok(deel.deel === true && deel.rijen.map(r => r.id).join() === "s_nep2", "met sinds: alleen de nieuwe regel, deel = true");
  ok(vraag(G, A, "Piet").rijen.length === 3, "zonder sinds: alles (ook weggehaalde regels)");
  // onEdit: met de hand terugzetten in de sheet
  const sh = G.sheets.data, n = G.blad("data").findIndex(r => r[0] === "s_nep1") + 1;
  sh.rows[n - 1][6] = "";
  G.f.onEdit({ range: { getSheet: () => sh, getRow: () => n, getLastRow: () => n, getColumn: () => 7, getLastColumn: () => 7 } });
  ok(rij(G, "s_nep1")[4] === nu && JSON.parse(rij(G, "s_nep1")[7]).terug === nu, "onEdit: 'weg' leeggemaakt zet gewijzigd en terug op nu");
}

// ---------- rollen: monteurs en gewone leden ----------
{
  nu = T0;
  const G = metKlok({ props: { GROEPSCODE: CODE, MONTEURSCODE: "nep-monteur-9" } });
  stuur(G, M, "Werkplaats", { monteur: "nep-monteur-9", rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu, data: machine }] });
  ok(rij(G, machine.id) && (G.blad("monteurs") || []).some(r => r[0] === M), "monteur met code: machine opgeslagen, apparaat in blad monteurs");
  ok(vraag(G, M, "Werkplaats").monteur === true, "daarna zonder code nog steeds monteur (per apparaat)");
  ok(vraag(G, A, "Piet").monteur === false && vraag(G, A, "Piet").rollen === true, "Piet zonder code: gewoon lid");
  let r = stuur(G, A, "Piet", { rijen: [{ id: "s_lid1", soort: "storing", gewijzigd: nu, van: "Piet", data: storing("s_lid1") }] });
  ok(r.geweigerd.length === 0 && rij(G, "s_lid1"), "lid mag een storing melden");
  r = stuur(G, A, "Piet", { rijen: [{ id: "o_lid1", soort: "onderhoud", gewijzigd: nu, data: { id: "o_lid1", machineId: machine.id, t: nu, uren: 1000, wat: "beurt" } }] });
  ok(r.geweigerd.join() === "o_lid1" && !rij(G, "o_lid1"), "lid mag geen onderhoud toevoegen (geweigerd)");
  r = stuur(G, A, "Piet", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu + 1, data: Object.assign({}, machine, { uren: 1050, urenT: nu }) }] });
  ok(r.geweigerd.length === 0 && JSON.parse(rij(G, machine.id)[7]).uren === 1050, "lid mag de urenstand doorgeven");
  r = stuur(G, A, "Piet", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu + 2, data: Object.assign({}, machine, { uren: 1050, urenT: nu, naam: "Andere naam" }) }] });
  ok(r.geweigerd.join() === machine.id && JSON.parse(rij(G, machine.id)[7]).naam === "Testtrekker 1", "lid mag de machinenaam niet veranderen");
  r = stuur(G, B, "Kees", { rijen: [{ id: "s_lid1", soort: "storing", gewijzigd: nu + 3, van: "Kees", data: storing("s_lid1", { status: "klaar", tKlaar: nu, klaarDoor: "Kees" }) }] });
  ok(r.geweigerd.join() === "s_lid1", "ander lid mag andermans storing niet afvinken");
  nu += 2 * 3600000;
  r = stuur(G, A, "Piet", { rijen: [{ id: "s_lid1", soort: "storing", gewijzigd: nu, van: "Piet", data: storing("s_lid1", { t: T0, status: "klaar", tKlaar: nu, klaarDoor: "Piet" }) }] });
  ok(r.geweigerd.length === 0 && JSON.parse(rij(G, "s_lid1")[7]).status === "klaar", "eigen storing afvinken mag (ook na het eerste uur)");
  r = stuur(G, A, "Piet", { rijen: [{ id: "s_lid1", soort: "storing", gewijzigd: nu + 1, van: "Piet", data: storing("s_lid1", { t: T0, tekst: "Heel andere tekst" }) }] });
  ok(r.geweigerd.join() === "s_lid1", "na het eerste uur eigen tekst vervangen mag niet");
  r = stuur(G, A, "Piet", { rijen: [{ id: "s_lid1", soort: "storing", gewijzigd: nu + 2, van: "Piet", data: storing("s_lid1", { t: T0, status: "klaar", tKlaar: nu, klaarDoor: "Piet", tekst: "Slang lekt (test) en meer" }) }] });
  ok(r.geweigerd.length === 0, "tekst erachter (aanvullen) mag wel");
  nu = T0;
}

// ---------- foto's en rapporten ----------
{
  const G = metKlok({ props: { GROEPSCODE: CODE } });
  const jpg = "data:image/jpeg;base64," + Buffer.from("nep-jpeg").toString("base64");
  ok(stuur(G, A, "Piet", { foto: { id: "f_nep1", data: jpg, omschrijving: "test" } }).ok, "foto versturen");
  ok(vraag(G, A, "Piet", { foto: "f_nep1" }).data === jpg, "foto ophalen geeft dezelfde data-URL");
  ok(G.drive.bestanden().filter(f => f.naam === "f_nep1.jpg").length === 1 && stuur(G, A, "Piet", { foto: { id: "f_nep1", data: jpg } }).ok && G.drive.bestanden().filter(f => f.naam === "f_nep1.jpg").length === 1, "nog eens versturen: geen tweede bestand");
  ok(stuur(G, A, "Piet", { foto: { id: "../x", data: jpg } }).fout === "foto" && stuur(G, A, "Piet", { foto: { id: "f_2", data: "data:text/html;base64,AA" } }).fout === "foto", "raar id of geen plaatje: geweigerd");
  ok(vraag(G, A, "Piet", { foto: "f_bestaatniet" }).fout === "geen", "onbekende foto: fout 'geen'");
  const pdf = "data:application/pdf;base64," + Buffer.from("%PDF-nep").toString("base64");
  ok(stuur(G, A, "Piet", { bestand: { id: "d_nep1", data: pdf } }).ok && vraag(G, A, "Piet", { bestand: "d_nep1" }).data === pdf, "keuringsrapport (PDF) versturen en ophalen");
}

// ---------- pushmeldingen ----------
{
  const G = metKlok({ props: { GROEPSCODE: CODE } });
  const ab = (app, dringend, keuring) => stuur(G, app, app === A ? "Piet" : "Kees", { abonnement: { endpoint: "https://push.voorbeeld.invalid/nep/" + app, p256dh: "x", auth: "y", dringend, keuring, dagen: "1234567", uur: 7, soort: "telefoon" } });
  ok(ab(A, true, true).ok && ab(B, true, true).ok && vraag(G, A, "Piet").aangemeld === true, "twee telefoons aangemeld voor meldingen");
  stuur(G, A, "Piet", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu, data: machine }] });
  G.pushes.length = 0;
  stuur(G, A, "Piet", { rijen: [{ id: "s_dr1", soort: "storing", gewijzigd: nu, data: storing("s_dr1", { prio: "dringend" }) }] });
  ok(G.pushes.length === 1 && G.pushes[0].url.endsWith(B), "dringende storing: push naar Kees, niet naar Piet zelf");
  const h = G.pushes[0] && G.pushes[0].headers.Authorization, m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h || "");
  let geldig = false;
  if (m) {
    const pub = Buffer.from(m[4], "base64url");
    const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
    geldig = crypto.verify("sha256", Buffer.from(m[1] + "." + m[2]), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(m[3], "base64url"));
    const inh = JSON.parse(Buffer.from(m[2], "base64url"));
    ok(inh.aud === "https://push.voorbeeld.invalid" && inh.sub === "https://johndeere6110.github.io/werkplaatsbord/", "JWT: aud en sub kloppen");
  }
  ok(geldig, "VAPID-handtekening (ES256, eigen BigInt-code) klopt volgens Node crypto");
  const b = vraag(G, B, "Kees", { berichten: "0" }).berichten || [];
  ok(b.length === 1 && /Dringend: Testtrekker 1/.test(b[0].titel), "Kees haalt het bericht op: 'Dringend: Testtrekker 1'");
  ok((vraag(G, A, "Piet", { berichten: "0" }).berichten || []).length === 0, "Piet krijgt zijn eigen melding niet");
  ok((G.blad("meldingenlog") || []).some(r => /Kees/.test(r[1]) && r[3] === "ja"), "meldingenlog: Kees, gelukt");
  // 's nachts geen push
  nu = Date.parse("2026-03-10T22:00:00Z"); G.pushes.length = 0;
  stuur(G, A, "Piet", { rijen: [{ id: "s_dr2", soort: "storing", gewijzigd: nu, data: storing("s_dr2", { prio: "dringend" }) }] });
  ok(G.pushes.length === 0, "dringend om 23:00: geen push (stille uren)");
  nu = T0;
  // ochtendcontrole: keuring verloopt morgen
  const G2 = metKlok({ props: { GROEPSCODE: CODE } });
  nu = T0 - 3600000; // een uur eerder aangemeld
  stuur(G2, A, "Piet", { abonnement: { endpoint: "https://push.voorbeeld.invalid/nep/a", p256dh: "x", auth: "y", dringend: true, keuring: true, uur: 7 } });
  nu = T0;
  stuur(G2, M, "Werkplaats", { rijen: [{ id: machine.id, soort: "machine", gewijzigd: nu, data: machine },
    { id: "k_nep1", soort: "keuring", gewijzigd: nu, data: { id: "k_nep1", machineId: machine.id, soort: "APK (test)", tot: nu + 86400000, maanden: 12, vooraf: 30 } }] });
  G2.pushes.length = 0; G2.f.dagelijks();
  const bk = vraag(G2, A, "Piet", { berichten: "0" }).berichten || [];
  ok(G2.pushes.length === 1 && bk.some(x => /APK \(test\) verloopt morgen/.test(x.tekst + x.titel)), "dagelijks(): push en bericht 'APK (test) verloopt morgen'");
  ok(G2.props.BEREKEND && G2.props.BACKUP_GEMAAKT && G2.drive.bestanden().some(f => /^Werkplaatsbord backup .*\.csv$/.test(f.naam)), "dagelijks(): rekenwerk gedaan en backup (CSV) gemaakt");
  G2.pushes.length = 0; G2.f.dagelijks();
  ok(G2.pushes.length === 0, "tweede run dezelfde dag: niet nog een keer");
}

console.log(fails ? fails + " FOUT" : "alles goed");
process.exit(fails ? 1 : 0);
