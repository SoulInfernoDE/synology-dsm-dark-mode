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

SELF="$(readlink -f "$0" 2>/dev/null || echo "$0")"
TARGET="$(dirname "$(dirname "$SELF")")"
[ -x "$TARGET/bin/darkmode-regen" ] || TARGET="/var/packages/DarkMode/target"
# The package name differs between the GitHub and the SynoCommunity package.
PKG="$(basename "$(readlink -f "$TARGET")")"
VAR="/var/packages/${PKG}/var"
MANIFEST="$TARGET/ui/manifest.json"
AUTH_CGI="${DARKMODE_AUTH_CGI:-/usr/syno/synoman/webman/modules/authenticate.cgi}"
GROUP_FILE="${DARKMODE_GROUP_FILE:-/etc/group}"
WEB_ROOT="${DARKMODE_WEB_ROOT:-/usr/syno/synoman}"
MIN_INTERVAL=30

respond() {
  printf 'Status: %s\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\r\n%s' "$1" "$2"
  exit 0
}

[ "$REQUEST_METHOD" = "POST" ] || respond "405 Method Not Allowed" '{"ok":false}'
[ "$HTTP_X_DSM_DARK" = "1" ] || respond "403 Forbidden" '{"ok":false}'

# The token comes from the desktop page and goes into a query string.
token="${HTTP_X_SYNO_TOKEN:-}"
case "$token" in *[!A-Za-z0-9._-]*) respond "403 Forbidden" '{"ok":false}' ;; esac
user="$(REQUEST_METHOD=GET QUERY_STRING="SynoToken=${token}" HTTP_X_SYNO_TOKEN="$token" "$AUTH_CGI" 2>/dev/null | tr -d '\r\n')"
[ -n "$user" ] || respond "403 Forbidden" '{"ok":false}'

is_admin() {
  grep -E '^administrators:' "$GROUP_FILE" 2>/dev/null | cut -d: -f4 | tr ',' '\n' | grep -Fxq -- "$1" && return 0
  id -Gn -- "$1" 2>/dev/null | tr ' ' '\n' | grep -Fxq administrators
}
admin=0
is_admin "$user" && admin=1

len="${CONTENT_LENGTH:-0}"
[ "$len" -le 262144 ] 2>/dev/null || respond "413 Payload Too Large" '{"ok":false}'
mkdir -p "$VAR"

# Prints "rebuild" or "fresh". Remembers new stylesheets in extra-sheets.txt.
# The time of the last rebuild request is checked and set under the same lock,
# so requests that arrive together start one build.
decision="$(head -c "$len" | python3 -I -c '
import fcntl, json, os, re, sys, time
extras, manifest_path, page_list, own, root, admin, stamp, interval = sys.argv[1:9]
try:
    body = json.load(sys.stdin)
except ValueError:
    body = {}
if not isinstance(body, dict) or admin != "1":
    body = {}
ok = re.compile(r"[A-Za-z0-9_./@-]+\.css(\?[A-Za-z0-9=&._-]*)?")

def valid(s):
    return (isinstance(s, str) and len(s) <= 300 and ok.fullmatch(s) and ".." not in s and not s.startswith(own)
            and os.path.isfile(os.path.join(root, s.split("?", 1)[0].lstrip("/"))))

def wanted(key, limit):
    value = body.get(key)
    return [s for s in value[:limit] if valid(s)] if isinstance(value, list) else []

def write(path, lines):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    os.replace(path + ".tmp", path)

# Several users may sign in at the same time. Held until the script ends.
lock = open(extras + ".lock", "w")
fcntl.flock(lock, fcntl.LOCK_EX)
page = wanted("all", 400)
if page:
    write(page_list, page)
new = wanted("sheets", 400)
if new:
    try:
        with open(extras, encoding="utf-8") as f:
            known = [l.strip() for l in f if l.strip()]
    except OSError:
        known = []
    bases = {s.split("?", 1)[0] for s in new}
    known = [k for k in known if k.split("?", 1)[0] not in bases]
    write(extras, (known + new)[-400:])
changed = False
try:
    with open(manifest_path, encoding="utf-8") as f:
        sources = json.load(f).get("sources", {})
except (OSError, ValueError):
    sources = {}
for path, fingerprint in sources.items():
    try:
        st = os.stat(os.path.join(root, path))
        if "%d:%d" % (st.st_size, st.st_mtime_ns) != fingerprint:
            changed = True
            break
    except OSError:
        changed = True
        break
try:
    with open(os.path.join(os.path.dirname(manifest_path), "status.json"), encoding="utf-8") as f:
        state = json.load(f).get("state")
except (OSError, ValueError):
    state = None
rebuild = bool(new) or changed or not sources or state in ("waiting", "failed")
if rebuild:
    try:
        with open(stamp) as f:
            last = int(f.read())
    except (OSError, ValueError):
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
