#!/bin/bash
# Offline tests of the parts that run on the NAS: DSM port detection, the
# rebuild request handler (regen.cgi, also with many users at once), the border
# rules of the generator, broken stylesheets, the window border, the Flotr
# charts of DSM 6 and the image codec. Requirements: bash, python3; dash, busybox and node optional.
# PY="python -E -s" runs the Python parts with Python 2.7, as on DSM 6.
set -u
cd "$(dirname "$0")/.." || exit 1
ROOT="$PWD"
PY="${PY:-python3 -I}"
W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT
PASS=0
FAIL=0

t() {
  if [ "$2" = "$3" ]; then
    PASS=$((PASS + 1))
    echo "ok   $1"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL %s\n     got  [%s]\n     want [%s]\n' "$1" "$2" "$3"
  fi
}

cd "$W" || exit 1

echo "== DSM ports"
sed -n '/^# DSM 6.2 has only Python 2.7/,/^fi/p; /^DSM_JSON=/,/^}/p' "$ROOT/src/bin/darkmode-regen" >ports.sh
printf '[dms]\ntitle="HTTP"\ndst.ports="5070/tcp"\n[dms_https]\ndst.ports="5071/tcp"\n[http]\ndst.ports="80/tcp"\n' >sc
sed 's/dms/dsm/' sc >sc-fixed
printf '{"port":5080,"https":{"hsts":false},"ssl":{"port":5081}}' >json
printf '{"broken' >json-broken
printf '{"port":"5;rm","ssl":{}}' >json-odd
printf 'admin_port="5090"\nsecure_admin_port="5091"\n' >info
for sh in "bash --posix" dash "busybox sh"; do
  command -v "${sh%% *}" >/dev/null || continue
  ports() { DARKMODE_DSM_JSON=$1 DARKMODE_DSM_SC=$2 DARKMODE_SYNOINFO=$3 $sh -c '. ./ports.sh; echo $(dsm_ports http) / $(dsm_ports https)'; }
  t "$sh: DSM.json on one line" "$(ports json none none)" "5080 5000 / 5081 5001"
  t "$sh: synow3.sc" "$(ports none sc none)" "5070 5000 / 5071 5001"
  t "$sh: synow3.sc with the section name corrected" "$(ports none sc-fixed none)" "5070 5000 / 5071 5001"
  t "$sh: synoinfo.conf" "$(ports none none info)" "5090 5000 / 5091 5001"
  t "$sh: nothing found" "$(ports none none none)" "5000 / 5001"
  t "$sh: all sources" "$(ports json sc info)" "5080 5070 5090 5000 / 5081 5071 5091 5001"
  t "$sh: broken DSM.json" "$(ports json-broken sc none)" "5070 5000 / 5071 5001"
  t "$sh: odd values" "$(ports json-odd none none)" "5000 / 5001"
done

echo "== regen.cgi"
mkdir -p DarkMode/bin DarkMode/ui var root/webman
printf '#!/bin/sh\necho run >>%s/runs\n' "$W" >DarkMode/bin/darkmode-regen
# shellcheck disable=SC2016
printf '#!/bin/sh\necho "$QUERY_STRING" >>%s/queries\n[ "$HTTP_COOKIE" = "id=none" ] && exit 0\nprintf "%%s\\n" "${HTTP_COOKIE#id=}"\n' "$W" >auth.cgi
printf 'administrators:x:101:admin,root,%s\nusers:x:100:bob\n' "$(seq -s, -f 'adm%g' 20)" >group
for i in $(seq 420); do : >"root/webman/m$i.css"; done
for i in $(seq 20); do : >"root/webman/p$i.css"; done
: >root/webman/real.css
: >root/webman/a.css
sed "s|^VAR=.*|VAR=$W/var|" "$ROOT/src/ui/regen.cgi" >DarkMode/ui/regen.cgi
chmod 755 auth.cgi DarkMode/bin/darkmode-regen DarkMode/ui/regen.cgi
export DARKMODE_AUTH_CGI="$W/auth.cgi" DARKMODE_GROUP_FILE="$W/group" DARKMODE_WEB_ROOT="$W/root"

