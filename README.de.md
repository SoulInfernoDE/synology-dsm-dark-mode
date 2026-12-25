<h1 align="center">Dark Mode für DSM</h1>

<p align="center"><img src="assets/icon.svg" width="128" alt="Logo von Dark Mode für DSM"></p>

<p align="center">
  <a href="README.md">English version</a>
</p>

Ein echtes dunkles Design für den Desktop von Synology DSM 7 (und DSM 6.2.4),
ausgeliefert als normales DSM-Paket (ohne Root, ohne Änderungen an
Systemdateien, übersteht DSM-Updates).

> **Bitte weiterhin als Beta ansehen.** Das Paket-Zentrum bietet es als normales
> Paket an, damit alle es finden, es braucht aber noch Tests mit mehr
> DSM-Versionen auf echten Geräten. Wenn etwas nicht stimmt, bitte **Protokoll
> anzeigen** im Taskleisten-Menü benutzen und es
> [melden](https://github.com/SoulInfernoDE/synology-dsm-dark-mode/issues). Auch
> Rückmeldungen, dass es auf einem Modell läuft, sind willkommen.

- Anmeldeseite, Desktop, Taskleiste, Widgets, Systemsteuerung, Paket-Zentrum,
  File Station, Speicher-Manager, Ressourcen-Monitor, DSM-Hilfe,
  Sicherheitsberater, Support-Center und die übrigen integrierten Apps.
- **Automatisch** (folgt dem Dunkelmodus des Betriebssystems, ohne Aufblitzen
  beim Laden), **Hell** oder **Dunkel** – pro DSM-Benutzer über ein Symbol in
  der Taskleiste wählbar. Die Wahl wird in den DSM-Einstellungen des Benutzers
  gespeichert und gilt damit in jedem Browser.
- Auf Wunsch ein **Rahmen um Fenster und Dialoge** in einer Farbe Ihrer Wahl,
  damit sich dunkle Fenster von einem dunklen Hintergrund abheben (ab Werk aus,
  pro Benutzer, im selben Menü; nur im dunklen Design).
- **Aussehen der grauen Knöpfe** (DSM 7, nur im dunklen Design): **Dezent**,
  **Normal**, **Deutlich** oder **Blau**, im Menü jeweils als Vorschau gezeigt.
  Der Rahmen, den ein Knopf unter der Maus bekommt, kann dauerhaft sichtbar
  bleiben und eine eigene Farbe oder die des Fensterrahmens haben.
- Diagramme (ECharts, z. B. Ressourcen-Monitor; Flotr unter DSM 6) werden
  über ihre eigenen Farboptionen eingefärbt, nicht mit einem Invertierungsfilter: Die Farben der
  Datenreihen bleiben erhalten.
- Paket-Icons im Paket-Zentrum bleiben so, wie ihre Autoren sie gezeichnet
  haben. Icons, die auf dem dunklen Hintergrund weitgehend verschwinden würden
  (dunkle Formen ohne hellen Rand), bekommen eine helle Kachel hinterlegt.

![Systemsteuerung und Widgets im dunklen Design](docs/screenshots/desktop-de.png)

| Ressourcen-Monitor | Darstellungsmenü in der Taskleiste |
| --- | --- |
| ![Ressourcen-Monitor im dunklen Design](docs/screenshots/resource-monitor-de.png) | ![Darstellungsmenü mit Automatisch, Hell und Dunkel, dem Fensterrahmen und dem Aussehen der Knöpfe](docs/screenshots/appearance-menu-de.png) |

## Funktionsweise

DSM 7 kennt keine Designs. Die neueren Komponenten (syno-vue-components)
nutzen CSS-Variablen, der größte Teil der Oberfläche ist aber ExtJS mit fest
eingetragenen Farben und grauen PNG-/SVG-Sprites für weiße Hintergründe. Ein
handgeschriebenes Design würde mit jedem DSM- oder Paket-Update brechen. Das
Paket **erzeugt** das Design deshalb auf dem NAS aus den Stylesheets, die DSM
tatsächlich lädt:

1. **Einhängepunkt:** DSM bindet die `style.css` jeder Paketoberfläche unter
   `webman/3rdparty/<Paket>/` in den `<head>` der Anmeldeseite und des
   Desktops ein. Früher kann ein Paket nicht eingreifen – noch vor dem ersten
   Zeichnen.
2. **Schatten-Kaskade:** `darkgen.py` liest alle Stylesheets in DSMs
   Ladereihenfolge und kopiert jede Regel, die eine Farbeigenschaft setzt –
   mit gleichem Selektor, dunkler Farbe und einer zusätzlichen ID-Spezifität
   (`:not(#dsmdark)`). Alle Kopien erhalten denselben Zuschlag, schlagen damit
   die Originale und behalten untereinander die ursprüngliche Kaskade
   (inklusive `!important`, Media Queries und Keyframes).
3. **Palette:** Farben werden in OKLCH je nach Rolle umgerechnet (Fläche,
   Text, Rahmen, Schatten). Grautöne werden in einen dunklen Bereich
   gespiegelt, Akzentfarben behalten ihren Farbton – DSM-Blau bleibt
   DSM-Blau. CSS-Variablen werden aufgelöst, sodass die variablenbasierten
   Komponenten dieselbe Palette bekommen.
4. **Bilder:** Oberflächen-Sprites werden eingeordnet (graues Symbol, helles
   Hintergrundbild oder farbiges Icon); nur die ersten beiden werden
   umgefärbt. Dafür gibt es einen kleinen PNG-/SVG-Codec in reinem Python
   (`darkimg.py`), weil DSM keine Bildbibliotheken mitbringt.
5. **Umschalter:** Alle dunklen Regeln stehen in einem einzigen
   `@media (prefers-color-scheme: dark)`-Block. „Automatisch“ braucht
   überhaupt kein Skript; für „Hell“/„Dunkel“ schreibt `DarkMode.core.js` die
   Bedingung dieses Blocks zur Laufzeit um.
6. **Selbstheilend:** Das Design wird beim Paketstart neu erzeugt (also auch
   nach jedem Neustart durch ein DSM-Update). Nach jeder Anmeldung fragt das
   Desktop-Skript `regen.cgi`, ob der Build aktuell ist: Ein Stylesheet mit
   neuer URL (DSM- oder Paket-Update) oder eine geänderte Datei unter gleicher
   URL (Größe und Änderungszeit stehen im Manifest) löst einen Neuaufbau aus,
   und das neue Stylesheet wird ohne Neuladen der Seite eingesetzt.
   Umgefärbte Bilder werden zwischengespeichert, ein Neuaufbau dauert etwa
   3 Sekunden.
7. **Jeder Zugangsweg:** Die Liste der Stylesheets stammt von DSMs
   Startseite, lokal per HTTP oder HTTPS über die in DSM eingestellten Ports
   abgerufen. Kann das NAS sie nicht abrufen (Zugriffsregeln, ungewöhnliche
   Umgebungen), wird die Liste verwendet, die der Browser eines Administrators
   bei der Anmeldung meldet – das Design entsteht also unabhängig davon, wie
   DSM aufgerufen wird. Listen werden nur von Administratoren angenommen, weil
   sie das Design aller Benutzer bestimmen; hell oder dunkel wählt jeder
   Benutzer für sich.
8. **Zur Laufzeit eingefügte Stile:** Manche Apps (zum Beispiel der
   Container Manager) fügen ihr CSS beim Öffnen per JavaScript ein; es liegt
   also nicht als Datei auf dem NAS. Das Desktop-Skript erzeugt die dunklen
   Kopien dieser Regeln im Browser – mit denselben Rollen, derselben Palette
   und demselben Spezifitätszuschlag – und folgt demselben Schalter.

Das helle Design bleibt völlig unverändert: Mit „Hell“ sind die berechneten
Farben aller Elemente identisch mit DSM ohne Paket.

## Update-Sicherheit und Ladereihenfolge

- DSM bietet kein Benutzer-Stylesheet und keine Design-Einstellung. Die
  persönlichen Einstellungen umfassen nur Hintergrundbild und Farben des
  Desktops, das Anmeldeportal nur Hintergrund und Logo.
- Alles unter `/usr/syno/synoman` wird von DSM-Updates ersetzt, deshalb
  schreibt das Paket dort nie. Die Paketdateien liegen in
  `/var/packages/DarkMode` (auf dem Volume); DSM legt den Link unter
  `webman/3rdparty` bei jedem Start neu an.
- Die Wahl pro Benutzer wird mit `SYNO.SDS.UserSettings` in
  `/usr/syno/etc/preference/<Benutzer>/usersettings` gespeichert, das DSM bei
  Updates behält.
- Das erzeugte Stylesheet wird im `<head>` geladen, bevor DSM irgendetwas
  zeichnet. „Automatisch“ greift deshalb schon im ersten Bild. Eine feste
  Wahl, die vom Betriebssystem abweicht, greift, sobald die Desktop-Skripte
  laufen (deutlich unter einer Sekunde).

## Getestete DSM-Versionen

| DSM | Ergebnis |
| --- | --- |
| 7.1.1-42962 (VirtualDSM) | geprüft mit 1.0.11: Erstellung, Fortschrittsanzeige, Taskleisten-Menü, fünf Apps, helles Design; keine Codeänderung nötig |
| 7.2.2-72806 (VirtualDSM) | alle Prüfungen bestanden |
| 7.4.1-90080 (VirtualDSM) | alle Prüfungen bestanden, keine Codeänderung nötig |
| 6.2.4-25556 (VirtualDSM) | ab 1.0.8, eigenes Paket (siehe Installation) |

Prüfungen (Chromium und Firefox): Erzeugung auf dem NAS, Anmeldeseite,
Taskleisten-Menü und Wahl pro Benutzer, Kontrast-Audit von 14 Ansichten
(9 Seiten der Systemsteuerung, File Station, Speicher-Manager,
Ressourcen-Monitor, DSM-Hilfe, Paket-Zentrum) sowie Container Manager unter
7.4.1, Diagramme, unverändertes helles Design (berechnete Farben von
9.000 Elementen verglichen), Selbstheilung nach einem geänderten
System-Stylesheet, Erstellung bei nicht erreichbarer Startseite (Reverse
Proxy).

Seit 1.0.4 (DSM 7.4.1): geänderte DSM-Ports und HTTPS-Weiterleitung, ein
Administrator und zwei normale Benutzer gleichzeitig (getrennte Wahl, Sitzungen,
60 parallele Prüfungen), CSRF-Schutz an und aus. `tests/run.sh` prüft
Porterkennung, Anfragebearbeitung, Rahmenregeln, Fensterrahmen, fehlerhafte
Stylesheets und Bild-Codec offline.

Seit 1.0.5 (DSM 7.4.1): Rahmenbreiten und -arten von 2951 Selektoren aus DSMs
Stylesheets in Firefox mit und ohne Design verglichen (kein Unterschied).

Seit 1.0.6 (DSM 7.4.1, Firefox und Chromium): Fensterrahmen mit der Maus
eingeschaltet und seine Farbe in den Farbdialogen der Browser gewählt und
abgebrochen, an Fenstern, Assistenten und Meldungen, nicht an Menüs und
maximierten Fenstern, bleibt nach dem Neuladen erhalten, im hellen Design aus;
in Firefox auch als normaler Benutzer. Regeln mit offener Klammer oder
Zeichenkette bleiben außen vor, das Protokoll nennt ihre Datei.

Seit 1.0.7 (DSM 7.4.1): Bildadressen mit maskierten Anführungszeichen, wie im
CSS von Secure SignIn, werden richtig gelesen. Vorher konnten sie die letzten
Regeln des Designs abschalten (Fensterrahmen, Lademaske). Geprüft mit allen 97
Stylesheets von DSM: Keine Regel entfällt, und nur die 42 betroffenen haben sich
geändert. Farben, Hintergründe, Rahmen und Schatten von 5885 Elementen sind
gleich wie mit 1.0.6, hell und dunkel.

Seit 1.0.8 (DSM 6.2.4 und 7.4.1): Derselbe Inhalt läuft unter DSM 6.2.4, das
nur Python 2.7 und einen älteren Desktop (Ext 3) hat. Unter DSM 6.2.4 geprüft:
Installation als Paketbenutzer und mit der Signaturprüfung des Paket-Zentrums,
Erstellung auf dem NAS, Anmeldeprüfung der Neuaufbau-Anfrage über die Web-API
von DSM, Kontrast-Audit von 10 Ansichten (Desktop, Systemsteuerung, File Station,
Paket-Zentrum, Ressourcen-Monitor, Speicher-Manager, DSM-Hilfe, Benutzerliste,
Info-Center, Protokoll-Center), Taskleisten-Symbol mit allen Zuständen,
Diagramme (Flotr, auch die eigene Kopie des Protokoll-Centers), Kontrollkästchen,
Optionsfelder und Registerkarten, Fensterrahmen, helles Design.
`tests/run.sh` läuft mit Python 3 und mit Python 2.7 unter DSM 6 durch. Unter
DSM 7.4.1 wurden Taskleiste, Design und Diagramme erneut geprüft.

Seit 1.0.9 (DSM 6.2.4 und 7.4.1): Die drei Korrekturen aus der Prüfung des
SynoCommunity-Pakets gehören jetzt zum Projekt. **Öffnen** im Paket-Zentrum
zeigt das Darstellungsmenü, nach einer Anmeldung oder einem Neuladen bleibt es
geschlossen. Wird das Paket direkt nach dem Start angehalten, bleibt das Design
aus (acht schnelle Start/Stopp-Runden). Der Generator liest Dateien nur noch aus
dem DSM-Webordner und aus installierten Paketen, nicht mehr aus anderen Ordnern
eines Volumes. Geprüft mit einem Update von 1.0.8 auf beiden Versionen.

Seit 1.0.10 (DSM 6.2.4 und 7.4.1): Graue Knöpfe heben sich von der dunklen
Fläche ab (Kontrast 1,33 statt 1,08; im hellen Design von DSM sind es 1,17), und
ihr Aussehen ist im Darstellungsmenü wählbar. Geprüft unter DSM 7.4.1 im
Paket-Zentrum, in der File Station und im Container Manager: jede Auswahl im
Ruhezustand und unter der Maus, deaktivierte Knöpfe und Umschalter (beide
bleiben grau, wenn die übrigen blau sind), die Auswahl nach einem Neuladen,
helles Design unverändert. DSM 6 zeichnet seine Knöpfe mit einem festen Rahmen;
dort hat das Menü keine Einstellungen für Knöpfe.

Seit 1.0.11 (DSM 6.2.4 und 7.4.1): eine Benachrichtigung mit Fortschrittsbalken,
während das Design zum ersten Mal erstellt wird. Geprüft mit leerem
Bildzwischenspeicher und offenem Browser: DSM wird von selbst dunkel, die
Benachrichtigung meldet das und schließt sich. Die Anzeige kostet keine messbare
Zeit (5,2 s mit und ohne sie, wenn die Bilder schon zwischengespeichert sind).
Der Generator läuft mit niedrigerer Priorität. Wird das Paket während der
Erstellung angehalten, bleibt kein Prozess zurück. Unter DSM 6 folgt der
vollständige Aufbau jetzt in derselben Sitzung, wenn sich ein Administrator
anmeldet, während der kurze erste läuft.

Seit 1.0.12 (DSM 6.2.4, 7.1.1 und 7.4.1): Kleine DSM-Symbole mit mehreren
Zuständen (grau, unter der Maus blau) sind lesbar, unter DSM 7.4.1 sind das 172
Bilder mehr. Ein offenes DSM wird nach einem Update des Pakets von selbst wieder
dunkel; geprüft mit Updates von 1.0.11 unter 7.1.1 und 7.4.1. Das Menü kann das
Protokoll anzeigen. Ein offenes DSM im Leerlauf verursacht auf dem NAS keine
Anfragen, keine Prozesse und keine Schreibzugriffe, die Festplatten können also
schlafen.

Was sich von 7.2.2 zu 7.4.1 geändert hat und wie das Paket damit umgeht:

- Die Ladereihenfolge der Modul-Stylesheets ist komplett anders. Der
  Generator liest die tatsächliche Reihenfolge von der Startseite, dafür ist
  keine Änderung nötig.
- Neue Modul-Stylesheets (`AutoUpdateDelayOrCancel`) und gewachsene
  (Speicher-Manager nutzt jetzt 22 statt 1 CSS-Variable, Willkommen-App,
  File Station, Systemsteuerung) werden automatisch erfasst.
- Unverändert: der Einhängepunkt über `webman/3rdparty`, alle globalen
  Design-Tokens, die vom Skript genutzten Desktop-APIs (Taskleiste,
  Benutzereinstellungen, Optionsfelder, Texte, SynoToken), ECharts 4.2.1,
  Python 3.8 und curl.

Um eine neue DSM-Version vorab zu prüfen, auf altem und neuem System die
Bestandsaufnahme ausführen und die Ergebnisse vergleichen:

```bash
sh tools/dsm-inventory.sh > inventory-<Version>.txt
```

### Zwischenspeicher-Fallen, die das Paket abfängt

DSM sendet für Paketdateien keine Cache-Header und bildet seine
Versionsparameter so, dass sie sich bei Paket-Updates nicht ändern:

- `style.css?v=` ist die Änderungszeit von `ui/config`. `build.sh` setzt sie
  neu, damit jeder Paket-Build eine neue URL bekommt.
- `DarkMode.js?v=` ist DSMs eigene Build-Nummer und ändert sich nur mit
  DSM-Updates. `DarkMode.js` ist deshalb ein kleiner, stabiler Lader, der
  `build.json` (nie zwischengespeichert) liest und `DarkMode.core.js` unter
  einer URL lädt, die sich mit jedem Build ändert.
- Ein Neuaufbau auf dem NAS behält die von DSM erzeugte URL. Das Skript
  vergleicht die Signatur im geladenen Stylesheet mit `manifest.json` und
  setzt das aktuelle ein.

## Installation

Paket bauen und im Paket-Zentrum installieren (Manuelle Installation):

```bash
./build.sh
```

Ergebnis sind `dist/DarkMode-<Version>-noarch.spk` (DSM 7.0 oder neuer) und
`dist/DarkMode-<Version>-dsm6-noarch.spk` (DSM 6.2.4) mit gleichem Inhalt, für
jedes Modell. DSM 6 und DSM 7 lehnen jeweils das Paket des anderen ab. Nach dem
Start erscheint in der Taskleiste ein Symbol mit einem halb gefüllten Kreis.
Wird das Paket angehalten, ist das Design aus.

**DSM 6: dem Herausgeber einmal vertrauen.** DSM 6 installiert ab Werk nur
signierte Pakete. Das DSM-6-Paket der Releases ist signiert. Unter
**Paket-Zentrum > Einstellungen > Zertifikat**
[`docs/signing-key.asc`](docs/signing-key.asc) importieren (liegt auch jedem
Release bei; Fingerabdruck `0CFD 9BBC 9174 BE77 8098  0AD6 9857 735D F970 DC25`)
und unter **Paket-Zentrum > Einstellungen > Allgemein** die Vertrauensstufe
*Synology Inc. und vertrauenswürdige Herausgeber* beibehalten. DSM 6 prüft dann
bei der Installation die Signatur (mit Zeitstempel von Synology). Ohne
importiertes Zertifikat geht auch die Vertrauensstufe *Jeder Herausgeber*. Mit
`SIGN_KEY=<Fingerabdruck>` (und `GNUPGHOME` auf den Schlüssel) signiert
`build.sh` das DSM-6-Paket selbst mit `tools/sign-spk.py`.

Die erste Erstellung dauert einige Sekunden, auf langsameren Modellen bis zu
einigen Minuten; bis dahin bleibt DSM hell, und eine Benachrichtigung auf dem
Desktop zeigt den Fortschritt, ebenso das Menü in der Taskleiste. Unter DSM 6
wird der größte Teil des Designs nach einer Neuinstallation erst erstellt, wenn
sich zum ersten Mal ein Administrator anmeldet; bis dahin ist nur ein Teil des
Desktops dunkel.

Wenn etwas nicht klappt, öffnet **Protokoll anzeigen** unten im Taskleisten-Menü
das Protokoll mit den Versionen von Paket und DSM, dem Modell und dem Browser
(nur für Administratoren). **Kopieren** legt es für eine Meldung in die
Zwischenablage; von selbst wird nichts verschickt. Die Datei ist
`/var/packages/<Paket>/var/regen.log`, unter DSM 6 in `etc` statt `var`.

## Grenzen

- Seiten außerhalb des DSM-Desktops (Synology Photos, Drive, Office und
  andere Apps in eigenen Browser-Tabs) und Inhalte von anderen Servern
  (Hilfe-Artikel von help.synology.com) werden nicht eingefärbt.
- Canvas-Zeichnungen außer ECharts und Flotr und Farben, die Skripte als Inline-Styles
  setzen, behalten ihre hellen Farben.
- Eine feste Wahl („Dunkel“ bei hellem Betriebssystem) kann beim Laden kurz
  das helle Design zeigen.

## Entwicklung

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

## Lizenz

GPL-3.0, siehe [LICENSE](LICENSE).
