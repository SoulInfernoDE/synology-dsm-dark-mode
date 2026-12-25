<h1 align="center">Development</h1>

<p align="center">
  <a href="development.de.md">Deutsche Fassung</a>
</p>

Building and changing [Dark Mode for DSM](../README.md). How the theme is made
is described in [How it works](how-it-works.md).

## Building the packages

```bash
./build.sh
```

The results are `dist/DarkMode-<version>-noarch.spk` (DSM 7.0 or later) and
`dist/DarkMode-<version>-dsm6-noarch.spk` (DSM 6.2.4), with the same contents
(and the add-on `dist/DarkModeWebApps-<version>-noarch.spk` from `webapps/`),
for any model. DSM 6 and DSM 7 each refuse the other's package.

DSM 6 installs only signed packages by default. With `SIGN_KEY=<fingerprint>`
(and `GNUPGHOME` pointing to the key), `build.sh` signs the DSM 6 package with
`tools/sign-spk.py`; the signature is timestamped by Synology. An unsigned
package can be installed with the trust level *Any publisher* under **Package
Center > Settings > General**.

## Tests

```bash
bash tests/run.sh
```

They run offline with Python 3 and, for the browser code, Node.js.
`PY="python -E -s"` runs them with Python 2.7, as on DSM 6. On DSM 7 set
`TMPDIR=/volume1/@tmp`, because `/tmp` does not allow programs there. What was
checked on DSM itself is listed in [Tests](testing.md).

## Files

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
