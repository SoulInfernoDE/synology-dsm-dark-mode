#!/bin/bash
# Build the Dark Mode for DSM packages (noarch SPKs).
#
#   ./build.sh                 -> dist/DarkMode-<version>-noarch.spk (DSM 7)
#                                 dist/DarkMode-<version>-dsm6-noarch.spk (DSM 6.2.4)
#                                 dist/DarkModeWebApps-<version>-noarch.spk
#                                 (apps with a page of their own, webapps/)
#   ./build.sh --stage <dir>   -> only the installed files, into <dir>
#                                 (used by the SynoCommunity spksrc package)
#
# Environment:
#   SIGN_KEY=<id>    sign the DSM 6 package (tools/sign-spk.py; GNUPGHOME holds
#                    the key)
#
# Requirements: bash, tar, gzip, python3 (build time only: syntax checks and
# the placeholder stylesheet).
set -euo pipefail

cd "$(dirname "$0")"
ROOT="$PWD"
PKG="DarkMode"
VERSION="$(tr -d '[:space:]' < VERSION)"
MAINTAINER="${MAINTAINER:-DSM Dark Mode Project}"
MAINTAINER_URL="${MAINTAINER_URL:-https://github.com/SoulInfernoDE/synology-dsm-dark-mode}"
BUILD="$ROOT/build"
STAGE="$BUILD/stage"
OUT="$ROOT/dist"

python3 -I -m py_compile src/lib/darkgen.py src/lib/darkimg.py
python3 -I -c "import json, sys; json.load(open(sys.argv[1]))" src/ui/config
for f in src/bin/darkmode-regen src/ui/regen.cgi package/scripts/* webapps/scripts/* webapps/rules.sh; do sh -n "$f"; done

# --- package files (installed to /var/packages/<package>/target) ---
stage() {
  T="$1"
  mkdir -p "$T"
  cp -a src/bin src/lib src/share src/ui "$T/"
  find "$T" -name '__pycache__' -prune -exec rm -rf {} +
  echo "$VERSION" > "$T/VERSION"
  cp LICENSE "$T/LICENSE"

  # Placeholder until the NAS has generated the real stylesheet: DSM only links
  # style.css into the desktop if it exists when the package is installed.
  {
    echo "/* DSM Dark Mode $VERSION - placeholder, rebuilt on the NAS after start. */"
    cat src/share/base.css
    echo "@media (prefers-color-scheme: dark){}"
  } > "$T/ui/style.css"
  echo '{"generator":0,"signature":"placeholder","generated":0,"hrefs":[],"sheets":[]}' > "$T/ui/manifest.json"
  echo '{"state":"pending","time":0}' > "$T/ui/status.json"

  # Cache busting. DSM versions style.css with the change time of ui/config and
  # DarkMode.js with its own build number; neither changes on package updates by
  # itself. Touching config renews the style.css URL, build.json gives the
  # loader in DarkMode.js a fresh URL for DarkMode.core.js.
  BUILD_ID="${VERSION}-$(date +%s)"
  printf '{"version":"%s","build":"%s"}\n' "$VERSION" "$BUILD_ID" > "$T/ui/build.json"
  touch "$T/ui/config"

  find "$T" -type d -exec chmod 755 {} +
  find "$T" -type f -exec chmod 644 {} +
  chmod 755 "$T/bin/darkmode-regen" "$T/ui/regen.cgi" "$T/lib/darkgen.py"
}

if [ "${1:-}" = "--stage" ]; then
  [ -n "${2:-}" ] || { echo "usage: $0 --stage <dir>" >&2; exit 2; }
  stage "$2"
  echo "staged files in $2"
  exit 0
fi

rm -rf "$BUILD"
mkdir -p "$STAGE/spk" "$OUT"
stage "$STAGE/target"

tar --owner=0 --group=0 --numeric-owner --sort=name -C "$T" -czf "$STAGE/spk/package.tgz" .

