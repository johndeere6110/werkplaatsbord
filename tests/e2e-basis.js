// Basis: de bestanden voor de service worker bestaan, manifest-id ongewijzigd, de app start zonder fouten op telefoon
// en pc, en de uitnodigingslink (installeren.html?groep= en index.html?groep=) zet de groep klaar. Alleen nepcodes.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { maak } = require("./groep-harness.js");
const { doe, telefoon, tekst, schermafdruk, ok, klaar, ROOT } = require("./app-harness.js");

const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const shell = JSON.parse(/const SHELL = (\[[^\]]*\])/.exec(sw)[1].replace(/,\s*\]/, "]"));
const mist = shell.filter(f => f !== "./" && !fs.existsSync(path.join(ROOT, f)));
ok(shell.length > 3 && mist.length === 0, "alle bestanden uit SHELL in sw.js bestaan" + (mist.length ? " (mist: " + mist.join(", ") + ")" : ""));
const man = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
ok(man.id === "/werkplaatsbord/", "manifest id is /werkplaatsbord/");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
ok(!/<(script|link)[^>]+(src|href)="https?:\/\//i.test(html) && !/fonts\.googleapis|cdn\./i.test(html), "index.html laadt niks van buiten (geen CDN, geen Google Fonts)");
ok(!/\b(alert|confirm|prompt)\(/.test(html.replace(/\/\/.*$/gm, "")), "geen alert(), confirm() of prompt()");

(async () => {
  const browser = await chromium.launch();
  const G = maak({ props: { GROEPSCODE: "nep-uitnodiging-1" } });
  // Start op een telefoon en op een pc: geen fouten, versie onderaan
  for (const [naam, opt] of [["telefoon", {}], ["pc", { viewport: { width: 1280, height: 800 } }]]) {
    const p = await telefoon(browser, G, {}, opt);
    const versie = /const VERSIE = (\d+)/.exec(html)[1];
    ok((await p.textContent("#voet")).includes("versie " + versie), naam + ": app start, onderaan 'versie " + versie + "'");
    await schermafdruk(p, "basis-" + naam);
    await p.context().close();
  }
  // Uitnodiging via installeren.html?groep=..., daarna de app openen in dezelfde browser
  const p = await telefoon(browser, G, {});
  await p.goto("https://app/installeren.html?groep=nep-uitnodiging-1"); await p.waitForTimeout(300);
  ok(!(await p.$eval("#groepBlok", e => e.hidden)), "installeren.html?groep=: blok 'Je bent uitgenodigd' zichtbaar");
  await p.goto("https://app/index.html"); await p.waitForTimeout(800);
  ok(await doe(p, "groep.code === 'nep-uitnodiging-1' && groep.aan && !store.get('wpbGroepUitnodiging', null)"), "app pakt de uitnodiging op (groep aan, uitnodiging opgeruimd)");
  ok(/Hoe heet je\?/.test(await tekst(p)), "daarna vraagt hij je naam");
  // Rechtstreeks index.html?groep=...
  const q = await telefoon(browser, G, { wpbNaam: "Jan" });
  await q.goto("https://app/index.html?groep=nep-uitnodiging-1"); await q.waitForTimeout(1500);
  ok(await doe(q, "groep.code === 'nep-uitnodiging-1' && location.search === ''"), "index.html?groep=: groep klaargezet en ?groep= uit de adresbalk");
  ok(G.blad("apparaten") && G.blad("apparaten").some(r => r[1] === "Jan"), "en meteen bijgewerkt met de groep (Jan staat in blad apparaten)");
  await browser.close();
  klaar();
})().catch(e => { console.log("FOUT " + (e && e.stack || e)); process.exit(1); });
