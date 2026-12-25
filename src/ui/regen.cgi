#!/bin/sh
# Freshness check and rebuild request for the dark stylesheet. DarkMode.js
# calls this once per desktop load.
#
# Accepts POST requests from logged-in DSM users that carry the header
# "X-DSM-Dark: 1" (browsers cannot add custom headers to cross-site requests,
# which protects against CSRF). The body holds the stylesheets the browser
# loaded, in load order ("all"), and those the current build does not know
# ("sheets"). Both lists shape the theme of all users, so they are only taken
# from administrators, and only paths of existing .css files are kept. "all" is
# the fallback list when the package cannot fetch DSM's start page. For every
# user a rebuild starts when a source stylesheet changed on disk while DSM kept
# its URL (DSM versions module stylesheets with a build stamp, not the file
# time) and while no build exists yet. The rebuild runs in the background.
#
# "regen.cgi?log" returns the end of the log with the versions of package and
# DSM instead, for the log window of the taskbar menu. Administrators only: the
# log names folders and packages of the NAS.

SELF="$(readlink -f "$0" 2>/dev/null || echo "$0")"
TARGET="$(dirname "$(dirname "$SELF")")"
[ -x "$TARGET/bin/darkmode-regen" ] || TARGET="/var/packages/DarkMode/target"
# The package name differs between the GitHub and the SynoCommunity package.
PKG="$(basename "$(readlink -f "$TARGET")")"
VAR="/var/packages/${PKG}/var"
# DSM 6 has no var folder for packages; it keeps etc across updates as well.
[ -d "$VAR" ] || { [ -d "/var/packages/${PKG}/etc" ] && VAR="/var/packages/${PKG}/etc"; }
MANIFEST="$TARGET/ui/manifest.json"
AUTH_CGI="${DARKMODE_AUTH_CGI:-/usr/syno/synoman/webman/modules/authenticate.cgi}"
GROUP_FILE="${DARKMODE_GROUP_FILE:-/etc/group}"
WEB_ROOT="${DARKMODE_WEB_ROOT:-/usr/syno/synoman}"
MIN_INTERVAL=30

# DSM 6.2 has only Python 2.7, which lacks -I; -E -s keep the environment and
# the user's site packages out as well.
if command -v python3 >/dev/null 2>&1; then
  py() { python3 -I "$@"; }
else
  py() { python -E -s "$@"; }
fi

respond() {
  printf 'Status: %s\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\r\n%s' "$1" "$2"
  exit 0
}

[ "$REQUEST_METHOD" = "POST" ] || respond "405 Method Not Allowed" '{"ok":false}'
[ "$HTTP_X_DSM_DARK" = "1" ] || respond "403 Forbidden" '{"ok":false}'

# The token comes from the desktop page and goes into a query string.
token="${HTTP_X_SYNO_TOKEN:-}"
case "$token" in *[!A-Za-z0-9._-]*) respond "403 Forbidden" '{"ok":false}' ;; esac

# curl config line; the cookie must not show up in the process list.
curl_opt() {
  printf '%s = "%s"\n' "$1" "$(printf '%s' "$2" | tr -d '\r\n' | sed 's/\\/\\\\/g; s/"/\\"/g')"
}

auth_user() {
  if [ -x "$AUTH_CGI" ]; then
    REQUEST_METHOD=GET QUERY_STRING="SynoToken=${token}" HTTP_X_SYNO_TOKEN="$token" "$AUTH_CGI" 2>/dev/null | tr -d '\r\n'
    return 0
  fi
  # DSM 6: authenticate.cgi is for root and group "system" only. Ask DSM's own
  # Web API with the browser's session cookie and token instead; it answers
  # only for a valid session whose token matches.
  [ -n "${HTTP_COOKIE:-}" ] || return 0
  case "${HTTPS:-}" in on|ON|1) scheme=https ;; *) scheme=http ;; esac
  port="${SERVER_PORT:-}"
  case "$port" in ''|*[!0-9]*) port="" ;; esac
  for base in ${port:+$scheme://127.0.0.1:$port} http://127.0.0.1:5000 https://127.0.0.1:5001; do
    name="$({
      curl_opt header "Cookie: ${HTTP_COOKIE}"
      curl_opt header "X-SYNO-TOKEN: ${token}"
      curl_opt data "api=SYNO.Core.NormalUser&method=get&version=1"
    } | ${DARKMODE_CURL:-curl} -sk --max-time 10 -K - "$base/webapi/entry.cgi" 2>/dev/null | py -c '
import json, sys
try:
    r = json.load(sys.stdin)
except ValueError:
    r = {}
name = r.get("data", {}).get("username") if r.get("success") is True else None
if name:
    print(name)
' 2>/dev/null)"
    [ -n "$name" ] && { printf '%s' "$name"; return 0; }
  done
}
user="$(auth_user)"
[ -n "$user" ] || respond "403 Forbidden" '{"ok":false}'

is_admin() {
  grep -E '^administrators:' "$GROUP_FILE" 2>/dev/null | cut -d: -f4 | tr ',' '\n' | grep -Fxq -- "$1" && return 0
  id -Gn -- "$1" 2>/dev/null | tr ' ' '\n' | grep -Fxq administrators
}
admin=0
is_admin "$user" && admin=1

