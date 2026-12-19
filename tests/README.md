# Tests

Automatische tests voor het Werkplaatsbord. Ze draaien de echte `index.html` in Chromium (Playwright) via een nep-adres
`https://app/…`; internet is niet nodig. Het groepsscript (`groep/apps-script.gs`) wordt in Node nagebootst
(`groep-harness.js`: Sheet, scripteigenschappen, Drive, push en een nepklok in het geheugen), dus er gaat niks naar de
echte Google Sheet, Drive of pushdiensten.

## Draaien

```
tests/alles.sh              # alles, met per test goed/FOUT
node tests/t-groepscript.js # één test
```

Nodig: Node en Playwright met Chromium (`require('playwright')` moet werken).
Schermafdrukken komen in `tests/uit/` (niet in git).

De app zit in één `(function(){ ... })()`. `app-harness.js` zet er alleen tijdens de test onderaan een haakje in
(`window.__wpb`), zodat een test met `doe(p, "syncNu()")` van binnen kan kijken. `index.html` zelf verandert daar niet door.

## Regels

- Alleen verzonnen machines, namen, codes en apparaat-id's. NOOIT echte werkplaatsgegevens (machinelijst, kentekens,
  chassisnummers, Excel, namen van collega's) of de echte groepscode: de repo is openbaar.
- Na een wijziging: de tests van dat onderdeel draaien (of alles), en een test erbij voor iets nieuws.

## Op GitHub

`.github/workflows/pages.yml` draait bij elke push naar main `alles.sh` en publiceert de site pas als alles goed is.
Dat werkt alleen met Settings → Pages → Source = "GitHub Actions"; staat daar "Deploy from a branch", dan draaien alleen
de tests en publiceert GitHub zelf (ook als een test fout is).
`alles.sh` controleert ook dat VERSIE in index.html en werkplaatsbord-vN in sw.js gelijk zijn.

## Wat test wat

- `t-groepscript`: het script zelf. Groepscode, foute codes raden (dicht na 10, toegelaten apparaten niet), whitelist (wacht/ja/nee, eigen apparaat niet blokkeren), nieuwste g wint,
  ' voor formuletekst, aanvullingen en foto's samenvoegen bij gelijktijdig schrijven, weghalen, ophalen met `sinds` (deel),
  onEdit (terugzetten), rollen (lid: storing melden, uren doorgeven, eigen storing afvinken; geen onderhoud of machinenaam),
  foto's en rapporten in Drive, push bij dringend (niet naar jezelf, niet in de stille uren, VAPID-handtekening klopt),
  dagelijks() (keuring verloopt morgen, backup).
- `e2e-groep`: de app met de groep. Zonder groep niks, eerst je naam (onzin geweigerd), monteur per apparaat, storing
  melden via het scherm, monteur ziet hem, onderhoud van een lid gaat terug, nieuw apparaat wacht en wordt toegelaten via
  het apparatenscherm, groepscode veranderd, script dicht na te veel foute codes.
- `e2e-basis`: bestanden van de service worker bestaan, manifest-id, niks van buiten laden, geen alert/confirm/prompt,
  start op telefoon en pc, uitnodigingslink (installeren.html?groep= en index.html?groep=).
