<h1 align="center">Dark Mode for DSM</h1>

<p align="center"><img src="assets/icon.svg" width="128" alt="Dark Mode for DSM logo"></p>

<p align="center">
  <a href="README.de.md">Deutsche Fassung</a>
</p>

A real dark theme for the Synology DSM 7 desktop (and DSM 6.2.4), delivered as
a normal DSM package (no root, no changes to system files, survives DSM
updates).

> **Please regard it as a beta.** Package Center offers it as a normal package,
> so that everyone can find it, but it still needs tests with more DSM versions
> on real devices. If something does not look right, use **Show log** in the
> taskbar menu and [report it](https://github.com/SoulInfernoDE/synology-dsm-dark-mode/issues).
> Reports that it works on your model are welcome, too.

- Login page, desktop, taskbar, widgets, Control Panel, Package Center,
  File Station, Storage Manager, Resource Monitor, DSM Help, Security Advisor,
  Support Center and the other built-in apps.
- **Automatic** (follows the dark mode of your operating system, no flash on
  page load), **Light** or **Dark** – chosen per DSM user from a tray button in
  the taskbar. The choice is stored in the user's DSM settings, so it follows
  the user to every browser.
- Optional **border around windows and dialogs** in a color of your choice, so
  dark windows stand out from a dark wallpaper (off by default, per user, in the
  same menu; only in the dark theme).
- **Look of the grey buttons** (DSM 7, only in the dark theme): **Subtle**,
  **Normal**, **Strong** or **Blue**, each shown as a preview in the menu. The
  frame a button gets under the mouse can stay visible all the time and can have
  its own color or the one of the window border.
- Charts (ECharts, e.g. Resource Monitor; Flotr on DSM 6) are themed through
  their own color options, not with an inverting filter: series colors stay as
  they are.
- Package icons in Package Center stay as their authors drew them. Icons that
  would largely vanish on the dark background (dark shapes without a light
  outline) get a light plate behind them.

![Control Panel and widgets in dark mode](docs/screenshots/desktop-en.png)

| Resource Monitor | Appearance menu in the taskbar |
| --- | --- |
| ![Resource Monitor in dark mode](docs/screenshots/resource-monitor-en.png) | ![Appearance menu with Automatic, Light and Dark, the window border and the look of the buttons](docs/screenshots/appearance-menu-en.png) |

## How it works

DSM 7 has no theme support. Its newer components (syno-vue-components) use
CSS variables, but most of the interface is ExtJS with hard-coded colors and
grey PNG/SVG sprites made for white backgrounds. A hand-written theme would
break with every DSM or package update. This package therefore **generates**
the theme on the NAS from the stylesheets DSM actually loads:

1. **Hook:** DSM links the `style.css` of every package UI under
   `webman/3rdparty/<package>/` into the `<head>` of the login page and the
   desktop. That is the earliest point a package can reach, before the first
   paint.
2. **Shadow cascade:** `darkgen.py` reads all stylesheets in DSM's load order
   and copies every rule that sets a color related property, with the same
   selector, a dark color and one extra ID of specificity
   (`:not(#dsmdark)`). All copies get the same boost, so they beat the
   originals while keeping the original cascade among themselves (including
   `!important`, media queries and keyframes).
3. **Palette:** colors are converted in OKLCH depending on their role
   (surface, text, border, shadow). Grey tones are inverted into a dark range,
   accent colors keep their hue, so DSM blue stays DSM blue. CSS variables
   are resolved, so the variable based components get the same palette.
4. **Images:** interface sprites are classified (grey glyph, light
   background image or colored icon) and only the first two are recolored.
   This uses a small PNG/SVG codec in plain Python (`darkimg.py`), because DSM
   has no imaging libraries.
5. **Switch:** all dark rules sit in one `@media (prefers-color-scheme: dark)`
   block. "Automatic" needs no script at all; for "Light"/"Dark"
   `DarkMode.core.js` rewrites the condition of that block at runtime.
6. **Self-healing:** the theme is rebuilt when the package starts (also after
   every DSM update reboot). After each login the desktop script asks
   `regen.cgi` whether the build is current: a stylesheet with a new URL
   (DSM or package update) or a changed file under the same URL (size and
   change time are recorded in the manifest) starts a rebuild, and the new
   stylesheet is swapped in without reloading the page. Recolored images are
   cached, so a rebuild takes about 3 seconds.
7. **Any access path:** the list of stylesheets comes from DSM's start page,
   fetched locally over HTTP or HTTPS on the ports DSM is set to. When the NAS
   cannot fetch it (access rules, unusual setups), the list an administrator's
   browser reports at login is used instead, so the theme is built however
   DSM is reached. Lists are only taken from administrators, because they
   shape the theme of all users; the light/dark choice is each user's own.
8. **Styles added at runtime:** some apps (for example Container Manager)
   insert their CSS from JavaScript when they open, so it is not on the NAS
   as a file. The desktop script makes the dark copies of those rules in the
   browser, with the same roles, palette and specificity boost, and follows
   the same switch.

The light theme is not changed at all: with "Light" the computed colors of
all elements are identical to DSM without the package.

## Update safety and loading order

- DSM offers no user stylesheet or theme setting. The personal settings only
  cover wallpaper and colors of the desktop, the login portal only background
  and logo.
- Everything below `/usr/syno/synoman` is replaced by DSM updates, so the
  package never writes there. Package files live in `/var/packages/DarkMode`
  (on the volume); DSM re-creates the `webman/3rdparty` link on every boot.
- The per-user choice is stored with `SYNO.SDS.UserSettings` in
  `/usr/syno/etc/preference/<user>/usersettings`, which DSM keeps across
  updates.
- The generated stylesheet is loaded in the `<head>` before DSM renders
  anything. "Automatic" is therefore applied on the very first frame. A
  forced choice that differs from the operating system is applied once the
  desktop scripts run (well under a second).

## Tested DSM versions

| DSM | Result |
| --- | --- |
| 7.1.1-42962 (VirtualDSM) | checked with 1.0.11: generation, progress, tray menu, five apps, light mode; no code changes needed |
| 7.2.2-72806 (VirtualDSM) | all checks passed |
| 7.4.1-90080 (VirtualDSM) | all checks passed, no code changes needed |
| 6.2.4-25556 (VirtualDSM) | since 1.0.8, own package (see Installation) |

Checks (Chromium and Firefox): generation on the NAS, login page, tray menu
and per-user choice, contrast audit of 14 views (9 Control Panel pages,
File Station, Storage Manager, Resource Monitor, DSM Help, Package Center)
plus Container Manager on 7.4.1, charts, light mode unchanged (computed
colors of 9,000 elements compared), self-healing after a changed system
stylesheet, build when the start page is not reachable (reverse proxy).

Since 1.0.4 (DSM 7.4.1): changed DSM ports and HTTPS redirect, an administrator
and two normal users at the same time (separate choices, sessions, 60 parallel
checks), CSRF protection on and off. `tests/run.sh` covers port detection, the
request handler, the border rules, the window border, broken stylesheets
and the image codec offline.

Since 1.0.5 (DSM 7.4.1): border widths and styles of 2951 selectors from DSM's
stylesheets compared in Firefox with and without the theme (no difference).

Since 1.0.6 (DSM 7.4.1, Firefox and Chromium): window border switched on with
the mouse and its color chosen and canceled in the browsers' own color dialogs,
on windows, wizards and message boxes, not on menus and maximized windows, kept
after a reload, off in light mode; in Firefox also as a normal user. Rules with
an open bracket or string are left out and their file is named in the log.

Since 1.0.7 (DSM 7.4.1): image addresses with escaped quotes, as in the CSS of
Secure SignIn, are read correctly. Before, they could disable the last rules of
the theme (window border, loading mask). Checked with all 97 stylesheets of DSM:
no rule is left out, and only the 42 affected ones changed. Colors, backgrounds,
borders and shadows of 5885 elements are the same as with 1.0.6, light and dark.

Since 1.0.8 (DSM 6.2.4 and 7.4.1): the same contents run on DSM 6.2.4, which
has only Python 2.7 and an older desktop (Ext 3). Checked on DSM 6.2.4:
installation as the package user and with the signature check of Package
Center, generation on the NAS, sign-in check of the rebuild request through
DSM's Web API, contrast audit of 10 views (desktop, Control Panel, File Station,
Package Center, Resource Monitor, Storage Manager, DSM Help, user list, Info
Center, Log Center), tray button with all states, charts (Flotr, also the
own copy of Log Center), checkboxes, radio buttons and tabs, window border,
light mode. `tests/run.sh` passes with Python 3 and with Python 2.7 on DSM 6.
On DSM 7.4.1 the tray, the theme and the charts were checked again.

