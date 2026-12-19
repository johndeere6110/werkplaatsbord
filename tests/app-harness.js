// De echte index.html in Chromium (Playwright) op het nep-adres https://app/, met het groepsscript uit groep-harness.js
// in plaats van script.google.com. Internet is niet nodig; elk ander adres wordt geweigerd en onthouden (h.vreemd).
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..");
const UIT = path.join(__dirname, "uit"); fs.mkdirSync(UIT, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FOUT ") + m); if (!c) fails++; };
const vreemd = [];
// De app zit in één (function(){ ... })(). Alleen voor de test komt er onderaan binnen die functie een haakje bij, zodat
// de test er van binnen in kan kijken: doe(p, "syncNu()"). Het bestand zelf verandert niet.
const SLOT = "})();\n</script>";
function metHaakje(html) {
  const i = html.lastIndexOf(SLOT);
  if (i < 0) throw new Error("index.html: einde van de app-functie niet gevonden");
  return html.slice(0, i) + "window.__wpb = async s => await eval(s);\n" + html.slice(i);
}
const doe = (p, code) => p.evaluate(c => window.__wpb(c), code);
// Een "telefoon": eigen browsercontext (eigen localStorage en IndexedDB). opslag = localStorage-sleutels vooraf (alleen wpb...).
async function telefoon(browser, G, opslag, opties = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 420, height: 900 }, serviceWorkers: "block", locale: "nl-NL", timezoneId: "Europe/Amsterdam" }, opties));
  const verzoeken = [];
  await ctx.route("**/*", async r => {
    const u = r.request().url();
    if (u.startsWith("https://app/")) {
      const p = path.join(ROOT, decodeURIComponent(new URL(u).pathname));
      if (/\/index\.html$/.test(p)) return r.fulfill({ contentType: "text/html", body: metHaakje(fs.readFileSync(p, "utf8")) });
      return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p }) : r.fulfill({ status: 404, body: "" });
    }
    if (u.startsWith("https://script.google.com/")) {
      const post = r.request().method() === "POST", body = post ? JSON.parse(r.request().postData()) : Object.fromEntries(new URL(u).searchParams);
      verzoeken.push({ post, body });
      const out = post ? G.post(body) : G.get(body);
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(out) });
    }
    if (u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    vreemd.push(u);
    return r.abort();
  });
  await ctx.addInitScript(o => {
    if (sessionStorage.getItem("__test")) return; sessionStorage.setItem("__test", "1");
    for (const [k, v] of Object.entries(o)) localStorage.setItem(k, JSON.stringify(v));
  }, opslag || {});
  const p = await ctx.newPage();
  p.on("pageerror", e => { console.log("PAGEERROR " + e.message); fails++; });
  p.verzoeken = verzoeken;
  await p.goto("https://app/index.html");
  await p.waitForTimeout(800);
  return p;
}
// Bijwerken met de groep en wachten tot het klaar is (zelfde als de app zelf elke paar seconden doet)
async function bijwerken(p) {
  await doe(p, "(async () => { for (let i = 0; i < 100 && sync.bezig; i++) await new Promise(r => setTimeout(r, 100)); await syncNu(); })()");
  await p.waitForTimeout(150);
}
const tekst = p => p.evaluate(() => document.querySelector("#view").innerText);
const schermafdruk = (p, naam) => p.screenshot({ path: path.join(UIT, naam + ".png") });
function klaar() {
  ok(vreemd.length === 0, "geen verzoeken naar andere adressen (geen CDN, geen Google Fonts)" + (vreemd.length ? ": " + vreemd.slice(0, 3).join(", ") : ""));
  console.log(fails ? fails + " FOUT" : "alles goed");
  process.exit(fails ? 1 : 0);
}
module.exports = { doe, telefoon, bijwerken, tekst, schermafdruk, ok, klaar, ROOT, UIT };
