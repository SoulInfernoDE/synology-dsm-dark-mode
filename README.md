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

- **The whole desktop:** login page, taskbar, widgets, Control Panel, Package
  Center, File Station, Storage Manager, Resource Monitor with its charts, DSM
  Help and the other built-in apps.
- **Automatic, Light or Dark**, chosen by each user in a menu in the taskbar.
  Automatic follows the dark mode of your operating system.
- **Made to fit your DSM:** the NAS creates the theme from DSM's own styles and
  renews it after updates of DSM and its packages.
- **Adjustable:** a border around windows in a color of your choice, and four
  looks for the grey buttons (DSM 7).
- **Easy on the NAS:** nothing runs in the background, so the disks can sleep.
  The light theme stays exactly as it is.

![Control Panel and widgets in dark mode](docs/screenshots/desktop-en.png)

| Resource Monitor | Appearance menu in the taskbar |
| --- | --- |
| ![Resource Monitor in dark mode](docs/screenshots/resource-monitor-en.png) | ![Appearance menu with Automatic, Light and Dark, the window border and the look of the buttons](docs/screenshots/appearance-menu-en.png) |

## Installation

| Package source | DSM | New versions |
| --- | --- | --- |
| [Releases on GitHub](https://github.com/SoulInfernoDE/synology-dsm-dark-mode/releases/latest) | 7.0 or later, 6.2.4 | first |
| [007revad's package source](https://github.com/007revad/Synology_package_source) | 7.0 or later, 6.2.4 | shortly after GitHub, with updates in Package Center |
| [SynoCommunity](https://synocommunity.com/package/dsm-dark-mode) | 7.2 or later | later, after a review, with updates in Package Center |

- **From GitHub:** download the `.spk` file and install it with **Package Center
  > Manual Install**: `DarkMode-<version>-noarch.spk` for DSM 7,
  `DarkMode-<version>-dsm6-noarch.spk` for DSM 6.2.4.
- **From a package source:** add it under **Package Center > Settings > Package
  Sources**. "Dark Mode for DSM" then appears under **Community**.

GitHub and SynoCommunity offer two packages with the same name, and DSM allows
only one of them at a time. Uninstall the one you have before you switch.

After the installation, reload DSM in the browser. The NAS now creates the theme,
which takes a few minutes on small models; a notification shows the progress, and
DSM then turns dark by itself. The settings are behind the half filled circle in
the taskbar.

<details>
<summary><b>DSM 6.2.4: trust the publisher once</b></summary>

DSM 6 installs only signed packages by default. The package is signed:

1. Download [`signing-key.asc`](docs/signing-key.asc) (also attached to every
   release; fingerprint `0CFD 9BBC 9174 BE77 8098  0AD6 9857 735D F970 DC25`).
2. Import it under **Package Center > Settings > Certificate**.
3. Keep the trust level *Synology Inc. and trusted publishers* under **Package
   Center > Settings > General**.

After a new installation, most of the theme is created when an administrator
signs in for the first time. Until then only a part of the desktop is dark.
</details>

## If something does not work

- **DSM stays light?** Reload the page once and check the menu in the taskbar: it
  tells whether the theme is still being created.
- **Report a problem:** open **Show log** at the bottom of that menu
  (administrators only), click **Copy** and paste the text into a
  [new issue](https://github.com/SoulInfernoDE/synology-dsm-dark-mode/issues/new),
  with a screenshot if you can. The log names your DSM version and model; nothing
  is sent by itself.

Not everything can be dark:

- Apps with a web page of their own need the add-on below. Without it, Synology
  Drive, Office, Calendar, Contacts and the login page of Photos stay light.
- Help articles and the form of Support Center come from Synology's servers. Their
  colors are only inverted, so pictures in them look like negatives.
- "Dark" with a light operating system can show the light theme for a moment
  while the page loads.

## Add-on for web apps

Synology Drive, Office, Calendar and Contacts open in a page of their own, where DSM
loads no other package. The small second package `DarkModeWebApps-<version>-noarch.spk`
makes them dark, too, and with them the login pages of these apps and of Photos and
Chat. It needs Dark Mode for DSM 1.0.15 or later and follows its settings.

- **DSM:** checked with 7.4.1. DSM 7.1.1 does not accept it, 7.2 and 7.3 are untested.
- **Office:** menus and toolbars turn dark, the paper of your documents stays white.
- **Synology Chat and Photos** have a dark theme of their own; in Chat you choose it in
  the settings of the app.
- An app with a port, a domain or a name of its own in the **Login Portal** stays light;
  the default names such as `/drive` work. Pages behind a shared link stay light, too.
- Icons of an app can be missing until an administrator has opened that app once: the
  NAS then creates them.

**Why a second package?** These pages can only be reached with a rule for DSM's web
server, which DSM adds while the add-on runs.

- DSM 7.1.1 refuses packages with such a rule unless Synology signed them. In the main
  package it would block every update there.
- DSM checks the whole web server configuration before it starts such a package. If it
  finds a problem, only the add-on stays off, and the desktop stays dark.
- Without these apps you do not need the rule at all.

## Devices

Users reported that it works on these devices:

| DSM | Devices |
| --- | --- |
| 7.4.1 | DS116, DS118, DS218, DS224+, DS916+, DS920+ |
| 7.3.2 | DS423+ or DS220+ (the report did not say which) |
| 7.1.1 | DS215+, DS415+ |

In Virtual DSM it was also tested with 7.4.1, 7.2.2, 7.1.1 and 6.2.4. Is your
model missing? [Tell us](https://github.com/SoulInfernoDE/synology-dsm-dark-mode/issues/new)
the model and the DSM version, also if everything is fine.

## More

- [How it works](docs/how-it-works.md): how the theme is created and why it
  survives updates
- [Tests](docs/testing.md): what was checked with which version
- [Development](docs/development.md): building the package, files, tests

## License

GPL-3.0, see [LICENSE](LICENSE).