Since 1.0.9 (DSM 6.2.4 and 7.4.1): the three corrections from the review of the
SynoCommunity package are part of the project. **Open** in Package Center shows
the appearance menu, and the menu stays closed after a login or a reload.
Stopping the package right after its start keeps the theme off (eight quick
start/stop rounds). The generator reads files only from the DSM web root and
from installed packages, no longer from other folders of a volume. Checked with
an update from 1.0.8 on both versions.

Since 1.0.10 (DSM 6.2.4 and 7.4.1): grey buttons stand out from the dark
surface (contrast 1.33 instead of 1.08; DSM's light theme has 1.17), and their
look can be chosen in the appearance menu. Checked on DSM 7.4.1 in Package
Center, File Station and Container Manager: every choice at rest and under the
mouse, disabled buttons and button groups (both stay grey when the others are
blue), the choice after a reload, light theme unchanged. DSM 6 draws its buttons
with a solid border; there the menu has no button settings.

Since 1.0.11 (DSM 6.2.4 and 7.4.1): a notification with a progress bar while the
theme is created for the first time. Checked with an empty image cache and an
open browser: DSM turns dark by itself, the notification says so and closes. The
display costs no measurable time (5.2 s with and without it when the images are
cached). The generator runs with a lower priority. Stopping the package during a
build leaves no process behind. On DSM 6 the full build now follows in the same
session when an administrator signs in while the short first one is running.

Since 1.0.12 (DSM 6.2.4, 7.1.1 and 7.4.1): small DSM icons that come in several
states (grey at rest, blue under the mouse) are readable, 172 more images on
DSM 7.4.1. An open DSM desktop turns dark again by itself after an update of
the package; checked with updates from 1.0.11 on 7.1.1 and 7.4.1. The menu can
show the log. An open desktop that is idle causes no requests, no processes and
no writes on the NAS, so its disks can sleep.

What changed from 7.2.2 to 7.4.1 and how the package copes with it:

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

### Caching pitfalls handled by the package

DSM sends no cache headers for package files and builds its version
parameters in ways that do not change on package updates:

- `style.css?v=` is the change time of `ui/config`. `build.sh` touches that
  file, so every package build gets a new URL.
- `DarkMode.js?v=` is DSM's own build number and only changes with DSM
  updates. `DarkMode.js` is therefore a small, stable loader that reads
  `build.json` (never cached) and loads `DarkMode.core.js` under a URL that
  changes with every build.
- A rebuild on the NAS keeps the URL DSM generated. The script compares the
  signature inside the loaded stylesheet with `manifest.json` and swaps in the
  current one.

## Installation

Build the package and install it with Package Center (Manual Install):

```bash
./build.sh
```

The results are `dist/DarkMode-<version>-noarch.spk` (DSM 7.0 or later) and
`dist/DarkMode-<version>-dsm6-noarch.spk` (DSM 6.2.4), with the same contents,
for any model. DSM 6 and DSM 7 each refuse the other's package. After the
start, a button with a half filled circle appears in the taskbar. Stopping the
package turns the theme off.

**DSM 6: trust the publisher once.** DSM 6 installs only signed packages by
default. The DSM 6 package of the releases is signed. In **Package Center >
Settings > Certificate**, import [`docs/signing-key.asc`](docs/signing-key.asc)
(also attached to every release; fingerprint
`0CFD 9BBC 9174 BE77 8098  0AD6 9857 735D F970 DC25`) and keep the trust level
*Synology Inc. and trusted publishers* under **Package Center > Settings >
General**. DSM 6 then checks the signature (timestamped by Synology) when
installing. Without importing the certificate, the trust level *Any publisher*
works as well. With `SIGN_KEY=<fingerprint>` (and `GNUPGHOME` pointing to the
key), `build.sh` signs the DSM 6 package itself with `tools/sign-spk.py`.

The first build takes a few seconds, on slower models up to a few minutes;
until then DSM stays light and a notification on the desktop shows the progress,
as does the taskbar menu. On DSM 6 most of the theme is created after a new
installation when an administrator signs in for the first time; until then only a
part of the desktop is dark.

If something does not work, **Show log** at the bottom of the taskbar menu opens
the log with the versions of the package and of DSM, the model and the browser
(administrators only). **Copy** puts it into the clipboard for a report; nothing
is sent by itself. The file is `/var/packages/<package>/var/regen.log`, on DSM 6
in `etc` instead of `var`.

## Limitations

- Pages that are not part of the DSM desktop (Synology Photos, Drive,
  Office and other apps opened in their own browser tab) and content loaded
  from other servers (help articles from help.synology.com) are not themed.
- Canvas drawings other than ECharts and Flotr and colors set by scripts as
  inline styles keep their light colors.
- A forced choice ("Dark" with a light operating system) can show the light
  theme for a moment while the page loads.

## Development

```
src/lib/darkgen.py      stylesheet generator (Python 3.8 or 2.7, standard library)
src/lib/darkimg.py      PNG/SVG classification and recoloring
src/share/base.css      always active rules (tray button)
src/share/extra.css     hand-written additions to the dark block
src/ui/DarkMode.js      loader started by DSM (loads DarkMode.core.js)
src/ui/DarkMode.core.js mode switch, chart theming, freshness check, tray
src/ui/regen.cgi        freshness check and rebuild (logged-in users)
src/bin/darkmode-regen  rebuild script (start page or browser list -> generator)
tools/dsm-inventory.sh  inventory of the DSM parts the package depends on
tools/screenshots.py    README screenshots (headless Firefox, DSM_USER/DSM_PASS)
tools/sign-spk.py       signs the DSM 6 package (GPG, Synology timestamp)
package/                SPK control files
```

`./build.sh --stage <dir>` only installs the package files into `<dir>`
(used by the SynoCommunity build).

The generator also runs on a PC against a saved DSM start page:

```bash
python3 src/lib/darkgen.py --root <copy of /usr/syno/synoman> --index index.html --out style.css
```

## License

GPL-3.0, see [LICENSE](LICENSE).