lines() { cat "$1" 2>/dev/null | wc -l; }
# Builds start in the background: wait for those of the last test, or their
# lines land in "runs" of the next one.
settle() {
  n=0
  while [ "$(lines runs)" -lt "$(lines expected)" ] && [ "$n" -lt 50 ]; do sleep 0.1; n=$((n + 1)); done
}
reset() {
  settle
  rm -f var/* runs expected queries
  $PY -c '
import hashlib, json
data = open("root/webman/real.css", "rb").read()
json.dump({"signature": "x", "sources": {"webman/real.css": "%d:%s" % (len(data), hashlib.md5(data).hexdigest())}},
          open("DarkMode/ui/manifest.json", "w"))'
  echo '{"state":"ok"}' >DarkMode/ui/status.json
}
call() {
  printf '%s' "$2" | REQUEST_METHOD=${M-POST} HTTP_X_DSM_DARK=${X-1} HTTP_COOKIE="id=$1" \
    HTTP_X_SYNO_TOKEN="${T-tok}" CONTENT_LENGTH=${L-${#2}} DarkMode/ui/regen.cgi | tr -d '\r' \
    | awk 'NR == 1 { s = $2 } END { print s, $0; if ($0 ~ /"started":true/) print "x" >>"expected" }'
}
fresh='200 {"ok":true,"started":false}'
started='200 {"ok":true,"started":true}'
denied='403 {"ok":false}'

reset
t "user: lists are ignored" "$(call bob '{"sheets":["webman/a.css"],"all":["webman/a.css"]}')" "$fresh"
t "user: no list is written" "$(ls var/*-sheets.txt 2>/dev/null)" ""
reset
t "admin: lists are accepted" "$(call admin '{"sheets":["webman/a.css?v=1"],"all":["webman/a.css"]}')" "$started"
t "admin: lists are stored" "$(cat var/page-sheets.txt var/extra-sheets.txt | tr '\n' ' ')" "webman/a.css webman/a.css?v=1 "
for body in '{"sheets":["webman/none.css"]}' '{"sheets":["webman/a.css\n"]}' '{"sheets":["webman/../webman/a.css"]}' \
  '{"sheets":["/etc/passwd"]}' '{"sheets":"x","all":{"a":1}}' '{' '[1]' ''; do
  reset
  t "admin: refused content $body" "$(call admin "$body")" "$fresh"
done
reset
echo x >>root/webman/real.css
t "user: a changed stylesheet starts a build" "$(call bob '{}')" "$started"
t "user: not again within 30 seconds" "$(call bob '{}')" "$fresh"
reset
touch -d "2030-01-01 00:00" root/webman/real.css
t "same content with a new time (DSM 6 links some stylesheets anew at sign-in)" "$(call bob '{}')" "$fresh"
for state in waiting failed; do
  reset
  echo "{\"state\":\"$state\"}" >DarkMode/ui/status.json
  t "user: state $state starts a build" "$(call bob '{}')" "$started"
done
reset
rm DarkMode/ui/manifest.json
t "user: no build yet starts a build" "$(call bob '{}')" "$started"
reset
t "anonymous request" "$(call none '{}')" "$denied"
t "missing header" "$(X='' call admin '{}')" "$denied"
t "GET" "$(M=GET call admin '{}')" '405 {"ok":false}'
t "malformed token" "$(T='a&user=admin' call admin '{}')" "$denied"
t "malformed token never reaches DSM" "$(grep -c 'user=admin' queries)" 0
t "empty token (CSRF protection off)" "$(T='' call admin '{}')" "$fresh"
t "body too large" "$(L=999999 call admin '{}')" '413 {"ok":false}'
t "odd length" "$(L=abc call admin '{}')" '413 {"ok":false}'
for name in adm 'adm.' -e 'admin,root'; do
  reset
  t "not an administrator: $name" "$(call "$name" '{"sheets":["webman/a.css"]}')" "$fresh"
done
for round in $(seq "${ROUNDS:-5}"); do
  reset
  for i in $(seq 20); do
    call "adm$i" "{\"sheets\":[\"webman/m$i.css\"],\"all\":[\"webman/p$i.css\"]}" >/dev/null 2>>var/err &
  done
  wait
  sleep 0.3
  settle
  t "20 administrators at once ($round): entries, page list, builds, errors" \
    "$(grep -c m var/extra-sheets.txt) $(wc -l <var/page-sheets.txt) $(wc -l <runs) $(wc -c <var/err)" "20 1 1 0"
done

reset
echo garbage >var/last-request
echo '{"state":"failed"}' >DarkMode/ui/status.json
t "unreadable time of the last request" "$(call bob '{}')" "$started"
reset
echo $(($(date +%s) + 86400)) >var/last-request
echo '{"state":"failed"}' >DarkMode/ui/status.json
t "last request in the future (clock was set back)" "$(call bob '{}')" "$started"

echo "== Log for the log window"
reset
echo 1.2.3 >DarkMode/VERSION
printf 'productversion="7.1.1"\nbuildnumber="42962"\nsmallfixnumber="10"\n' >dsmver
printf 'upnpmodelname="DS415+"\n' >dsminfo
{ seq 300; printf 'a "quoted" \\ line \303\274 \377\n'; } >var/regen.log
log() { QUERY_STRING=log DARKMODE_DSM_VERSION="$W/dsmver" DARKMODE_DSM_INFO="$W/dsminfo" call "$1" ''; }
t "user: no log" "$(log bob)" "$denied"
t "anonymous: no log" "$(log none)" "$denied"
t "log request without the header" "$(X='' log admin)" "$denied"
log admin | sed 's/^200 //' >log.json
t "admin: versions and the last 60 lines" "$($PY -c '
import io, json
r = json.load(io.open("log.json", encoding="utf-8")); l = r["log"].split("\n")
print(r["ok"], r["package"], r["version"], r["dsm"], r["model"], bool(r["arch"]), len(l), l[0], l[-1] == u"a \"quoted\" \\ line \u00fc \ufffd")' | tr -d "(),'" | sed "s/u\([A-Z0-9]\)/\1/g")" "True DarkMode 1.2.3 7.1.1-42962 Update 10 DS415+ True 60 242 True"
rm var/regen.log
t "admin: no log yet" "$(log admin | grep -c '"log": ""')" "1"
t "log request starts no build" "$(ls runs 2>/dev/null)" ""

echo "== regen.cgi on DSM 6 (sign-in through DSM's Web API)"
# authenticate.cgi cannot run as the package user there. The stand-in for curl
# reads its options from stdin, like curl -K -, answers like DSM and notes its
# command line.
cat >curl6 <<'SH'
#!/bin/sh
echo "$*" >>args6
conf="$(cat)"
case "$conf" in *'Cookie: id=adm1"'*'X-SYNO-TOKEN: tok"'*'api=SYNO.Core.NormalUser'*)
  printf '{"data":{"username":"adm1"},"success":true}' ;;
*) printf '{"error":{"code":119},"success":false}' ;; esac
SH
chmod 755 curl6
dsm6() { DARKMODE_AUTH_CGI="$W/none.cgi" DARKMODE_CURL="$W/curl6" call "$@"; }
reset
t "DSM 6: valid session" "$(dsm6 adm1 '{"sheets":["webman/a.css"]}') $(grep -c a.css var/extra-sheets.txt)" "$started 1"
reset
t "DSM 6: wrong token" "$(T=bad dsm6 adm1 '{}')" '403 {"ok":false}'
t "DSM 6: other session" "$(dsm6 adm2 '{}')" '403 {"ok":false}'
t "DSM 6: cookie and token not on the command line" "$(grep -c -e 'id=' -e tok args6)" "0"

echo "== Build lock"
mkdir -p P/bin P/ui P/lib P/share v
cp "$ROOT/src/bin/darkmode-regen" P/bin/
printf 'import time\nopen("%s/builds", "a").write("x\\n")\ntime.sleep(3)\n' "$W" >P/lib/darkgen.py
# curl fails at once: the list of the browser is used.
mkdir -p nocurl
printf '#!/bin/sh\nexit 7\n' >nocurl/curl
chmod 755 nocurl/curl
dead="$(sh -c 'echo $$')"
for start in none dead empty; do
  for round in $(seq "${ROUNDS:-5}"); do
    rm -rf v builds
    mkdir v
    touch v/enabled
    echo webman/a.css >v/page-sheets.txt
    [ "$start" = none ] || mkdir v/regen.lock
    [ "$start" = dead ] && echo "$dead" >v/regen.lock/pid
    for _ in $(seq 10); do
      PATH="$W/nocurl:$PATH" SYNOPKG_PKGDEST="$W/P" SYNOPKG_PKGVAR="$W/v" SYNOPKG_PKGNAME=P sh P/bin/darkmode-regen >/dev/null 2>&1 &
    done
    wait
    t "10 runs at once, lock before: $start ($round): builds, locks left" "$(wc -l <builds) $(ls v | grep -c lock)" "1 0"
  done
done
t "build state names the log file" "$(sed 's/"time":[0-9]*/"time":T/' P/ui/status.json)" "{\"state\":\"ok\",\"time\":T,\"log\":\"$W/v/regen.log\"}"
rm -rf v builds
mkdir v
echo webman/a.css >v/page-sheets.txt
echo off >P/ui/style.css
echo off >P/ui/status.json
PATH="$W/nocurl:$PATH" SYNOPKG_PKGDEST="$W/P" SYNOPKG_PKGVAR="$W/v" SYNOPKG_PKGNAME=P sh P/bin/darkmode-regen >/dev/null 2>&1
t "package stopped before the build: no build, theme stays off" "$(ls builds 2>/dev/null)$(cat P/ui/style.css P/ui/status.json | tr '\n' ' ')$(ls v | grep -c lock)" "off off 0"

echo "== Borders"
mkdir -p gen/scripts
cat >gen/scripts/t.css <<'CSS'
.win .head{--win-border__head: 1px solid rgba(198, 212, 224, 0.5);border-bottom:var(--win-border__head)}
.win.widget .head{border:none;background:none}
.win.eula .head{--win-border__head: none}
.btn{--btn-border-width: 1px;--btn-border-color: rgba(198, 212, 224, 0);border:var(--btn-border-width) solid var(--btn-border-color)}
.btn.plain{border:0}
.picker{--color-picker-border: 1px dashed #c6d4e0;border:var(--color-picker-border)}
.line{border:1px solid #c6d4e0}
.late{border:var(--elsewhere-border) !important}
.tri{border-left:var(--size) solid rgba(0,0,0,0)}
.rnd{--x-border-radius: var(--r)}
CSS
echo scripts/t.css >gen/list
$PY -B "${DARKGEN:-$ROOT/src/lib/darkgen.py}" --root gen --list gen/list --out gen/out.css --extra "$ROOT/src/share/extra.css" --quiet
rule() { grep -F "$1:not(#dsmdark){" gen/out.css | sed 's/^[^{]*{//; s/}$//' | tr -d '\n'; }
# Width or style in the dark rules would bring back borders that DSM removes.
t "no border width or style in the dark rules" "$(sed '/hand-written/,$d' gen/out.css | grep -oE '[{;](border|outline)(-(top|right|bottom|left))?:[^;}]*|border-(width|style)' | tr '\n' ' ')" ""
t "border from a variable" "$(rule '.win .head')" "--win-border__head:1px solid rgba(59,69,78,0.5);--win-border__head--dsmdark-color:rgba(59,69,78,0.5);border-bottom-color:var(--win-border__head--dsmdark-color, #3b454e)"
t "border removed" "$(rule '.win.widget .head')" "border-color:currentcolor;background-color:transparent;background-image:none"
t "variable turned off" "$(rule '.win.eula .head')" "--win-border__head:none;--win-border__head--dsmdark-color:currentcolor"
t "width and color from variables" "$(rule .btn)" "--btn-border-color:var(--dsm-dark-button-border-rest,rgba(198,212,224,0));border-color:var(--btn-border-color)"
t "variable named after a color picker" "$(rule .picker)" "--color-picker-border:1px dashed #3b454e;--color-picker-border--dsmdark-color:#3b454e;border-color:var(--color-picker-border--dsmdark-color, #3b454e)"
t "plain border" "$(rule .line)" "border-color:#3b454e"
t "unknown variable, important" "$(rule .late)" "border-color:var(--elsewhere-border--dsmdark-color, #3b454e) !important"
t "literal color" "$(rule .tri)" "border-left-color:rgba(0,0,0,0)"
t "radius is no border" "$(rule .rnd)" ""
t "white loading mask" "$(grep -c 'v-spin-wrapper-masking' gen/out.css)" "2"
if command -v node >/dev/null; then
  cat >borders.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const part = (from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const code = part("const BORDER_LONGHANDS", "const PSEUDO_ELEMENT") + part("function customRole", "// Light values")
  + part("function tokens", "function splitTop");
const { borderColor, borderVariable } = new Function(code + "return { borderColor, borderVariable };")();
console.log([borderColor("var(--a-border__b)"), borderColor("var(--w) solid var(--c)"), borderColor("1px solid #c6d4e0"),
  borderColor("var(--s) solid rgba(0, 0, 0, 0)"), borderColor("1px solid var(--c, rgba(1, 2, 3, .5))"), borderColor("var(--w) solid"),
  borderVariable("--color-picker-border", "1px solid #fff"), borderVariable("--x-border-radius", "var(--r)"),
  borderVariable("--x-border", "none"), borderVariable("--x-border", "var(--y)")].join(" | "));
JS
  t "the same rules in the browser" "$(node borders.js "$ROOT/src/ui/DarkMode.core.js")" "var(--a-border__b--dsmdark-color, #c6d4e0) | var(--c) | #c6d4e0 | rgba(0, 0, 0, 0) | var(--c, rgba(1, 2, 3, .5)) | currentcolor | #fff |  | currentcolor | var(--y--dsmdark-color, var(--y))"
fi

echo "== Files the generator may read"
cat >paths.py <<'PY'
from __future__ import print_function
import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import darkgen
real = os.path.realpath
os.path.isfile = lambda p: True
for target in ("/usr/syno/synoman/scripts/a.css", "/volume1/@appstore/Pkg/ui/a.css", "/volumeUSB1/@appstore/Pkg/ui/a.css",
               "/usr/local/packages/@appstore/Pkg/ui/a.css", "/usr/syno/synoman-other/a.css", "/etc/shadow",
               "/volume1/homes/bob/a.css", "/volume1/share/@appstore/Pkg/a.css", "/volume1/@appstore/a.css",
               "/var/packages/Pkg/etc/a.css"):
    os.path.realpath = lambda p, t=target: "/usr/syno/synoman" if p == "/usr/syno/synoman" else t
    print("yes" if darkgen.resolve("/usr/syno/synoman", "x.css") else "no", end=" ")
os.path.realpath = real
PY
t "web root and installed packages only" "$($PY paths.py "${DARKIMG_DIR:-$ROOT/src/lib}")" "yes yes yes yes no no no no no no "

echo "== Broken stylesheets of other packages"
# Each one is followed by a good stylesheet and the hand-written rules, which
# must stay rules of the dark block (checked with a separate small parser).
cat >broken.py <<'PY'
from __future__ import print_function
import os, subprocess, sys
gen, extra = sys.argv[1:]
FLAGS = ["-I"] if sys.version_info[0] >= 3 else ["-E", "-s"]
if not os.path.isdir("brk/s"):
    os.makedirs("brk/s")

def generate(*more):
    p = subprocess.Popen([sys.executable] + FLAGS + ["-B", gen, "--root", "brk", "--list", "brk/list", "--out", "brk/out.css", "--quiet"] + list(more),
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    err = p.communicate()[1]
    return p.returncode, err
open("brk/s/good.css", "w").write(".good{color:#333}")
open("brk/list", "w").write("s/bad.css\ns/good.css\n")
BAD = {
    "open url": ".a{background:#fff url(x.png;color:#333}", "open parenthesis": ".a{color:rgba(1,2,3;background:#fff}",
    "open bracket": ".a[b{color:#333}", "backslash": ".a{color:#333\\}", "open variable": ".a{--x:#fff url(;color:#333}",
    "open quote": '.a{--x:"#fff;color:#333}', "end in a shadow": ".a{box-shadow:0 0 1px rgba(0,0,0,.5", "no closing brace": ".a{color:#333",
    "no closing media": "@media screen{.a{color:#333}", "extra brace": ".a{color:#333}}", "open comment": ".a{color:#333}/* x",
    "open selector": ".a:is(.b{color:#333}", "quote in url": ".a{background:#fff url(it's.png)}", "line break in string": '.a{--x:"#fff\n";color:#333}',
    "media with parenthesis": "@media (min-width:1px{.a{color:#333}}", "keyframes": "@keyframes k{from{color:rgba(1,2,3}to{color:#fff}}",
    "extra parenthesis": ".a{color:rgba(1,2,3,.5));background:#fff}",
}
GOOD = {
    "string": '.a{--x:"}";color:#333}', "escape": ".a\\}b{color:#333}", "data url": ".a{background:#fff url(data:image/png;base64,AA==)}",
    "SecureSignIn": r'.a{background-image:url("assets/a.png?v=syno_md5(\"~@/b.png\")");color:#333}',
    "single quotes": r".a{background:#fff url('a.png?v=(\'b\')')}", "quoted parenthesis": '.a{background:#fff url("a(1).png")}',
    "media": "@media (min-width:1px){.a{color:#333}}", "attribute": '.a[b="]{"]{color:#333}', "escaped quote": '.a{--x:"\\"#fff";color:#333}',
}

def top_rules(css):
    """Preludes of the rules of the dark block, read the way a browser does."""
    i, stack, start, found = css.index("@media (prefers-color-scheme"), [], 0, []
    while i < len(css):
        c = css[i]
        if css.startswith("/*", i):
            end = css.find("*/", i + 2)
            i = len(css) if end < 0 else end + 2
            continue
        if c in "\"'":
            i += 1
            while i < len(css) and css[i] not in (c, "\n"):
                i += 2 if css[i] == "\\" else 1
        elif c == "\\":
            i += 1
        elif c == "(" and css[i - 3:i].lower() == "url" and css[i + 1:].lstrip()[:1] not in ('"', "'"):
            end = css.find(")", i)
            i = len(css) if end < 0 else end
        elif c in "{([":
            if c == "{" and len(stack) == 1:
                found.append(css[start:i].strip())
            stack.append({"{": "}", "(": ")", "[": "]"}[c])
        elif stack and c == stack[-1]:
            stack.pop()
        if c in "{};":
            start = i + 1
        i += 1
    return " | ".join(found)

for kind, cases in (("bad", BAD), ("good", GOOD)):
    failed = []
    for name, css in cases.items():
        open("brk/s/bad.css", "w").write(css)
        code, err = generate("--extra", extra)
        rules = top_rules(open("brk/out.css").read()) if code == 0 else err
        if ".good:not(#dsmdark)" not in rules or ".x-window:not(.x-window-maximized)" not in rules or "v-spin-wrapper-masking" not in rules:
            failed.append(name)
        elif kind == "good" and (err or ":not(#dsmdark){" not in open("brk/out.css").read().split("/* s/good.css")[0]):
            failed.append(name + " lost")
    print(kind, len(cases), "failed:", ", ".join(failed) or "none")
open("brk/s/bad.css", "w").write(GOOD["SecureSignIn"])
generate()
print([l for l in open("brk/out.css").read().splitlines() if l.startswith(".a:")])
PY
t "hand-written rules survive" "$($PY broken.py "${DARKGEN:-$ROOT/src/lib/darkgen.py}" "$ROOT/src/share/extra.css" | tr '\n' ';')" "bad 17 failed: none;good 9 failed: none;['.a:not(#dsmdark){background-image:url(\"../../../s/assets/a.png\");color:#d5d5d5}'];"

echo "== Window border"
dark_only() { sed '/^@media/,$!d' "$1" | grep -c 'data-dsm-window-border'; }
t "border rules inside the dark block only" "$(dark_only gen/out.css) $(grep -c 'data-dsm-window-border' gen/out.css) $(grep -c 'data-dsm-window-border' "$ROOT/src/share/base.css")" "3 3 0"
# DSM only hands texts to the desktop that are listed in preloadTexts.
t "texts in the catalogs and preloaded" "$(for k in enable color; do
  for f in enu ger; do sed -n '/^\[border\]/,/^\[/p' "$ROOT/src/ui/texts/$f/strings" | grep -c "^$k="; done
  grep -c "\"border:$k\"" "$ROOT/src/ui/config"
done | tr '\n' ' ')" "1 1 1 1 1 1 "
if command -v node >/dev/null; then
  cat >window.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const from = src.indexOf("SYNO.SDS.DarkMode.WindowBorder = (function");
const code = src.slice(from, src.indexOf("// ------", from));
function page(stored) {
  const style = {}, attrs = new Set(), saved = [];
  const SYNO = { SDS: { DarkMode: { APP: "app" }, UserSettings: {
    getProperty: (app, key) => stored[key],
    setProperty: (app, key, value) => { stored[key] = value; saved.push(key + "=" + value); }
  } } };
  const document = { documentElement: { style: { setProperty: (k, v) => { style[k] = v; } },
    toggleAttribute: (k, on) => { on ? attrs.add(k) : attrs.delete(k); } } };
  new Function("SYNO", "document", code)(SYNO, document);
  const border = SYNO.SDS.DarkMode.WindowBorder;
  border.init();
  const look = () => (attrs.size ? "on" : "off") + " " + style["--dsm-dark-window-border"];
  return { border, look, saved };
}
const out = [page({}).look(), page({ windowBorder: "on", windowBorderColor: "#AABBCC" }).look()];
for (const bad of ["red", "#fff", "#12345g", "#123456;}", "url(x)", 5, null, {}]) out.push(page({ windowBorderColor: bad }).look());
const p = page({});
p.border.setEnabled(true);
p.border.setColor("#112233", false);
out.push(p.look(), p.saved.join(","));
p.border.setColor("#112233", true);
p.border.setEnabled(false);
out.push(p.look(), p.saved.join(","));
console.log(out.join(" | "));
JS
  d="off #6f7f8f"
  t "choice, color check, saving" "$(node window.js "$ROOT/src/ui/DarkMode.core.js")" "$d | on #aabbcc | $d | $d | $d | $d | $d | $d | $d | $d | on #112233 | windowBorder=on | off #112233 | windowBorder=on,windowBorderColor=#112233,windowBorder=off"
fi

echo "== Buttons"
mkdir -p btn/scripts
cat >btn/scripts/b.css <<'CSS'
.a-button{border:solid 1px rgba(198,212,224,0);background-color:rgba(198,212,224,0.4)}
.a-button:hover,.x .b-btn{border-color:rgba(124,138,152,0.4);background:rgba(198,212,224,0.6)}
.blue-btn{background-color:#057feb;border-color:rgba(198,212,224,0.7)}
.blue-btn .split{background-color:rgba(255,255,255,0.4)}
.a-button-menu .sep,.c-btn .line{background-color:rgba(198,212,224,0.4)}
.mix-btn,.mix{background-color:rgba(198,212,224,0.4)}
.v{--v-button-grey-bkg-color--normal: rgba(198, 212, 224, 0.4);--v-button-grey-bkg-color__split--normal: rgba(198, 212, 224, 0.9);--v-button-grey-border-color--hover: rgba(124, 138, 152, 0.4);--v-button-border-action-bkg-color__split--normal: rgba(198, 212, 224, 0.9)}
CSS
echo scripts/b.css >btn/list
$PY -B "${DARKGEN:-$ROOT/src/lib/darkgen.py}" --root btn --list btn/list --out btn/out.css --quiet
veil() { echo "rgba(198,212,224,calc(var(--dsm-dark-button,0.12)*$1))"; }
fill() { echo "var(--dsm-dark-button-fill,$(veil "$1"))"; }
rest="var(--dsm-dark-button-border-rest,rgba(198,212,224,0))"
hover() { echo "var(--dsm-dark-button-border,$(veil "$1"))"; }
brule() { sed 's/:not(#dsmdark)//g' btn/out.css | grep -F "$1{" | head -1 | sed 's/^[^{]*{//; s/}$//'; }
t "button at rest" "$(brule .a-button)" "border-color:$rest;background-color:$(fill 1)"
t "button under the mouse" "$(brule '.a-button:hover,.x .b-btn')" "border-color:$(hover 2.5);background-color:$(fill 1.5);background-image:none"
t "colored and outlined buttons, separators, mixed rules stay" "$(for s in .blue-btn '.blue-btn .split' '.a-button-menu .sep,.c-btn .line' .mix-btn,.mix; do brule "$s"; done >btn/stay; grep -c color btn/stay; grep -c dsm-dark-button btn/stay)" "4
0"
t "button variables" "$(brule .v)" "--v-button-grey-bkg-color--normal:$(fill 1);--v-button-grey-bkg-color__split--normal:var(--dsm-dark-button-split,$(veil 2.25));--v-button-grey-border-color--hover:$(hover 2.5);--v-button-border-action-bkg-color__split--normal:rgba(40,47,52,0.9)"
t "button texts in the catalogs and preloaded" "$(for k in desc subtle normal strong blue border always sync color; do
  for f in enu ger; do sed -n '/^\[buttons\]/,/^\[/p' "$ROOT/src/ui/texts/$f/strings" | grep -c "^$k="; done
  grep -c "\"buttons:$k\"" "$ROOT/src/ui/config"
done | tr -d '\n')" "111111111111111111111111111"
if command -v node >/dev/null; then
  cat >buttons.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const part = (a, b) => { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i)); };
const SYNO = { SDS: { DarkMode: { APP: "app" } } };
new Function("SYNO", part("SYNO.SDS.DarkMode.Palette = (function", "// ------"))(SYNO);
const P = SYNO.SDS.DarkMode.Palette;
const out = [P.button("rgba(198, 212, 224, 0.4)", "bg"), P.button("rgba(124, 138, 152, 0.4)", "border"),
  P.button("rgba(198,212,224,0.7)", "border"), P.button("rgba(255,255,255,0.4)", "bg"), P.button("#c6d4e0", "bg"), P.button("rgba(198,212,224,0)", "border")];
function page(stored) {
  const style = {}, saved = [];
  let attr = null;
  SYNO.SDS.UserSettings = { getProperty: (a, k) => stored[k], setProperty: (a, k, v) => { saved.push(k + "=" + v); } };
  const document = { documentElement: { toggleAttribute: (k, on) => { attr = on; }, style: { setProperty: (k, v) => { style[k] = v; }, removeProperty: k => { delete style[k]; } } } };
  new Function("SYNO", "document", part("SYNO.SDS.DarkMode.Buttons = (function", "// ------"))(SYNO, document);
  const b = SYNO.SDS.DarkMode.Buttons;
  b.init();
  return { b, saved, look: () => b.getLevel() + ":" + (style["--dsm-dark-button"] || "default") + (attr ? style["--dsm-dark-button-fill"] : "") };
}
for (const v of [undefined, "strong", "x;}", null]) out.push(page({ buttons: v }).look());
const p = page({});
p.b.setLevel("blue"); out.push(p.look()); p.b.setLevel("subtle"); out.push(p.look()); p.b.setLevel("normal"); out.push(p.look(), p.saved.join(","));
console.log(out.join(" | "));
JS
  cat >bborder.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const part = a => { const i = src.indexOf(a); return src.slice(i, src.indexOf("// ------", i)); };
function page(stored) {
  const style = {}, saved = [];
  const SYNO = { SDS: { DarkMode: { APP: "app" }, UserSettings: { getProperty: (a, k) => stored[k],
    setProperty: (a, k, v) => { stored[k] = v; saved.push(k + "=" + v); } } } };
  const document = { documentElement: { toggleAttribute() {}, style: { setProperty: (k, v) => { style[k] = v; }, removeProperty: k => { delete style[k]; } } } };
  for (const name of ["WindowBorder", "Buttons", "ButtonBorder"]) new Function("SYNO", "document", part("SYNO.SDS.DarkMode." + name + " = (function"))(SYNO, document);
  const D = SYNO.SDS.DarkMode;
  D.WindowBorder.init(); D.Buttons.init(); D.ButtonBorder.init();
  return { win: D.WindowBorder, lv: D.Buttons, b: D.ButtonBorder, saved, look: () => (style["--dsm-dark-button-border-rest"] || "") + ">" + (style["--dsm-dark-button-border"] || "grey") + "/" + D.ButtonBorder.getColor() };
}
const out = [page({}).look(), page({ buttonBorderColor: "red;}" }).look(), page({ buttonBorderSync: "on" }).look()];
const p = page({ windowBorderColor: "#000000" });
p.b.setSynced(true); out.push(p.look());
p.win.setColor("#ffffff", false); out.push(p.look());
p.b.setSynced(false); out.push(p.look());
p.b.setColor("#0000FF", false); p.win.setColor("#112233", false); out.push(p.look(), p.saved.join(","));
p.b.setColor("#0000ff", true); p.b.setSynced(true); out.push(p.look()); p.b.setSynced(false); out.push(p.look(), p.saved.join(","));
const q = page({ buttons: "blue" });
out.push(q.look()); q.b.setAlways(true); out.push(q.look()); q.lv.setLevel("strong"); out.push(q.look());
q.b.setColor("#0000ff", true); out.push(q.look()); q.b.setAlways(false); out.push(q.look(), q.saved.join(","));
console.log(out.join(" | "));
JS
  t "frame: at rest, grey, blue, own color or the one of the window border" "$(node bborder.js "$ROOT/src/ui/DarkMode.core.js")" ">grey/#656b70 | >grey/#656b70 | >#6f7f8f/#6f7f8f | >#000000/#000000 | >#ffffff/#ffffff | >grey/#656b70 | >#0000ff/#0000ff | buttonBorderSync=on,buttonBorderSync=off | >#112233/#112233 | >#0000ff/#0000ff | buttonBorderSync=on,buttonBorderSync=off,buttonBorderColor=#0000ff,buttonBorderSync=on,buttonBorderSync=off | >#005299/#005299 | #005299>#005299/#005299 | #71787e>#aaaeb2/#71787e | #0000ff>#6666ff/#0000ff | >#0000ff/#0000ff | buttonBorderAlways=on,buttons=strong,buttonBorderColor=#0000ff,buttonBorderAlways=off"
  t "the same colors in the browser, choice, saving" "$(node buttons.js "$ROOT/src/ui/DarkMode.core.js")" "$(fill 1) | $(hover 2.5) |  |  |  | $rest | normal:default | strong:0.16 | normal:default | normal:default | blue:default#006dcc | subtle:0.08 | normal:default | buttons=blue,buttons=subtle,buttons=normal"
fi

echo "== Progress of the first build"
cat >progress.py <<'PYEOF'
from __future__ import print_function
import json, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import darkgen
def write(text):
    with open("st.json", "w") as f:
        f.write(text)
def read():
    with open("st.json") as f:
        return json.load(f)
sheets = ["a{background:url(a.png)}" * 30, "b{background:url('data:image/png;base64,xx')}", "c{background:url(\"c.svg\")}" * 60]
now = [1000.0]
darkgen.time.time = lambda: now[0]
write('{"state":"running","time":7,"log":"/x"}')
p = darkgen.Progress("st.json", sheets)
seen = []
for css in sheets:
    p.sheet(css)
    for _ in range(p.steps(css) + 5):  # more than announced: stays inside the sheet's share
        p.tick(); now[0] += 0.5
        seen.append(read().get("percent", -1))
info = read()
print(p.total, sorted(seen) == seen, seen[0], seen[-1], info["state"], info["time"], info["log"], len(set(seen)) <= 50)
now[0] = 0.0  # clock set back
p.sheet(sheets[0]); p.done = 0; p.end = 9; p.percent = -1; p.tick(); print(read()["percent"])
write("broken"); q = darkgen.Progress("st.json", sheets); q.sheet(sheets[0]); q.tick(); print(open("st.json").read())
q = darkgen.Progress(None, sheets); q.sheet(sheets[0]); q.tick(); print("none")
os.remove("st.json"); q = darkgen.Progress("st.json", sheets); q.sheet(sheets[0]); q.tick(); print(os.path.exists("st.json"))
PYEOF
t "percentage of the build" "$($PY progress.py "$ROOT/src/lib" | tr '\n' ';')" "93 True 1 99 running 7 /x True;1;broken;none;False;"
if command -v node >/dev/null; then
  cat >notice.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const from = src.indexOf("SYNO.SDS.DarkMode.BuildNotice = (function");
const code = src.slice(from, src.indexOf("// ------", from)), timers = [];
function page(vue) {
  const log = [], node = { textContent: "" };
  class Element { remove() { root.bar = null; } constructor() { this.isConnected = true; this.parts = {}; this.style = {}; }
    querySelector(q) { if (q === ".sds-darkmode-progress") return this.bar || null; return this.parts[q] = this.parts[q] || new Element(); }
    appendChild(e) { root.bar = e; } }
  let root = null;
  const NotifyMgr = { notifyMsg: (app, title, text, ms) => { log.push(text + ":" + ms); if (!vue) return undefined;
    root = new Element(); const el = root; if (vue === "ext") { el.firstChild = node; return { el: { dom: el }, body: { dom: el }, close() {} }; } return { $el: el, close() { el.isConnected = false; log.push("closed"); } }; }, alignAll() {} };
  const SYNO = { SDS: { DarkMode: { APP: "app" }, [vue === "ext" ? "SystemTray" : "NotifyMgr"]: NotifyMgr } };
  new Function("SYNO", "_TT", "Element", "document", "setTimeout", code)(SYNO, (a, s, k) => k, Element, { createElement: () => new Element() }, f => timers.push(f));
  return { n: SYNO.SDS.DarkMode.BuildNotice, log, ext: () => node.textContent, body: () => root.parts[".v-notification-body"].textContent, bar: () => root && root.bar ? root.bar.querySelector("span").textContent : "no bar", user: () => { root.isConnected = false; } };
}
const out = [];
let p = page(true); p.n.show(null); out.push(p.bar()); p.n.show(12); p.n.show(40); out.push(p.bar()); p.n.done(); out.push(p.body(), p.bar(), p.log.join(",")); timers.forEach(f => f()); out.push(p.log.join(","));
p = page(true); p.n.show(5); p.user(); p.n.show(9); p.n.done(); out.push(p.log.join(","));
p = page(true); p.n.show(5); p.n.fail(); p.n.fail(); out.push(p.body(), p.bar(), p.log.join(","));
p = page(true); p.n.done(); p.n.close(); out.push(p.log.join(",") || "silent");
p = page(false); p.n.show(5); p.n.show(9); p.n.done(); out.push(p.log.join(","));
p = page("ext"); p.n.show(5); p.n.show(9); out.push(p.bar()); p.n.done(); out.push(p.ext(), p.bar(), p.log.join(","));
console.log(out.join(" | "));
JS
  t "notification of the first build" "$(node notice.js "$ROOT/src/ui/DarkMode.core.js")" "no bar | 40 % | done | 100 % | running:0 | running:0,closed | running:0 | failed | no bar | running:0 | silent | running:0 | 9 % | done | 100 % | running:0"
fi
if command -v node >/dev/null; then
  cat >logwin.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const from = src.indexOf("SYNO.SDS.DarkMode.LogWindow = (function");
const SYNO = { SDS: { DarkMode: { APP: "app" } } };
new Function("SYNO", "_TT", src.slice(from, src.indexOf("// ------", from)))(SYNO, (a, s, k) => s + ":" + k);
const theme = { browser: "UA", mode: "auto", dark: true, ready: false, state: "running" }, r = SYNO.SDS.DarkMode.LogWindow.report;
console.log(r({ version: "1.2.3", package: "DarkMode", dsm: "7.1.1-1", model: "DS415+", arch: "armv7l", log: "x\ny" }, theme).replace(/\n/g, "|"));
console.log(r(null, theme).replace(/\n/g, "|"));
// The file may run again only when DSM destroyed the tray (package update).
const guard = new Function("SYNO", "return " + src.match(/^if \((!SYNO\.SDS\.DarkMode\.start.*)\) \(function/m)[1]);
console.log([{}, { start: 1 }, { start: 1, tray: {} }, { start: 1, tray: { isDestroyed: true } }].map(d => !!guard({ SDS: { DarkMode: d } })).join(" "));
JS
  t "report of the log window, takeover after an update" "$(node logwin.js "$ROOT/src/ui/DarkMode.core.js")" "Dark Mode for DSM 1.2.3 (DarkMode)|DSM 7.1.1-1, DS415+, armv7l|Browser: UA|Theme: mode auto, dark, stylesheet not loaded, build running||x|y
Dark Mode for DSM|DSM: unknown|Browser: UA|Theme: mode auto, dark, stylesheet not loaded, build running||log:denied
true false false true"
fi
t "log texts in the catalogs and preloaded" "$(for k in show title loading denied copy copied select report close; do
  for f in enu ger; do sed -n '/^\[log\]/,/^\[/p' "$ROOT/src/ui/texts/$f/strings" | grep -c "^$k="; done
  grep -c "\"log:$k\"" "$ROOT/src/ui/config"
done | tr -d '\n')" "111111111111111111111111111"
t "build texts in the catalogs and preloaded" "$(for k in title running done failed; do
  for f in enu ger; do sed -n '/^\[build\]/,/^\[/p' "$ROOT/src/ui/texts/$f/strings" | grep -c "^$k="; done
  grep -c "\"build:$k\"" "$ROOT/src/ui/config"
done | tr -d '\n')" "111111111111"

echo "== Charts of DSM 6 (Flotr)"
if command -v node >/dev/null; then
  cat >flotr.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const from = src.indexOf("SYNO.SDS.DarkMode.Charts = ");
const code = src.slice(from, src.indexOf("// ------", from));
const SYNO = { SDS: { DarkMode: { Palette: { transform: (c, role) => role + "(" + c + ")" } } } };
const draw = (el, data, opts) => opts.grid.backgroundColor + " " + opts.grid.tickColor;
const window = { Flotr: { draw } };
const document = { head: {}, querySelectorAll: () => [] };
function MutationObserver() { this.observe = () => {}; }
new Function("SYNO", "window", "document", "MutationObserver", code)(SYNO, window, document, MutationObserver);
const charts = SYNO.SDS.DarkMode.Charts, opts = { grid: { backgroundColor: "#F5F5F5", tickColor: "#E4E6E9" } };
charts.setDark(true);
// Log Center defines its own copy later, while the desktop runs.
window.LogCenterFlotr = { draw };
const out = [window.Flotr.draw(null, [], opts), window.LogCenterFlotr.draw(null, [], opts), opts.grid.backgroundColor];
charts.setDark(false);
out.push(window.LogCenterFlotr.draw(null, [], opts));
console.log(out.join(" | "));
JS
  t "grid colors of both Flotr copies" "$(node flotr.js "$ROOT/src/ui/DarkMode.core.js")" "bg(#F5F5F5) border(#E4E6E9) | bg(#F5F5F5) border(#E4E6E9) | #F5F5F5 | #F5F5F5 #E4E6E9"
fi

echo "== Image codec"
cat >img.py <<'PY'
from __future__ import print_function
import resource, struct, sys, zlib
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import darkimg
resource.setrlimit(resource.RLIMIT_AS, (1 << 30, 1 << 30))

def png(w, h, ct, data, extra=b""):
    return (darkimg.PNG_SIG + darkimg._chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, ct, 0, 0, 0)) + extra
            + darkimg._chunk(b"IDAT", data) + darkimg._chunk(b"IEND", b""))

