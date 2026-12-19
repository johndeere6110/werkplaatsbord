// De app met de groep: zonder groep niks, eerst je naam, monteur en gewoon lid, storing melden via het scherm,
// wat een lid niet mag gaat terug, en een nieuw apparaat dat op goedkeuring wacht. Alleen verzonnen gegevens.
const { chromium } = require("playwright");
const { maak } = require("./groep-harness.js");
const { doe, telefoon, bijwerken, tekst, schermafdruk, ok, klaar } = require("./app-harness.js");
const CODE = "nep-groepscode-123", MCODE = "nep-monteur-9";
const G = maak({ props: { GROEPSCODE: CODE, MONTEURSCODE: MCODE } });
const rij = id => (G.blad("data") || []).find(r => r[0] === id);
const groep = { code: CODE, aan: true };

(async () => {
  const browser = await chromium.launch();

  // 1. Nieuwe telefoon zonder groep: alleen de melding om de code in te vullen, geen verzoeken naar het script
  const los = await telefoon(browser, G, {});
  ok(/Nog niet aangesloten bij de werkplaats/.test(await tekst(los)) && !!(await los.$("#naarInst")), "zonder groep: 'Nog niet aangesloten' met knop Groepscode invullen");
  ok(los.verzoeken.length === 0, "zonder groep: niks naar het script");
  ok((await los.evaluate(() => Object.keys(localStorage))).every(k => /^wpb/.test(k) || k === "__test"), "localStorage: alleen sleutels die met wpb beginnen");

  // 2. In de groep zonder naam: eerst "Hoe heet je?", en pas na een goede naam verzoeken
  const pc = await telefoon(browser, G, { wpbGroep: groep, wpbApparaat: "a_WerkplaatsPc003", wpbMonteur: { code: MCODE } });
  await pc.waitForTimeout(500);
  ok(/Hoe heet je\?/.test(await tekst(pc)) && pc.verzoeken.length === 0, "in de groep zonder naam: 'Hoe heet je?' en niks verstuurd");
  ok(await doe(pc, "!!document.querySelector('#sheetRoot .sheet')"), "zonder naam gaat ook Instellingen open");
  await doe(pc, "closeSheet()"); await pc.waitForTimeout(400);
  await pc.fill("#vNaam", "asdf"); await pc.click("#vOk");
  ok(!(await pc.$eval("#vErr", e => e.hidden)) && /echte naam/.test(await pc.textContent("#vErr")), "onzin-naam 'asdf' geweigerd met uitleg");
  await pc.fill("#vNaam", "werkplaats"); await pc.click("#vOk");
  await bijwerken(pc);
  ok(pc.verzoeken.length > 0 && pc.verzoeken.every(v => v.body.naam === "Werkplaats" && v.body.apparaat === "a_WerkplaatsPc003"), "naam goed: verzoeken met naam 'Werkplaats' (hoofdletter) en apparaat-id");
  ok((G.blad("monteurs") || []).some(r => r[0] === "a_WerkplaatsPc003"), "pc met monteurscode staat in blad monteurs");
  ok(await doe(pc, "isMonteur() && !store.get('wpbMonteur', {}).code"), "pc is monteur en bewaart de monteurscode niet meer");

  // 3. Monteur zet een machine erin; die komt in de groep
  await doe(pc, "wijzig('machine', { id: 'm_nep1', nr: '0100', naam: 'Testmaaier', cat: 'Werktuigen', type: 'Maaier', fotos: [] })");
  await bijwerken(pc);
  ok(rij("m_nep1") && JSON.parse(rij("m_nep1")[7]).naam === "Testmaaier", "machine van de monteur staat in de groep");

  // 4. Gewoon lid: krijgt de machine, meldt via het scherm een dringende storing
  const piet = await telefoon(browser, G, { wpbGroep: groep, wpbApparaat: "a_PietTelefoon01", wpbNaam: "Piet" });
  await bijwerken(piet);
  ok(await doe(piet, "!isMonteur() && db.machines.some(m => m.id === 'm_nep1')"), "Piet is gewoon lid en heeft de machine binnen");
  ok((await piet.textContent("#navMach")).trim() === "Uren", "lid: knop Machines heet Uren");
  await piet.click("#fab");
  await piet.click("#mpick button[data-m='m_nep1']");
  await piet.fill("#tekst", "Mes zit los (test)");
  await piet.click(".prio button[data-p='dringend']");
  await schermafdruk(piet, "groep-melden");
  await piet.click("#plaats");
  await bijwerken(piet);
  const st = (G.blad("data") || []).find(r => r[1] === "storing");
  const sd = st && JSON.parse(st[7]);
  ok(sd && sd.tekst === "Mes zit los (test)" && sd.prio === "dringend" && sd.door === "Piet" && sd.machineId === "m_nep1", "storing van Piet staat in de groep (dringend, door Piet, juiste machine)");
  ok(/Testmaaier/.test(st[2]) && /dringend/.test(st[2]), "omschrijving in de sheet is leesbaar");
  await bijwerken(pc);
  await doe(pc, "(view = 'meldingen', tab = 'dringend', render())");
  ok(/Mes zit los \(test\)/.test(await tekst(pc)), "monteur ziet de storing van Piet bij Dringend");
  await schermafdruk(pc, "groep-monteur");

  // 5. Lid probeert onderhoud toe te voegen: script weigert, app zet het terug
  await doe(piet, "wijzig('onderhoud', { id: 'o_nep1', machineId: 'm_nep1', t: Date.now(), uren: null, wat: 'Beurt (test)', door: 'Piet', fotos: [] })");
  await bijwerken(piet);
  ok(!rij("o_nep1"), "onderhoud van een lid komt niet in de groep");
  ok(await doe(piet, "!db.onderhoud.some(o => o.id === 'o_nep1') && !dirty.has('o_nep1')"), "en is bij Piet weer weg (geweigerd)");

  // 6. Goedkeuren aan: een nieuw apparaat wacht; de monteur ziet het en laat het toe
  G.props.GOEDKEUREN = "1";
  const kees = await telefoon(browser, G, { wpbGroep: groep, wpbApparaat: "a_KeesTablet0004", wpbNaam: "Kees" });
  await bijwerken(kees);
  ok(/Wacht op goedkeuring/.test(await tekst(kees)) && await doe(kees, "db.meldingen.length === 0"), "nieuw apparaat: 'Wacht op goedkeuring', geen gegevens");
  await schermafdruk(kees, "groep-wacht");
  await bijwerken(pc); await doe(pc, "render()");
  ok(/Een nieuw apparaat wacht op goedkeuring/.test(await tekst(pc)) && /Kees/.test(await tekst(pc)), "monteur ziet 'Een nieuw apparaat wacht' met de naam Kees");
  await pc.click("#naarApp"); await pc.waitForTimeout(300);
  const knop = await pc.$("#sheetRoot button:has-text('Toelaten')");
  ok(!!knop, "apparatenscherm heeft een knop Toelaten");
  if (knop) { await knop.click(); await pc.waitForTimeout(800); }
  ok(G.blad("apparaten").some(r => r[0] === "a_KeesTablet0004" && r[3] === "ja"), "na Toelaten: Kees staat op ja in blad apparaten");
  await bijwerken(kees);
  ok(await doe(kees, "db.meldingen.some(m => m.tekst === 'Mes zit los (test)')") && !/Wacht op goedkeuring/.test(await tekst(kees)), "Kees toegelaten: storing komt binnen");

  // 7. Groepscode veranderd: niks meer tonen, gegevens blijven staan
  G.props.GROEPSCODE = "nieuwe-nep-code";
  await bijwerken(piet);
  ok(/Groepscode klopt niet/.test(await tekst(piet)) && await doe(piet, "db.meldingen.length > 0"), "code klopt niet meer: melding, gegevens blijven staan");

  // 8. Te vaak een foute code geprobeerd: nieuw apparaat krijgt een uitleg en probeert het later opnieuw
  G.props.CODEFOUT = JSON.stringify({ t: Date.now(), p: Array.from({ length: 10 }, (_, i) => "h" + i) });
  const nieuw = await telefoon(browser, G, { wpbGroep: { code: "nieuwe-nep-code", aan: true }, wpbApparaat: "a_NieuwTel0009", wpbNaam: "Jan" });
  await bijwerken(nieuw);
  ok(/foute code geprobeerd/.test(await nieuw.textContent("#syncTxt")) && await doe(nieuw, "store.get('wpbToegang', '') === ''"), "script dicht: 'Te vaak een foute code geprobeerd', toegang niet op 'code'");
  delete G.props.CODEFOUT;
  await bijwerken(nieuw);
  ok(!/foute code/.test(await nieuw.textContent("#syncTxt")), "weer open: gewoon bijgewerkt");

  await browser.close();
  klaar();
})().catch(e => { console.log("FOUT " + (e && e.stack || e)); process.exit(1); });
