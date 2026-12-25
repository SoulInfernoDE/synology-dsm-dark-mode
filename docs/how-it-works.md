<h1 align="center">How it works</h1>

<p align="center">
  <a href="how-it-works.de.md">Deutsche Fassung</a>
</p>

The technical background of [Dark Mode for DSM](../README.md).

## Generating the theme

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
   background image or colored icon) and only the first two are recolored. An
   image that shows one icon in several states (grey at rest, blue under the
   mouse) keeps its colored states; only the grey one is recolored. If an image
   mixes many icons, each is judged by itself. Photos, screenshots and QR codes
   stay as they are.
   This uses a small PNG/SVG codec in plain Python (`darkimg.py`), because DSM
   has no imaging libraries.
5. **Switch:** all dark rules sit in one `@media (prefers-color-scheme: dark)`
   block. "Automatic" needs no script at all; for "Light"/"Dark"
   `DarkMode.core.js` rewrites the condition of that block at runtime.
6. **Self-healing:** the theme is rebuilt when the package starts (also after
   every DSM update reboot). After each login the desktop script asks
   `regen.cgi` whether the build is current: a stylesheet with a new URL
   (DSM or package update) or a changed file under the same URL (size and
   checksum are recorded in the manifest) starts a rebuild, and the new
   stylesheet is swapped in without reloading the page. Recolored images are
   cached, so a rebuild takes a few seconds. An open desktop that is idle asks
   for nothing, so the disks of the NAS can sleep.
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
9. **Apps with a page of their own** (Drive, Office, Calendar, Contacts) need the
   add-on in `webapps/`. DSM links only the styles of that app there and starts
   no other package. The add-on brings a web server rule, with DSM's own
   mechanism for packages (`web-config` in `conf/resource`): one small file that
   only such pages load is answered with a few lines (`web/standalone.js`)
   followed by the original, fresh on every request. These lines ask DSM to
   start the Dark Mode app on that page, or add its stylesheet on the login page
   of the app. Nothing of DSM or the apps is copied or changed, the desktop and
   its login page do not load these files, and DSM removes the rule when the
   add-on is stopped. DSM 7.4.1 accepts this from any package; DSM 7.1.1
   reserves it for packages signed by Synology. DSM also checks the whole web
   server configuration before it starts such a package, hence the separate one.
   Stylesheets the NAS does not know yet are converted in the browser first.
   Rules for the contents of Office documents are left out: paper stays white.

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

## Charts and package icons

- Charts (ECharts, for example in Resource Monitor; Flotr on DSM 6) are themed
  through their own color options, not with an inverting filter: the colors of
  the data series stay as they are.
- Package icons in Package Center stay as their authors drew them. Icons that
  would largely vanish on the dark background (dark shapes without a light
  outline) get a light plate behind them.

## Progress and log

- While the first build runs, the generator adds the percentage to
  `ui/status.json`, every two seconds at most, and the desktop shows it in DSM's
  own notification. The generator runs with a lower priority (nice 10).
- The log is `/var/packages/<package>/var/regen.log`, on DSM 6 in `etc` instead
  of `var`. The log window of the taskbar menu gets its last lines from
  `regen.cgi`, which answers administrators only.

## Caching pitfalls handled by the package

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