c = zlib.compressobj(9)
bomb = b"".join(c.compress(b"\0" * (1 << 20)) for _ in range(1500)) + c.flush()
good = zlib.compress(b"".join(b"\0" + b"\x50\x50\x50\xff" * 16 for _ in range(16)))
pal = darkimg._chunk(b"PLTE", b"\x50\x50\x50" * 4)
for name, data in (("bomb", png(16, 16, 6, bomb)), ("palette bomb", png(16, 16, 3, bomb, pal)),
                   ("huge header", png(60000, 60000, 6, good)), ("normal", png(16, 16, 6, good))):
    try:
        darkimg.dark_png(data, lambda rgb, *a: rgb)
        print(name, "handled")
    except darkimg.Unsupported:
        print(name, "refused")
    except Exception as e:
        print(name, type(e).__name__)
PY
t "images" "$($PY img.py "${DARKIMG_DIR:-$ROOT/src/lib}" | tr '\n' ';')" "bomb refused;palette bomb refused;huge header refused;normal handled;"

# Radio sprite of DSM 6: white plate, grey border, blue mark.
cat >ctl.py <<'PY'
from __future__ import print_function
import struct, sys, zlib
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import darkimg, darkgen
pixels = [(255, 255, 255, 255), (255, 255, 255, 255), (200, 200, 200, 255), (0, 145, 249, 255)]
raw = b"\0" + b"".join(struct.pack("4B", *p) for p in pixels)
data = (darkimg.PNG_SIG + darkimg._chunk(b"IHDR", struct.pack(">IIBBBBB", 4, 1, 8, 6, 0, 0, 0))
        + darkimg._chunk(b"IDAT", zlib.compress(raw)) + darkimg._chunk(b"IEND", b""))
