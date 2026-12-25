<h1 align="center">Entwicklung</h1>

<p align="center">
  <a href="development.md">English version</a>
</p>

[Dark Mode für DSM](../README.de.md) bauen und ändern. Wie das Design entsteht,
steht unter [Funktionsweise](how-it-works.de.md).

## Pakete bauen

```bash
./build.sh
```

Ergebnis sind `dist/DarkMode-<Version>-noarch.spk` (DSM 7.0 oder neuer) und
`dist/DarkMode-<Version>-dsm6-noarch.spk` (DSM 6.2.4) mit gleichem Inhalt (dazu der
Zusatz `dist/DarkModeWebApps-<Version>-noarch.spk` aus `webapps/`), für
jedes Modell. DSM 6 und DSM 7 lehnen jeweils das Paket des anderen ab.

DSM 6 installiert ab Werk nur signierte Pakete. Mit `SIGN_KEY=<Fingerabdruck>`
(und `GNUPGHOME` auf den Schlüssel) signiert `build.sh` das DSM-6-Paket mit
`tools/sign-spk.py`; die Signatur bekommt einen Zeitstempel von Synology. Ein
unsigniertes Paket lässt sich mit der Vertrauensstufe *Jeder Herausgeber* unter
**Paket-Zentrum > Einstellungen > Allgemein** installieren.

## Tests

```bash
bash tests/run.sh
```

Sie laufen offline mit Python 3 und, für den Browser-Code, mit Node.js.
`PY="python -E -s"` führt sie mit Python 2.7 aus, wie unter DSM 6. Unter DSM 7
`TMPDIR=/volume1/@tmp` setzen, weil `/tmp` dort keine Programme erlaubt. Was
unter DSM selbst geprüft wurde, steht unter [Tests](testing.de.md).

## Dateien

```
src/lib/darkgen.py      Stylesheet-Generator (Python 3.8 oder 2.7, nur Standardbibliothek)
src/lib/darkimg.py      PNG-/SVG-Einordnung und Umfärbung
src/share/base.css      immer aktive Regeln (Taskleisten-Symbol)
src/share/extra.css     handgeschriebene Ergänzungen im dunklen Block
src/ui/DarkMode.js      von DSM gestarteter Lader (lädt DarkMode.core.js)
src/ui/DarkMode.core.js Umschalter, Diagramme, Aktualitätsprüfung, Taskleiste
src/ui/regen.cgi        Aktualitätsprüfung und Neuaufbau (angemeldete Benutzer)
tools/dsm-inventory.sh  Bestandsaufnahme der DSM-Teile, auf die das Paket angewiesen ist
tools/screenshots.py    README-Screenshots (headless Firefox, DSM_USER/DSM_PASS)
tools/sign-spk.py       signiert das DSM-6-Paket (GPG, Zeitstempel von Synology)
src/bin/darkmode-regen  Neuaufbau-Skript (Startseite oder Browser-Liste -> Generator)
package/                SPK-Steuerdateien
```

`./build.sh --stage <Ordner>` legt nur die Paketdateien in `<Ordner>` ab
(für den SynoCommunity-Build).

Der Generator läuft auch auf einem PC mit einer gespeicherten DSM-Startseite:

```bash
python3 src/lib/darkgen.py --root <Kopie von /usr/syno/synoman> --index index.html --out style.css
```
