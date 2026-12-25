<h1 align="center">Tests</h1>

<p align="center">
  <a href="testing.de.md">Deutsche Fassung</a>
</p>

What was checked in [Dark Mode for DSM](../README.md), and how. Real devices are
listed in the [README](../README.md#devices).

## Virtual DSM

| DSM | Result |
| --- | --- |
| 7.1.1-42962 (VirtualDSM) | checked with 1.0.11: generation, progress, tray menu, five apps, light mode; no code changes needed |
| 7.2.2-72806 (VirtualDSM) | all checks passed |
| 7.4.1-90080 (VirtualDSM) | all checks passed, no code changes needed |
| 6.2.4-25556 (VirtualDSM) | since 1.0.8, with its own package |

Checks (Chromium and Firefox): generation on the NAS, login page, tray menu
and per-user choice, contrast audit of 14 views (9 Control Panel pages,
File Station, Storage Manager, Resource Monitor, DSM Help, Package Center)
plus Container Manager on 7.4.1, charts, light mode unchanged (computed
colors of 9,000 elements compared), self-healing after a changed system
stylesheet, build when the start page is not reachable (reverse proxy).

## Checks by version

The newest version comes first.

### Add-on for web apps 0.9.0

*DSM 7.4.1; with Dark Mode for DSM 1.0.15*

Pages of Drive, Calendar, Contacts and Office (document, spreadsheet, slides), opened
from DSM and by their own addresses, with menus, settings, dialogs and the preview of
Drive: no light areas besides the paper of documents. Login pages of Drive, Calendar,
Contacts and Photos, and signing in on the page of Drive. The user's choice of
light or dark counts there as well. The web server delivers the original files byte for
byte behind the few added lines; it was checked on DSM's ports and on port 80,
with and without a domain of its own for DSM, with the package stopped, started and
installed through Package Center. Installing it reloads the web server and restarts
nothing. Pages behind a shared link of Drive load none of the added lines, for guests
and for signed-in users. Users who are not administrators were imitated by letting
the NAS refuse new stylesheets: Drive, Calendar and Contacts are dark all the same.
DSM 7.1.1 refuses the package and keeps everything as it is.

### 1.0.15

*DSM 6.2.4, 7.1.1 and 7.4.1*

Supports the add-on for web apps; nothing visible changes on the desktop. The button on
the login pages of single apps keeps the color of the app. `tests/run.sh` passes with
Python 3 and with Python 2.7 on DSM 6.

### 1.0.14

*DSM 6.2.4, 7.1.1 and 7.4.1*

Icons that DSM packs into one image with others (the tool bar of File Station)
are recolored one by one, and the large icons on empty pages stand out from the
background. All 6057 PNG images of a DSM 7.4.1 with several packages were
compared with 1.0.13: 59 more are recolored, 360 get other tones, 57 keep their
own colors now. Those are QR codes, which many scanners cannot read inverted,
photos, screenshots and drawings of NAS models. Articles in DSM Help are dark,
from the NAS as well as from Synology's server, also after following a link
and when the mode changes; charts of Storage
Analyzer, the login titles of Audio Station and File Station and the start
picture of Drive ShareSync are readable. The form of Support Center comes from
Synology's servers and was checked with a stand-in only. The wallpaper of the
login page keeps DSM's own slight darkening, also after signing out.

### 1.0.12

*DSM 6.2.4, 7.1.1 and 7.4.1*

Small DSM icons that come in several
states (grey at rest, blue under the mouse) are readable, 172 more images on
DSM 7.4.1. An open DSM desktop turns dark again by itself after an update of
the package; checked with updates from 1.0.11 on 7.1.1 and 7.4.1. The menu can
show the log. An open desktop that is idle causes no requests, no processes and
no writes on the NAS, so its disks can sleep.

### 1.0.11

*DSM 6.2.4 and 7.4.1*

A notification with a progress bar while the
theme is created for the first time. Checked with an empty image cache and an
open browser: DSM turns dark by itself, the notification says so and closes. The
display costs no measurable time (5.2 s with and without it when the images are
cached). The generator runs with a lower priority. Stopping the package during a
build leaves no process behind. On DSM 6 the full build now follows in the same
session when an administrator signs in while the short first one is running.

### 1.0.10

*DSM 6.2.4 and 7.4.1*

Grey buttons stand out from the dark
surface (contrast 1.33 instead of 1.08; DSM's light theme has 1.17), and their
look can be chosen in the appearance menu. Checked on DSM 7.4.1 in Package
Center, File Station and Container Manager: every choice at rest and under the
mouse, disabled buttons and button groups (both stay grey when the others are
blue), the choice after a reload, light theme unchanged. DSM 6 draws its buttons
with a solid border; there the menu has no button settings.

### 1.0.9

*DSM 6.2.4 and 7.4.1*

The three corrections from the review of the
SynoCommunity package are part of the project. **Open** in Package Center shows
the appearance menu, and the menu stays closed after a login or a reload.
Stopping the package right after its start keeps the theme off (eight quick
start/stop rounds). The generator reads files only from the DSM web root and
from installed packages, no longer from other folders of a volume. Checked with
an update from 1.0.8 on both versions.

### 1.0.8

*DSM 6.2.4 and 7.4.1*

The same contents run on DSM 6.2.4, which
has only Python 2.7 and an older desktop (Ext 3). Checked on DSM 6.2.4:
installation as the package user and with the signature check of Package
Center, generation on the NAS, sign-in check of the rebuild request through
DSM's Web API, contrast audit of 10 views (desktop, Control Panel, File Station,
Package Center, Resource Monitor, Storage Manager, DSM Help, user list, Info
Center, Log Center), tray button with all states, charts (Flotr, also the
own copy of Log Center), checkboxes, radio buttons and tabs, window border,
light mode. `tests/run.sh` passes with Python 3 and with Python 2.7 on DSM 6.
On DSM 7.4.1 the tray, the theme and the charts were checked again.

### 1.0.7

*DSM 7.4.1*

Image addresses with escaped quotes, as in the CSS of
Secure SignIn, are read correctly. Before, they could disable the last rules of
the theme (window border, loading mask). Checked with all 97 stylesheets of DSM:
no rule is left out, and only the 42 affected ones changed. Colors, backgrounds,
borders and shadows of 5885 elements are the same as with 1.0.6, light and dark.

### 1.0.6

*DSM 7.4.1, Firefox and Chromium*

Window border switched on with
the mouse and its color chosen and canceled in the browsers' own color dialogs,
on windows, wizards and message boxes, not on menus and maximized windows, kept
after a reload, off in light mode; in Firefox also as a normal user. Rules with
an open bracket or string are left out and their file is named in the log.

### 1.0.5

*DSM 7.4.1*

Border widths and styles of 2951 selectors from DSM's
stylesheets compared in Firefox with and without the theme (no difference).

### 1.0.4

*DSM 7.4.1*

Changed DSM ports and HTTPS redirect, an administrator
and two normal users at the same time (separate choices, sessions, 60 parallel
checks), CSRF protection on and off. `tests/run.sh` covers port detection, the
request handler, the border rules, the window border, broken stylesheets
and the image codec offline.

## DSM 7.2.2 to 7.4.1: what changed

- The load order of the module stylesheets is completely different. The
  generator reads the actual order from the start page, so this needs no
  change.
- New module stylesheets (`AutoUpdateDelayOrCancel`) and larger ones
  (Storage Manager now uses 22 CSS variables instead of 1, Welcome app,
  File Station, Control Panel) are picked up automatically.
- Unchanged: the `webman/3rdparty` stylesheet hook, all root design tokens,
  the desktop APIs used by the script (tray, user settings, radio buttons,
  texts, SynoToken), ECharts 4.2.1, Python 3.8 and curl.

To check a new DSM version before relying on it, run the inventory on the old
and the new system and compare the results:

```bash
sh tools/dsm-inventory.sh > inventory-<version>.txt
```