mark = lambda rgba, role: (1, 1, 1) if role == "bg" else (2, 2, 2)
print("classified:", darkimg.dark_png(data, mark))
_, _, _, px = darkimg.decode_png(darkimg.dark_png(data, mark, "control"))
print("control:", [tuple(px[i:i + 3]) for i in range(0, len(px), 4)])
for path in ("scripts/ext-3/ux/images/default/1x/Components/radio_button.png",
             "scripts/ext-3/ux/images/default/2x/Components/tab_shadow.png",
             "webman/resources/images/default/1x/login/checkbox.png"):
    print(path.split("/")[-2], bool(darkgen.CONTROL_SPRITE_RE.search(path)))
PY
t "widget sprites of DSM 6" "$($PY ctl.py "${DARKIMG_DIR:-$ROOT/src/lib}" | tr '\n' ';')" "classified: None;control: [(1, 1, 1), (1, 1, 1), (2, 2, 2), (0, 145, 249)];Components True;Components True;login False;"

cat >states.py <<'PYEOF'
from __future__ import print_function
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import darkgen, darkimg
G, B, W, L, O = (65, 75, 85, 255), (5, 127, 235, 255), (255, 255, 255, 255), (200, 210, 220, 255), (0, 0, 0, 0)
def look(name, cells, w=8, side=False):
    """cells: one glyph line per state (2 of 8 pixels), stacked or side by side."""
    px = bytearray()
    if side:
        for y in range(8):
            for c in cells:
                for p in ([O, c[0], c[-1]] + [O] * 5 if y in (3, 4) else [O] * 8):
                    px += bytearray(p)
        w = 8 * len(cells)
    else:
        for c in cells:
            for y in range(8):
                for p in ([O, c[0], c[-1]] + [O] * 5 if y in (3, 4) else [O] * 8):
                    px += bytearray(p)
    h = len(px) // 4 // w
    out = darkimg.dark_png(darkimg.encode_rgba(w, h, px), darkgen.transform)
    if not out:
        print(name, "as is"); return
    q = darkimg.decode_png(out)[3]
    print(name, " ".join(sorted(set("%d,%d,%d" % tuple(q[i:i + 3]) for i in range(0, len(q), 4) if q[i + 3]))))
