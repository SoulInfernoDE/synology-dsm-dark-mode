<h1 align="center">Funktionsweise</h1>

<p align="center">
  <a href="how-it-works.md">English version</a>
</p>

Der technische Hintergrund von [Dark Mode für DSM](../README.de.md).

## Erzeugung des Designs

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
   umgefärbt. Ein Bild, das ein Symbol in mehreren Zuständen zeigt (grau, unter
   der Maus blau), behält seine farbigen Zustände; nur der graue wird umgefärbt.
   Mischt ein Bild viele Symbole, wird jedes für sich beurteilt. Fotos,
   Bildschirmfotos und QR-Codes bleiben, wie sie sind.
   Dafür gibt es einen kleinen PNG-/SVG-Codec in reinem Python
   (`darkimg.py`), weil DSM keine Bildbibliotheken mitbringt.
5. **Umschalter:** Alle dunklen Regeln stehen in einem einzigen
   `@media (prefers-color-scheme: dark)`-Block. „Automatisch“ braucht
   überhaupt kein Skript; für „Hell“/„Dunkel“ schreibt `DarkMode.core.js` die
   Bedingung dieses Blocks zur Laufzeit um.
6. **Selbstheilend:** Das Design wird beim Paketstart neu erzeugt (also auch
   nach jedem Neustart durch ein DSM-Update). Nach jeder Anmeldung fragt das
   Desktop-Skript `regen.cgi`, ob der Build aktuell ist: Ein Stylesheet mit
   neuer URL (DSM- oder Paket-Update) oder eine geänderte Datei unter gleicher
   URL (Größe und Prüfsumme stehen im Manifest) löst einen Neuaufbau aus,
   und das neue Stylesheet wird ohne Neuladen der Seite eingesetzt.
   Umgefärbte Bilder werden zwischengespeichert, ein Neuaufbau dauert einige
   Sekunden. Ein offener Desktop im Leerlauf fragt nichts ab, die Festplatten
   des NAS können also schlafen.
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
9. **Apps mit eigener Seite** (Drive, Office, Calendar, Contacts) brauchen den
   Zusatz aus `webapps/`. DSM bindet dort nur die Stile dieser App ein und
   startet kein anderes Paket. Der Zusatz bringt mit DSMs eigenem Weg für Pakete
   (`web-config` in `conf/resource`) eine Regel für den Webserver mit: Eine
   kleine Datei, die nur solche Seiten laden, wird mit ein paar Zeilen
   (`web/standalone.js`) und dahinter dem Original beantwortet, bei jedem Aufruf
   frisch. Diese Zeilen bitten DSM, die Dark-Mode-App auf dieser Seite
   mitzustarten, oder binden auf der Anmeldeseite der App deren Stylesheet ein.
   Von DSM und den Apps wird nichts kopiert oder verändert, der Desktop und seine
   Anmeldeseite laden diese Dateien nicht, und DSM entfernt die Regel, sobald der
   Zusatz angehalten wird. DSM 7.4.1 nimmt das von jedem Paket an; DSM 7.1.1
   behält es von Synology signierten Paketen vor. Außerdem prüft DSM vor dem
   Start eines solchen Pakets die ganze Webserver-Konfiguration, daher das eigene
   Paket. Stylesheets, die das NAS noch nicht kennt, rechnet zuerst der Browser
   um. Regeln für den Inhalt von Office-Dokumenten bleiben weg: Papier bleibt
   weiß.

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

## Diagramme und Paket-Icons

- Diagramme (ECharts, zum Beispiel im Ressourcen-Monitor; Flotr unter DSM 6)
  werden über ihre eigenen Farboptionen eingefärbt, nicht mit einem
  Invertierungsfilter: Die Farben der Datenreihen bleiben erhalten.
- Paket-Icons im Paket-Zentrum bleiben so, wie ihre Autoren sie gezeichnet
  haben. Icons, die auf dem dunklen Hintergrund weitgehend verschwinden würden
  (dunkle Formen ohne hellen Rand), bekommen eine helle Kachel hinterlegt.

## Fortschritt und Protokoll

- Während der ersten Erstellung trägt der Generator den Prozentwert in
  `ui/status.json` ein, höchstens alle zwei Sekunden, und der Desktop zeigt ihn
  in der DSM-eigenen Benachrichtigung. Der Generator läuft mit niedrigerer
  Priorität (nice 10).
- Das Protokoll ist `/var/packages/<Paket>/var/regen.log`, unter DSM 6 in `etc`
  statt `var`. Das Protokoll-Fenster im Taskleisten-Menü bekommt die letzten
  Zeilen von `regen.cgi`, das nur Administratoren antwortet.

## Zwischenspeicher-Fallen, die das Paket abfängt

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
