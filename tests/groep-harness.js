// Draait groep/apps-script.gs in Node met nagebootste Google-diensten (alles in het geheugen, niks naar Google).
// maak({ props: { GROEPSCODE: "...", ... }, pushCode: 201, nu: () => Date.now() }) geeft { get, post, blad, props, drive, pushes, ctx }.
const fs = require("fs"), vm = require("vm"), crypto = require("crypto"), path = require("path");
const signed = a => Array.from(a).map(x => (x > 127 ? x - 256 : x));
const unsigned = a => Buffer.from(Array.from(a).map(x => x & 255));
// Utilities.formatDate met de patronen die het script gebruikt (yyyy MM M dd d HH H mm m ss u EEE)
function formatDate(d, tz, f) {
  const deel = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: tz || "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", hourCycle: "h23" })
    .formatToParts(d).forEach(p => (deel[p.type] = p.value));
  const dagen = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  const t = { yyyy: deel.year, MM: deel.month, M: String(+deel.month), dd: deel.day, d: String(+deel.day), HH: deel.hour, H: String(+deel.hour),
    mm: deel.minute, m: String(+deel.minute), ss: deel.second, u: String(dagen[deel.weekday]), EEE: deel.weekday };
  return f.replace(/yyyy|MM|M|dd|d|HH|H|mm|m|ss|u|EEE/g, k => t[k]);
}
function iter(lijst) { let i = 0; return { hasNext: () => i < lijst.length, next: () => lijst[i++] }; }
function maakDrive() {
  let n = 0; const alles = {};
  const blob = (bytes, type, naam) => ({ bytes: Array.from(bytes), type, naam, getBytes() { return this.bytes.slice(); }, getContentType() { return this.type; }, getName() { return this.naam; } });
  class Bestand {
    constructor(b, map) { this.id = "drv" + (++n); this.blob = b; this.naam = b.naam; this.map = map; this.weg = false; this.omschr = ""; alles[this.id] = this; }
    getId() { return this.id; } getName() { return this.naam; } setName(x) { this.naam = x; return this; }
    getBlob() { return this.blob; } isTrashed() { return this.weg; } setTrashed(x) { this.weg = !!x; return this; }
    setDescription(x) { this.omschr = x; return this; } getDescription() { return this.omschr; }
    getParents() { return iter(this.map ? [this.map] : []); } moveTo(m) { this.map = m; return this; }
    getSize() { return this.blob.bytes.length; } getDateCreated() { return new Date(); } getLastUpdated() { return new Date(); }
  }
  class Map {
    constructor(naam, ouder) { this.id = "drv" + (++n); this.naam = naam; this.ouder = ouder; this.weg = false; alles[this.id] = this; }
    getId() { return this.id; } getName() { return this.naam; } isTrashed() { return this.weg; } setTrashed(x) { this.weg = !!x; return this; }
    bestanden() { return Object.values(alles).filter(x => x instanceof Bestand && x.map === this); }
    mappen() { return Object.values(alles).filter(x => x instanceof Map && x.ouder === this); }
    createFile(b) { return new Bestand(b, this); } createFolder(naam) { return new Map(naam, this); }
    getFiles() { return iter(this.bestanden()); } getFilesByName(x) { return iter(this.bestanden().filter(f => f.naam === x)); }
    getFolders() { return iter(this.mappen()); } getFoldersByName(x) { return iter(this.mappen().filter(f => f.naam === x)); }
  }
  const root = new Map("Mijn Drive", null);
  const DriveApp = {
    getFolderById: id => { if (!(alles[id] instanceof Map)) throw new Error("geen map"); return alles[id]; },
    getFileById: id => { if (!(alles[id] instanceof Bestand)) throw new Error("geen bestand"); return alles[id]; },
    getFoldersByName: x => root.getFoldersByName(x), createFolder: x => root.createFolder(x), getRootFolder: () => root,
    searchFiles: q => { const m = /title contains '([^']*)'/.exec(q); return iter(Object.values(alles).filter(f => f instanceof Bestand && !f.weg && (!m || f.naam.includes(m[1])))); },
  };
  return { DriveApp, blob, alles, bestanden: () => Object.values(alles).filter(x => x instanceof Bestand && !x.weg) };
}
function maak(opts = {}) {
  const sheets = {}, props = Object.assign({}, opts.props || {}), pushes = [], log = [], drive = maakDrive();
  class Sheet {
    constructor(n) { this.n = n; this.rows = []; }
    appendRow(r) { this.rows.push(r.slice()); }
    getDataRange() { return { getValues: () => this.rows.map(r => r.slice()) }; }
    getRange(r, c, nr = 1, nc = 1) {
      const sh = this;
      const zet = (i, j, x) => { while (sh.rows.length < r + i) sh.rows.push([]); sh.rows[r - 1 + i][c - 1 + j] = x; };
      const lees = () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const rij = sh.rows[r - 1 + i] || []; const x = rij[c - 1 + j]; return x == null ? "" : x; }));
      return {
        setValues: v => v.forEach((rij, i) => rij.forEach((x, j) => zet(i, j, x))), setValue: x => zet(0, 0, x),
        getValues: lees, getValue: () => lees()[0][0], setNumberFormat() { return this; }, getRow: () => r,
        createTextFinder: tekst => ({ matchEntireCell() { return this; }, findAll: () => lees().map((rij, i) => rij.some(x => String(x) === tekst) ? { getRow: () => r + i } : null).filter(Boolean) }),
      };
    }
    getLastRow() { return this.rows.length; }
    deleteRow(r) { this.rows.splice(r - 1, 1); }
    deleteRows(r, n) { this.rows.splice(r - 1, n); }
    insertRowsAfter(r, n) { this.rows.splice(r, 0, ...Array.from({ length: n }, () => [])); }
    setFrozenRows() {} setColumnWidth() {}
    clearContents() { this.rows = []; }
    getName() { return this.n; }
  }
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)), getSpreadsheetTimeZone: () => "Europe/Amsterdam" };
  const lock = { waitLock() {}, releaseLock() {} };
  const Utilities = {
    DigestAlgorithm: { SHA_256: "sha256" },
    computeDigest: (alg, b) => signed(crypto.createHash("sha256").update(unsigned(b)).digest()),
    computeHmacSha256Signature: (data, key) => signed(crypto.createHmac("sha256", unsigned(key)).update(unsigned(data)).digest()),
    base64EncodeWebSafe: b => unsigned(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    base64Encode: b => unsigned(b).toString("base64"),
    base64Decode: s => signed(Buffer.from(s, "base64")),
    newBlob: (s, type, naam) => drive.blob(typeof s === "string" ? signed(Buffer.from(s, "utf8")) : s, type || "text/plain", naam || ""),
    getUuid: () => crypto.randomUUID(),
    formatDate,
  };
  // Nepklok: opts.nu() bepaalt "nu" in het script (new Date() en Date.now()); zonder opts.nu de echte klok
  const nuF = opts.nu || (() => Date.now());
  class NepDate extends Date { constructor(...a) { if (a.length) super(...a); else super(nuF()); } static now() { return nuF(); } }
  const ctx = {
    Date: NepDate, Math, JSON, String, Number, Array, Object, BigInt, RegExp, Error, parseInt, isFinite, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, setProperties: o => Object.entries(o).forEach(([k, v]) => (props[k] = String(v))), deleteProperty: k => { delete props[k]; }, getKeys: () => Object.keys(props) }) },
    LockService: { getScriptLock: () => lock, getDocumentLock: () => lock },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: "json" } },
    UrlFetchApp: { fetchAll: reqs => { pushes.push(...reqs); return reqs.map(() => ({ getResponseCode: () => opts.pushCode || 201 })); }, fetch: () => ({ getResponseCode: () => 200 }) },
    DriveApp: drive.DriveApp,
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => ({ timeBased() { return this; }, everyMinutes() { return this; }, create() {} }) },
    Logger: { log: x => log.push(String(x)) },
    Utilities,
  };
  vm.createContext(ctx);
  const bron = fs.readFileSync(path.join(__dirname, "..", "groep", "apps-script.gs"), "utf8");
  vm.runInContext(bron + "\n;this.__f = { doGet, doPost, onEdit, dagelijks, magLid_, voegSamen_, tekst_, codeOk_, toegang_ };", ctx);
  const get = params => JSON.parse(ctx.__f.doGet({ parameter: params }).t);
  const post = body => JSON.parse(ctx.__f.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).t);
  return { ctx, f: ctx.__f, sheets, props, pushes, log, drive, get, post, blad: n => (sheets[n] ? sheets[n].rows : null) };
}
module.exports = { maak, formatDate };