look("stacked", [[G], [B], [B]])
look("side by side", [[G], [B], [B]], side=True)
look("white when selected", [[G], [B], [W]])
look("two colors in a line", [[G, B], [B, G], [G, B]])
look("blue only", [[B], [B]])
look("light grey", [[L], [B], [B]])
PYEOF
t "icons in several states" "$($PY states.py "${DARKIMG_DIR:-$ROOT/src/lib}" | tr '\n' ';')" "stacked 196,202,208 5,127,235;side by side 196,202,208 5,127,235;white when selected 196,202,208 255,255,255 5,127,235;two colors in a line as is;blue only as is;light grey as is;"

# Sprites that mix the icons of an app, free-standing pictures, artwork.
cat >sheets.py <<'PYEOF'
from __future__ import print_function
import os, struct, sys, zlib
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import darkimg, darkgen
GREY, BLUE, WHITE, PLATE, BLACK = (80, 90, 100), (5, 127, 235), (255, 255, 255), (232, 238, 244), (20, 20, 20)

def image(w, h, boxes, palette=False):
    """RGBA or palette PNG with filled boxes (x, y, width, height, color)."""
    px = [None] * (w * h)
    for x, y, bw, bh, color in boxes:
        for j in range(y, y + bh):
            for i in range(x, x + bw):
                px[j * w + i] = color
    if palette:
        pal = sorted(set(c for c in px if c))
        raw = b"".join(b"\0" + bytes(bytearray(pal.index(c) + 1 if c else 0 for c in px[y * w:(y + 1) * w])) for y in range(h))
        extra = darkimg._chunk(b"PLTE", b"\0\0\0" + b"".join(struct.pack("3B", *c) for c in pal)) + darkimg._chunk(b"tRNS", b"\0")
    else:
        raw = b"".join(b"\0" + b"".join(struct.pack("4B", *(c + (255,) if c else (0, 0, 0, 0))) for c in px[y * w:(y + 1) * w]) for y in range(h))
        extra = b""
    return (darkimg.PNG_SIG + darkimg._chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3 if palette else 6, 0, 0, 0)) + extra
            + darkimg._chunk(b"IDAT", zlib.compress(raw)) + darkimg._chunk(b"IEND", b""))