if [ "${QUERY_STRING:-}" = "log" ]; then
  [ "$admin" = 1 ] || respond "403 Forbidden" '{"ok":false}'
  respond "200 OK" "$(py -c '
import io, json, platform, re, sys
log, version, dsm, info, package = sys.argv[1:6]
def read(path):
    try:
        with io.open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except (IOError, OSError):
        return u""
def value(text, key):
    m = re.search(r"^%s=\"([^\"]*)\"" % key, text, re.M)
    return m.group(1) if m else u""
v = read(dsm)
fix = value(v, "smallfixnumber")
print(json.dumps({
    "ok": True, "package": package, "version": read(version).strip(),
    "dsm": value(v, "productversion") + u"-" + value(v, "buildnumber") + (u" Update " + fix if fix not in (u"", u"0") else u""),
    "model": value(read(info), "upnpmodelname"), "arch": platform.machine(),
    "log": u"\n".join(read(log).splitlines()[-60:])[-60000:]}))
' "$VAR/regen.log" "$TARGET/VERSION" "${DARKMODE_DSM_VERSION:-/etc.defaults/VERSION}" \
    "${DARKMODE_DSM_INFO:-/etc.defaults/synoinfo.conf}" "$PKG")"
fi

len="${CONTENT_LENGTH:-0}"
[ "$len" -le 262144 ] 2>/dev/null || respond "413 Payload Too Large" '{"ok":false}'
mkdir -p "$VAR"

# Prints "rebuild" or "fresh". Remembers new stylesheets in extra-sheets.txt.
# The time of the last rebuild request is checked and set under the same lock,
# so requests that arrive together start one build.
decision="$(head -c "$len" | py -c '
import fcntl, hashlib, io, json, os, re, sys, time
extras, manifest_path, page_list, own, root, admin, stamp, interval = sys.argv[1:9]
try:
    body = json.load(sys.stdin)
except ValueError:
    body = {}
if not isinstance(body, dict) or admin != "1":
    body = {}
ok = re.compile(r"[A-Za-z0-9_./@-]+\.css(\?[A-Za-z0-9=&._-]*)?\Z")
text = type(u"")  # str, unicode on Python 2.7 (DSM 6)
replace = getattr(os, "replace", os.rename)

def valid(s):
    return (isinstance(s, (str, text)) and len(s) <= 300 and ok.match(s) and ".." not in s and not s.startswith(own)
            and os.path.isfile(os.path.join(root, s.split("?", 1)[0].lstrip("/"))))

def wanted(key, limit):
    value = body.get(key)
    return [s for s in value[:limit] if valid(s)] if isinstance(value, list) else []

def write(path, lines):
    with io.open(path + ".tmp", "w", encoding="utf-8") as f:
        f.write(u"\n".join(lines) + u"\n")
    replace(path + ".tmp", path)

# Several users may sign in at the same time. Held until the script ends.
lock = open(extras + ".lock", "w")
fcntl.flock(lock, fcntl.LOCK_EX)
page = wanted("all", 400)
if page:
    write(page_list, page)
new = wanted("sheets", 400)
if new:
    try:
        with io.open(extras, encoding="utf-8") as f:
            known = [l.strip() for l in f if l.strip()]
    except (IOError, OSError):
        known = []
    bases = {s.split("?", 1)[0] for s in new}
    known = [k for k in known if k.split("?", 1)[0] not in bases]
    write(extras, (known + new)[-400:])
changed = False
try:
    with io.open(manifest_path, encoding="utf-8") as f:
        sources = json.load(f).get("sources", {})
except (IOError, OSError, ValueError):
    sources = {}
for path, fingerprint in sources.items():
    try:
        with open(os.path.join(root, path), "rb") as f:
            data = f.read()
        if "%d:%s" % (len(data), hashlib.md5(data).hexdigest()) != fingerprint:  # as darkgen.py
            changed = True
            break
    except (IOError, OSError):
        changed = True
        break
try:
    with io.open(os.path.join(os.path.dirname(manifest_path), "status.json"), encoding="utf-8") as f:
        state = json.load(f).get("state")
except (IOError, OSError, ValueError):
    state = None
rebuild = bool(new) or changed or not sources or state in ("waiting", "failed")
if rebuild:
    try:
        with open(stamp) as f:
            last = int(f.read())
    except (IOError, OSError, ValueError):
        last = 0
    now = int(time.time())
    if 0 <= now - last < int(interval):
        rebuild = False
    else:
        write(stamp, [str(now)])
print("rebuild" if rebuild else "fresh")
' "$VAR/extra-sheets.txt" "$MANIFEST" "$VAR/page-sheets.txt" "webman/3rdparty/${PKG}/" "$WEB_ROOT" "$admin" \
  "$VAR/last-request" "$MIN_INTERVAL")"

[ "$decision" = "rebuild" ] || respond "200 OK" '{"ok":true,"started":false}'

if command -v setsid >/dev/null 2>&1; then
  setsid "$TARGET/bin/darkmode-regen" </dev/null >/dev/null 2>&1 &
else
  nohup "$TARGET/bin/darkmode-regen" </dev/null >/dev/null 2>&1 &
fi
respond "200 OK" '{"ok":true,"started":true}'
