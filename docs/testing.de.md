<h1 align="center">Tests</h1>

<p align="center">
  <a href="testing.md">English version</a>
</p>

Was in [Dark Mode für DSM](../README.de.md) geprüft wurde, und wie. Echte Geräte
stehen in der [README](../README.de.md#geräte).

## Virtual DSM

| DSM | Ergebnis |
| --- | --- |
| 7.1.1-42962 (VirtualDSM) | geprüft mit 1.0.11: Erstellung, Fortschrittsanzeige, Taskleisten-Menü, fünf Apps, helles Design; keine Codeänderung nötig |
| 7.2.2-72806 (VirtualDSM) | alle Prüfungen bestanden |
| 7.4.1-90080 (VirtualDSM) | alle Prüfungen bestanden, keine Codeänderung nötig |
| 6.2.4-25556 (VirtualDSM) | ab 1.0.8, mit eigenem Paket |

Prüfungen (Chromium und Firefox): Erzeugung auf dem NAS, Anmeldeseite,
Taskleisten-Menü und Wahl pro Benutzer, Kontrast-Audit von 14 Ansichten
(9 Seiten der Systemsteuerung, File Station, Speicher-Manager,
Ressourcen-Monitor, DSM-Hilfe, Paket-Zentrum) sowie Container Manager unter
7.4.1, Diagramme, unverändertes helles Design (berechnete Farben von
9.000 Elementen verglichen), Selbstheilung nach einem geänderten
System-Stylesheet, Erstellung bei nicht erreichbarer Startseite (Reverse
Proxy).

## Prüfungen nach Version

Die neueste Version steht zuerst.

### Zusatz für Web-Apps 0.9.0

*DSM 7.4.1; mit Dark Mode for DSM 1.0.15*

Seiten von Drive, Calendar, Contacts und Office (Dokument, Tabelle, Folien), aus DSM
heraus und über ihre eigenen Adressen geöffnet, mit Menüs, Einstellungen, Dialogen und
der Vorschau von Drive: keine hellen Flächen außer dem Papier der Dokumente.
Anmeldeseiten von Drive, Calendar, Contacts und Photos sowie die Anmeldung auf der Seite
von Drive. Die Wahl des Benutzers zwischen Hell und Dunkel gilt auch dort. Der Webserver
liefert die Originaldateien hinter den wenigen ergänzten Zeilen bytegenau aus; geprüft
auf DSMs Ports und auf Port 80, mit und ohne eigene Domain für DSM, mit
angehaltenem, gestartetem und über das Paket-Zentrum installiertem Paket. Die
Installation lädt den Webserver neu und startet nichts anderes neu. Seiten hinter einem
Freigabe-Link von Drive laden keine der ergänzten Zeilen, weder für Gäste noch für
angemeldete Benutzer. Benutzer ohne Administratorrechte wurden nachgestellt, indem das
NAS neue Stylesheets ablehnte: Drive, Calendar und Contacts sind trotzdem dunkel. DSM 7.1.1 lehnt das
Paket ab und lässt alles, wie es ist.

### 1.0.15

*DSM 6.2.4, 7.1.1 und 7.4.1*

Unterstützt den Zusatz für Web-Apps; am Desktop ändert sich nichts Sichtbares. Der Knopf
auf den Anmeldeseiten einzelner Apps behält deren Farbe. `tests/run.sh` läuft mit
Python 3 und unter DSM 6 mit Python 2.7 durch.

### 1.0.14

*DSM 6.2.4, 7.1.1 und 7.4.1*

Symbole, die DSM mit anderen in ein Bild packt (die Werkzeugleiste der File
Station), werden einzeln umgefärbt, und die großen Symbole auf leeren Seiten
heben sich vom Hintergrund ab. Alle 6057 PNG-Bilder eines DSM 7.4.1 mit mehreren
Paketen wurden mit 1.0.13 verglichen: 59 weitere werden umgefärbt, 360 bekommen
andere Töne, 57 behalten jetzt ihre eigenen Farben. Das sind QR-Codes, die viele
Scanner umgekehrt nicht lesen können, Fotos, Bildschirmfotos und Zeichnungen von
NAS-Modellen. Artikel der DSM-Hilfe sind dunkel, vom NAS wie von
Synologys Server, auch nach einem Klick auf einen Link und beim Wechsel des
Modus; Diagramme des Speicher-Analysators, die
Anmeldetitel von Audio Station und File Station und das Startbild von Drive
ShareSync sind lesbar. Das Formular des Support-Centers kommt von Synologys
Servern und wurde nur mit einem Nachbau geprüft. Das
Hintergrundbild der Anmeldeseite behält DSMs eigene leichte Abdunklung, auch nach
dem Abmelden.

### 1.0.12

*DSM 6.2.4, 7.1.1 und 7.4.1*

Kleine DSM-Symbole mit mehreren
Zuständen (grau, unter der Maus blau) sind lesbar, unter DSM 7.4.1 sind das 172
Bilder mehr. Ein offenes DSM wird nach einem Update des Pakets von selbst wieder
dunkel; geprüft mit Updates von 1.0.11 unter 7.1.1 und 7.4.1. Das Menü kann das
Protokoll anzeigen. Ein offenes DSM im Leerlauf verursacht auf dem NAS keine
Anfragen, keine Prozesse und keine Schreibzugriffe, die Festplatten können also
schlafen.

### 1.0.11

*DSM 6.2.4 und 7.4.1*

Eine Benachrichtigung mit Fortschrittsbalken,
während das Design zum ersten Mal erstellt wird. Geprüft mit leerem
Bildzwischenspeicher und offenem Browser: DSM wird von selbst dunkel, die
Benachrichtigung meldet das und schließt sich. Die Anzeige kostet keine messbare
Zeit (5,2 s mit und ohne sie, wenn die Bilder schon zwischengespeichert sind).
Der Generator läuft mit niedrigerer Priorität. Wird das Paket während der
Erstellung angehalten, bleibt kein Prozess zurück. Unter DSM 6 folgt der
vollständige Aufbau jetzt in derselben Sitzung, wenn sich ein Administrator
anmeldet, während der kurze erste läuft.

### 1.0.10

*DSM 6.2.4 und 7.4.1*

Graue Knöpfe heben sich von der dunklen
Fläche ab (Kontrast 1,33 statt 1,08; im hellen Design von DSM sind es 1,17), und
ihr Aussehen ist im Darstellungsmenü wählbar. Geprüft unter DSM 7.4.1 im
Paket-Zentrum, in der File Station und im Container Manager: jede Auswahl im
Ruhezustand und unter der Maus, deaktivierte Knöpfe und Umschalter (beide
bleiben grau, wenn die übrigen blau sind), die Auswahl nach einem Neuladen,
helles Design unverändert. DSM 6 zeichnet seine Knöpfe mit einem festen Rahmen;
dort hat das Menü keine Einstellungen für Knöpfe.

### 1.0.9

*DSM 6.2.4 und 7.4.1*

Die drei Korrekturen aus der Prüfung des
SynoCommunity-Pakets gehören jetzt zum Projekt. **Öffnen** im Paket-Zentrum
zeigt das Darstellungsmenü, nach einer Anmeldung oder einem Neuladen bleibt es
geschlossen. Wird das Paket direkt nach dem Start angehalten, bleibt das Design
aus (acht schnelle Start/Stopp-Runden). Der Generator liest Dateien nur noch aus
dem DSM-Webordner und aus installierten Paketen, nicht mehr aus anderen Ordnern
eines Volumes. Geprüft mit einem Update von 1.0.8 auf beiden Versionen.

### 1.0.8

*DSM 6.2.4 und 7.4.1*

Derselbe Inhalt läuft unter DSM 6.2.4, das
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

### 1.0.7

*DSM 7.4.1*

Bildadressen mit maskierten Anführungszeichen, wie im
CSS von Secure SignIn, werden richtig gelesen. Vorher konnten sie die letzten
Regeln des Designs abschalten (Fensterrahmen, Lademaske). Geprüft mit allen 97
Stylesheets von DSM: Keine Regel entfällt, und nur die 42 betroffenen haben sich
geändert. Farben, Hintergründe, Rahmen und Schatten von 5885 Elementen sind
gleich wie mit 1.0.6, hell und dunkel.

### 1.0.6

*DSM 7.4.1, Firefox und Chromium*

Fensterrahmen mit der Maus
eingeschaltet und seine Farbe in den Farbdialogen der Browser gewählt und
abgebrochen, an Fenstern, Assistenten und Meldungen, nicht an Menüs und
maximierten Fenstern, bleibt nach dem Neuladen erhalten, im hellen Design aus;
in Firefox auch als normaler Benutzer. Regeln mit offener Klammer oder
Zeichenkette bleiben außen vor, das Protokoll nennt ihre Datei.

### 1.0.5

*DSM 7.4.1*

Rahmenbreiten und -arten von 2951 Selektoren aus DSMs
Stylesheets in Firefox mit und ohne Design verglichen (kein Unterschied).

### 1.0.4

*DSM 7.4.1*

Geänderte DSM-Ports und HTTPS-Weiterleitung, ein
Administrator und zwei normale Benutzer gleichzeitig (getrennte Wahl, Sitzungen,
60 parallele Prüfungen), CSRF-Schutz an und aus. `tests/run.sh` prüft
Porterkennung, Anfragebearbeitung, Rahmenregeln, Fensterrahmen, fehlerhafte
Stylesheets und Bild-Codec offline.

## Von DSM 7.2.2 zu 7.4.1: was sich geändert hat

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