def colors(data, spots):
    new = darkimg.dark_png(data, darkgen.transform)
    if new is None:
        return "as is"
    w, _h, kind, px = darkimg.decode_png(new)
    if kind == "palette":
        return "palette"
    return " ".join("%d,%d,%d" % tuple(px[(y * w + x) * 4:(y * w + x) * 4 + 3]) for x, y in spots)

icon = lambda x, y, c: (x, y, 8, 8, c)
mixed = [icon(0, 0, GREY), icon(20, 0, BLUE), icon(0, 20, BLUE), icon(20, 20, GREY), icon(0, 40, WHITE), icon(20, 40, (255, 170, 0))]
print("mixed sprite", colors(image(40, 60, mixed), [(1, 1), (21, 1), (21, 21), (1, 41), (21, 41)]))
print("with a palette", colors(image(40, 60, mixed, True), [(1, 1), (21, 1), (21, 21), (1, 41), (21, 41)]))
print("logo box", colors(image(120, 100, mixed + [(40, 0, 75, 36, BLACK), (45, 5, 10, 10, WHITE), (40, 45, 75, 10, BLUE)]), [(41, 1), (46, 6), (1, 1)]))
print("few icons", colors(image(40, 60, mixed[:4]), [(1, 1)]))
print("picture", colors(image(100, 100, [(10, 0, 80, 100, PLATE), (40, 40, 20, 20, WHITE)]), [(11, 1), (41, 41)]))
print("background", colors(image(100, 100, [(0, 0, 100, 100, PLATE), (40, 40, 20, 20, WHITE)]), [(11, 1), (41, 41)]))
code = [(x, y, 5, 5, BLACK if (x + y) // 5 % 2 else WHITE) for x in range(0, 100, 5) for y in range(0, 100, 5)]
print("code", colors(image(100, 100, code), []))
print("drawing", colors(image(100, 100, [(5, 5, 90, 90, PLATE), (20, 20, 30, 40, BLACK), (60, 30, 20, 10, BLUE)]), []))
os.makedirs("logo/webman/3rdparty/App/images/1x")
os.makedirs("logo/webman/3rdparty/Color/images/1x")
letters = [(30 + 12 * i, 5, 8, 12, BLACK) for i in range(8)]
open("logo/webman/3rdparty/App/images/1x/logo_app.png", "wb").write(image(140, 30, letters + [(0, 0, 20, 20, (90, 200, 10))]))
open("logo/webman/3rdparty/Color/images/1x/logo_color.png", "wb").write(image(140, 30, [(0, 0, 20, 20, BLUE)]))
import re
print("login titles", re.sub(r"[0-9a-f]{16}", "HASH", darkgen.login_logos("logo", darkgen.Images("logo", "logo/out"))))
PYEOF
t "sprites, pictures, artwork, login titles" "$($PY sheets.py "${DARKIMG_DIR:-$ROOT/src/lib}" | tr '\n' ';')" "mixed sprite 189,195,201 5,127,235 189,195,201 255,255,255 255,170,0;with a palette 189,195,201 5,127,235 189,195,201 255,255,255 255,170,0;logo box 20,20,20 255,255,255 189,195,201;few icons as is;picture 50,55,60 30,30,30;background 34,37,39 30,30,30;code as is;drawing as is;login titles .login-title-img img[src*=\"App/images/1x/logo_app.png\"]{content:url(\"dark-img/HASH.png\")};"

if command -v node >/dev/null; then
  cat >help.js <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8");
const part = name => { const from = src.indexOf("SYNO.SDS.DarkMode." + name + " = "); return src.slice(from, src.indexOf("// ------", from)); };
const SYNO = { SDS: { DarkMode: { RuntimeStyles: { convert: sheets => sheets.map(s => "[" + s + "]").join("") } } } };
const log = [];
function page() {
  const nodes = {};
  return { styleSheets: ["help.css"], nodes, getElementById: id => nodes[id] || null,
    createElement: () => ({ remove() { delete nodes[this.id]; } }), head: { appendChild: s => { nodes[s.id] = s; } } };
}
const frame = doc => ({ tagName: "IFRAME", style: {}, matches: () => true, contentDocument: doc,
  contentWindow: { addEventListener: (name, fn) => { frame.leave = fn; } } });
const remote = { tagName: "IFRAME", style: {}, matches: () => true, get contentDocument() { throw new Error("cross origin"); },
  get contentWindow() { throw new Error("cross origin"); } };
let load;
const first = page(), one = frame(first);
const document = { querySelectorAll: () => [one, remote], addEventListener: (name, fn, capture) => { load = fn; log.push(name + " " + capture); } };
new Function("SYNO", "document", "setTimeout", part("HelpPages"))(SYNO, document, fn => { log.push("timer"); });
const Help = SYNO.SDS.DarkMode.HelpPages;
const look = doc => doc.nodes["dsm-dark-help"] ? doc.nodes["dsm-dark-help"].textContent.replace(/^html\{[^}]*\}/, "basis") : "light";
log.push(look(first));
Help.setDark(true); log.push(look(first));
load({ target: one }); frame.leave(); log.push("leaving: " + one.style.visibility);
one.contentDocument = page(); load({ target: one }); log.push(look(one.contentDocument) + ", shown: " + (one.style.visibility === ""));
load({ target: remote }); log.push("remote page ignored");
Help.setDark(false); log.push(look(one.contentDocument));
frame.leave(); log.push("leaving: " + (one.style.visibility || "shown"));
console.log(log.join(" | "));
// Addresses of pictures are relative to the stylesheet of the page.
const strip = eval(src.match(/\.replace\((\/\(\?:background\|background-image\).*?\/gi), ""\)/)[1]);
console.log('a{color:red;background-image:url("x;y.png");top:0}b{background:url(z.png) no-repeat}c{background-color:#111}'.replace(strip, ""));
JS
  t "help articles" "$(node help.js "$ROOT/src/ui/DarkMode.core.js" | tr '\n' ';')" "light | load true | basis[help.css] | timer | leaving: hidden | basis[help.css], shown: true | remote page ignored | light | leaving: shown;a{color:red;top:0}b{}c{background-color:#111};"
fi

# The address of the articles on the NAS is relative: only online pages may be
# turned around, the others are converted already.
t "frames that are turned around" "$(grep -oE '\[src\*="[^"]*"\]' "$ROOT/src/share/extra.css" | tr '\n' ' ')$(grep -oE 'iframe\[src\*="[^"]*"\]' "$ROOT/src/ui/DarkMode.core.js")" '[src*="webman/help/"] [src*="/cgi/knowledgebase/"] iframe[src*="webman/help/"]'

# --- covers over pictures stay dark -------------------------------------------
cat > cover.py <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
import darkgen
for rule in (".login-wallpaper::after", ".row:hover", ".mask .row", ".a,.upload-mask"):
    print("%s %s" % (rule, darkgen.transform((34, 38, 42, 0.3), "cover" if darkgen.is_cover_rule(rule) else "bg")))
print(darkgen.transform((255, 255, 255, 0.5), "cover") == darkgen.transform((255, 255, 255, 0.5), "bg"))
PY
t "covers over pictures" "$($PY cover.py "$ROOT/src/lib" | tr '\n' ';')" ".login-wallpaper::after (34, 38, 42, 0.3);.row:hover (255, 255, 255, 0.3);.mask .row (255, 255, 255, 0.3);.a,.upload-mask (255, 255, 255, 0.3);True;"

cat > keep.py <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
import darkgen
def convert(css, path):
    out = []
    darkgen.Generator(darkgen.Context({})).convert_sheet(css, path, out)
    return "".join(out)
print(convert(".x .ProseMirror p{color:#000}.syno-o-doc-pm-page,.menu{color:#fff}", "webman/3rdparty/Spreadsheet/doc.css"))
print(convert(".login-btn{background-color:#057feb}", "webman/login/dist/style.css") or "-")
print(convert(".login-btn{background-color:#057feb}", "webman/other.css") and "converted")
PY
t "paper of documents, color of the login button" "$($PY keep.py "$ROOT/src/lib" | sed 's/{.*/{}/' | tr '\n' ';')" ".menu:not(#dsmdark){};-;converted;"
t "same exceptions in the browser" "$(for n in COVER PAPER; do a="$(sed -n "s/^${n}_RE = re.compile(r\"\\([^\"]*\\)\".*/\\1/p" "$ROOT/src/lib/darkgen.py")"; b="$(sed -n "s|^ *const $n = /\\(.*\\)/i\\{0,1\\};.*|\\1|p" "$ROOT/src/ui/DarkMode.core.js")"; [ -n "$a" ] && [ "$a" = "$b" ] && printf 'same '; done)" "same same "

# --- apps with a page of their own -------------------------------------------
for kind in dsm www; do sh "$ROOT/webapps/rules.sh" some-package $kind > "$W/$kind.conf"; done
t "web server rules" "$(grep '^location' "$W/dsm.conf" | tr -d '{' | tr -s ' ' | tr '\n' ';')" "location = /webman/login/dist/dsm.login-standalone.bundle.js ;location = /drive/webman/login/dist/dsm.login-standalone.bundle.js ;location = /calendar/webman/login/dist/dsm.login-standalone.bundle.js ;location = /photo/webman/login/dist/dsm.login-standalone.bundle.js ;location = /.dsm-dark-mode/dsm.login-standalone.bundle.js ;location = /contacts/webman/login/dist/dsm.login.bundle.js ;location = /chat/webman/login/dist/dsm.login.bundle.js ;location = /.dsm-dark-mode/dsm.login.bundle.js ;location = /webman/3rdparty/Contacts/pkg_entry.min.js ;location = /.dsm-dark-mode/pkg_entry.min.js ;location = /oo/r/webman/3rdparty/Spreadsheet/dist/init_preload.js ;location = /drive/oo/r/webman/3rdparty/Spreadsheet/dist/init_preload.js ;location = /.dsm-dark-mode/init_preload.js ;"
t "no rule twice in one server" "$(cat "$W/dsm.conf" "$W/www.conf" | grep '^location' | sort | uniq -d | wc -l | tr -d ' ')" "0"
t "the desktop and DSM's login page load the original" "$(grep -c '^location . /webman/login/dist/dsm.login.bundle.js' "$W/dsm.conf")" "0"
t "ports 80 and 443 have no DSM addresses" "$(grep -c '^location ^~ /webman' "$W/www.conf")" "0"
t "the original file follows" "$(tail -1 "$ROOT/webapps/web/standalone.js")" '<!--# include virtual="$dsm_dark_original" -->'
t "web server rules only in the add-on" "$(ls "$ROOT/package/conf") $(ls "$ROOT/webapps/conf" | tr '\n' ' ')" "privilege privilege resource "
t "sprites of Drive" "$($PY -c 'import sys; sys.path.insert(0, sys.argv[1]); import darkgen; print([bool(darkgen.CONTROL_SPRITE_RE.search(x)) for x in ("a/_Component/1x/_Drive/checkbox.png", "a/_Asset/2x/_Common/icon_starred.png", "a/_Asset/1x/_Common/icon_link.png")])' "$ROOT/src/lib")" "[True, True, False]"
if command -v node >/dev/null 2>&1; then
  cat > "$W/standalone-test.js" <<'JS'
const src = require("fs").readFileSync(process.argv[2], "utf8").replace(/<!--#.*-->/, "");
function run(name, states) {
  const started = [], queue = [], window = {};
  new Function("window", "setTimeout", src)(window, fn => queue.push(fn));
  for (const s of states) {
    window.SYNO = s && { SDS: { Session: s.session, AppMgr: {}, AppLaunch: app => started.push(app),
      Config: s.map === undefined ? undefined : { FnMap: s.map }, StatusNotifier: { isAppEnabled: () => s.enabled } } };
    const fn = queue.shift();
    if (fn) fn();
  }
  console.log(name + ": " + (started.join() || "-") + ", " + (queue.length ? "waits" : "done"));
}
const map = { "SYNO.SDS.DarkMode.Instance": { config: { webApps: true } } };
const links = [];
global.document = { querySelector: () => null, head: { appendChild: l => links.push(l.href) }, createElement: () => ({ remove() {} }) };
const page = (app, more) => Object.assign({ session: { standalone: true, isLogined: true, standaloneAppName: app }, map, enabled: true }, more);
run("drive", [null, page("SYNO.SDS.Drive.Application", { map: undefined }), page("SYNO.SDS.Drive.Application", { enabled: false }), page("SYNO.SDS.Drive.Application"), page("SYNO.SDS.Drive.Application")]);
run("own address", [page("SYNO.SDS.SheetStation.Application")]);
run("photos", [page("SYNO.Foto.AppInstance")]);
run("older version", [page("SYNO.SDS.Drive.Application", { map: { "SYNO.SDS.DarkMode.Instance": { config: {} } } })]);
run("signed out", [{ session: { isLogined: false }, map, enabled: true }, { session: { isLogined: false }, map, enabled: true }]);
console.log(links.join());
JS
  t "start on pages of single apps" "$(node "$W/standalone-test.js" "$ROOT/webapps/web/standalone.js" | tr '\n' ';')" "drive: SYNO.SDS.DarkMode.Instance, done;own address: SYNO.SDS.DarkMode.Instance, done;photos: -, done;older version: -, done;signed out: -, waits;webman/3rdparty/DarkMode/style.css;"
fi

echo "passed $PASS, failed $FAIL"
[ "$FAIL" = 0 ]