# --- SPK control files ---
cp -a package/conf package/scripts "$STAGE/spk/"
chmod 755 "$STAGE"/spk/scripts/*
cp package/PACKAGE_ICON.PNG package/PACKAGE_ICON_256.PNG "$STAGE/spk/"
cp LICENSE "$STAGE/spk/LICENSE"

CHECKSUM="$(md5sum "$STAGE/spk/package.tgz" | cut -d' ' -f1)"

# Package Center descriptions: package/descriptions/<DSM language code>.txt
DESCRIPTIONS="description=\"$(tr -d '\n"' < package/descriptions/enu.txt)\""
for f in package/descriptions/*.txt; do
  code="$(basename "$f" .txt)"
  DESCRIPTIONS+=$'\n'"description_${code}=\"$(tr -d '\n"' < "$f")\""
done
# DSM 7 refuses packages whose os_min_ver is below 7.0, and DSM 6 refuses
# packages that ask for 7.0: the same contents ship as two SPKs that differ
# only in this value.
write_info() {
cat > "$STAGE/spk/INFO" <<INFO
package="$PKG"
version="$VERSION"
os_min_ver="$1"
displayname="Dark Mode for DSM"
$DESCRIPTIONS
maintainer="$MAINTAINER"
maintainer_url="$MAINTAINER_URL"
arch="noarch"
thirdparty="yes"
dsmuidir="ui"
startable="yes"
ctl_stop="yes"
silent_upgrade="yes"
support_center="no"
checksum="$CHECKSUM"
INFO
}

for variant in "-:7.0-40000" "-dsm6-:6.2.4-25556"; do
  write_info "${variant#*:}"
  SPK="$OUT/${PKG}-${VERSION}${variant%%:*}noarch.spk"
  rm -f "$SPK"
  tar --owner=0 --group=0 --numeric-owner -C "$STAGE/spk" -cf "$SPK" \
    INFO package.tgz scripts conf PACKAGE_ICON.PNG PACKAGE_ICON_256.PNG LICENSE
  # DSM 6 checks package signatures (DSM 7 does not use them for third-party
  # packages): sign the DSM 6 package when a key is given.
  if [ -n "${SIGN_KEY:-}" ] && [ "${variant%%:*}" = "-dsm6-" ]; then
    python3 "$ROOT/tools/sign-spk.py" --key "$SIGN_KEY" "$SPK" >/dev/null
  fi
  echo "built $SPK ($(du -h "$SPK" | cut -f1))"
done

# --- Dark Mode for web apps ---
# A package of its own, because it needs web server rules (conf/resource). DSM
# checks the whole web server configuration before it starts such a package:
# if that fails on some NAS, only this package stays off, not the theme. And
# DSM 7.1.1 refuses this resource in packages not signed by Synology, so it
# must never get into the main package. DSM 7.4.1 accepts it.
WEB="DarkModeWebApps"
WEB_VERSION="$(tr -d '[:space:]' < webapps/VERSION)"
W="$BUILD/webapps"
mkdir -p "$W/target/web" "$W/spk"
cp webapps/web/standalone.js "$W/target/web/"
sh webapps/rules.sh "$WEB" dsm > "$W/target/web/dsm.conf"
sh webapps/rules.sh "$WEB" www > "$W/target/web/www.conf"
cp LICENSE "$W/target/LICENSE"
find "$W/target" -type d -exec chmod 755 {} +
find "$W/target" -type f -exec chmod 644 {} +
tar --owner=0 --group=0 --numeric-owner --sort=name -C "$W/target" -czf "$W/spk/package.tgz" .
cp -a webapps/conf webapps/scripts "$W/spk/"
cp package/PACKAGE_ICON.PNG package/PACKAGE_ICON_256.PNG LICENSE "$W/spk/"
{
  printf 'package="%s"\nversion="%s"\nos_min_ver="7.2-64561"\n' "$WEB" "$WEB_VERSION"
  printf 'displayname="Dark Mode for DSM - Web Apps"\n'
  printf 'description="%s"\n' "$(tr -d '\n"' < webapps/descriptions/enu.txt)"
  for f in webapps/descriptions/*.txt; do
    printf 'description_%s="%s"\n' "$(basename "$f" .txt)" "$(tr -d '\n"' < "$f")"
  done
  printf 'maintainer="%s"\nmaintainer_url="%s"\n' "$MAINTAINER" "$MAINTAINER_URL"
  printf 'arch="noarch"\nthirdparty="yes"\nstartable="yes"\nctl_stop="yes"\n'
  printf 'silent_upgrade="yes"\nsupport_center="no"\nstartstop_restart_services="nginx.service"\n'
  printf 'checksum="%s"\n' "$(md5sum "$W/spk/package.tgz" | cut -d' ' -f1)"
} > "$W/spk/INFO"
SPK="$OUT/$WEB-$WEB_VERSION-noarch.spk"
rm -f "$SPK"
tar --owner=0 --group=0 --numeric-owner -C "$W/spk" -cf "$SPK" \
  INFO package.tgz scripts conf PACKAGE_ICON.PNG PACKAGE_ICON_256.PNG LICENSE
echo "built $SPK ($(du -h "$SPK" | cut -f1))"
