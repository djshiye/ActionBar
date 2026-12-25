#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Independent test runner for ActionBar's bar/ module on GNOME Shell 51.
# Never touches real user settings (uses isolated container sessions with --network none).
#
# Usage:
#   tests/bar/run_all.sh                    # run full suite (Node + GJS import + 4 GNOME 51 desktop sessions)
#   tests/bar/run_all.sh --desktop-sh       # run checks/ against an already-started tests/desktop/desktop.sh desktop
#   AB_TEST_IMAGE=<image> tests/bar/run_all.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
IMAGE="${AB_TEST_IMAGE:-actionbar-gnome51-test}"

if [ "${1:-}" = "--desktop-sh" ]; then
    echo "== Running tests/bar/checks/ against tests/desktop/desktop.sh =="
    for check in "$ROOT"/tests/bar/checks/*.js; do
        name="$(basename "$check" .js)"
        res="$("$ROOT/tests/desktop/desktop.sh" run "$check" || true)"
        echo "$name: $res"
    done
    exit 0
fi

echo "================================================================"
echo "1) Pure Node unit + mutation tests (tests/bar/import.test.mjs)"
echo "================================================================"
node --test "$ROOT/tests/bar/import.test.mjs"

echo ""
echo "================================================================"
echo "2) GJS + real dconf Dash to Panel import tests (tests/bar/import_gjs.js)"
echo "================================================================"
set +e
docker run --rm --network none -i -v "$ROOT:/src:ro" "$IMAGE" bash <<'OUTER'
set -euo pipefail
WORK="$(mktemp -d /tmp/ab-import.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT
cp -a /src "$WORK/repo"
chmod -R u+w "$WORK/repo"
"$WORK/repo/tools/build.sh" "$WORK/ext" >/dev/null
chown -R tester:tester "$WORK"
su - tester -c "dbus-run-session -- gjs -m /src/tests/bar/import_gjs.js '$WORK/ext' /src/tests/bar/fixtures/elite-dash-to-panel.ini"
OUTER
IMP_RC=$?
set -e
echo "import_gjs exit code: $IMP_RC (0=all pass, 3=only labeled KNOWN BUG fails, 1=unexpected fail)"
if [ "$IMP_RC" -ne 0 ] && [ "$IMP_RC" -ne 3 ]; then
    echo "UNEXPECTED FAILURE in import_gjs.js" >&2
    exit 1
fi

run_session() {
    local label="$1"
    local mode="$2"        # stock | overlay
    local screens="$3"     # e.g. "1920x1080 1280x720"
    local scale="$4"       # e.g. "1" or "1.25"
    local preload_ini="$5" # "" or container path to dconf ini under /org/gnome/shell/extensions/dash-to-panel/
    local check_file="$6"

    echo ""
    echo "================================================================"
    echo "Desktop Session: $label"
    echo "  mode=$mode screens=[$screens] scale=$scale preload=${preload_ini:-none}"
    echo "================================================================"

    docker run --rm --network none --shm-size 1g -i \
        -v "$ROOT:/src:ro" \
        -e MODE="$mode" \
        -e SCREENS="$screens" \
        -e SCALE="$scale" \
        -e PRELOAD_INI="$preload_ini" \
        -e CHECK_FILE="$check_file" \
        "$IMAGE" bash <<'OUTER'
set -euo pipefail
WORK="$(mktemp -d /tmp/ab-bar-test.XXXXXX)"
UUID="actionbar@djshiye.github.io"
cleanup() {
    kill "${MOCK_PID:-}" "${BUS_PID:-}" 2>/dev/null || true
    rm -rf "$WORK"
}
trap cleanup EXIT

cp -a /src "$WORK/repo"
chmod -R u+w "$WORK/repo"
"$WORK/repo/tools/build.sh" "/usr/share/gnome-shell/extensions/$UUID" >/dev/null

SCHEMA_DIR="/usr/share/gnome-shell/extensions/$UUID/schemas:/usr/share/glib-2.0/schemas"
if [ "$MODE" = "overlay" ]; then
    # Ephemeral container-only overlay adding org.gnome.shell start-in-overview so tests can
    # proceed past BUG-1 (which is independently tested in stock mode by 00-stock-startup.js).
    mkdir -p "$WORK/schema-overlay"
    cp /usr/share/glib-2.0/schemas/org.gnome.shell.gschema.xml "$WORK/schema-overlay/"
    python3 - "$WORK/schema-overlay/org.gnome.shell.gschema.xml" <<'PY'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
t = p.read_text()
if 'name="start-in-overview"' not in t:
    t = t.replace('<key name="development-tools" type="b">',
        '<key name="start-in-overview" type="b"><default>true</default></key>\n    <key name="development-tools" type="b">', 1)
    p.write_text(t)
PY
    glib-compile-schemas "$WORK/schema-overlay"
    SCHEMA_DIR="$WORK/schema-overlay:$SCHEMA_DIR"
fi

mkdir -p /run/dbus
rm -f /run/dbus/system_bus_socket /run/dbus/pid
BUS_PID="$(dbus-daemon --system --fork --print-pid)"
python3 -m dbusmock --system --template logind > "$WORK/logind.log" 2>&1 &
MOCK_PID=$!
sleep 0.8

cat > "$WORK/run_session.sh" <<'INNER'
set -euo pipefail
WORK="$1"
UUID="$2"
SCHEMA_DIR="$3"
SCREENS="$4"
SCALE="$5"
PRELOAD_INI="$6"
CHECK_FILE="$7"

export XDG_RUNTIME_DIR="$WORK/xdg"
export XDG_SESSION_TYPE=wayland
export XDG_CURRENT_DESKTOP=GNOME
export LIBGL_ALWAYS_SOFTWARE=1
export NO_AT_BRIDGE=1
export GSETTINGS_SCHEMA_DIR="$SCHEMA_DIR"
mkdir -p "$HOME/.local/share/applications" "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"

while read -r id name icon; do
    printf '[Desktop Entry]\nType=Application\nName=%s\nExec=gjs -m /src/tests/desktop/window.js %s\nIcon=%s\nActions=new;\n\n[Desktop Action new]\nName=New Window\nExec=gjs -m /src/tests/desktop/window.js %s\n' \
        "$name" "$id" "$icon" "$id" > "$HOME/.local/share/applications/$id.desktop"
done <<'APPS'
org.test.One One org.gnome.Settings
org.test.Two Two org.gnome.Extensions
org.test.Three Three org.gnome.Tecla
APPS

dbus-update-activation-environment XDG_RUNTIME_DIR XDG_SESSION_TYPE XDG_CURRENT_DESKTOP LIBGL_ALWAYS_SOFTWARE GSETTINGS_SCHEMA_DIR
gsettings set org.gnome.shell favorite-apps "['org.test.One.desktop','org.test.Two.desktop']"
gsettings set org.gnome.shell disable-user-extensions false
gsettings set org.gnome.shell enabled-extensions "[]"
gsettings set org.gnome.shell welcome-dialog-last-shown-version '999'

if [ -n "$PRELOAD_INI" ]; then
    dconf load /org/gnome/shell/extensions/dash-to-panel/ < "$PRELOAD_INI"
fi

mon_args=()
for s in $SCREENS; do
    mon_args+=(--virtual-monitor "$s")
done

gnome-shell --headless --wayland --no-x11 --unsafe-mode "${mon_args[@]}" > "$WORK/shell.log" 2>&1 &
SPID=$!
trap 'kill "$SPID" 2>/dev/null || true; wait "$SPID" 2>/dev/null || true' EXIT

export WAYLAND_DISPLAY=wayland-0
dbus-update-activation-environment WAYLAND_DISPLAY

for _ in $(seq 1 120); do
    if gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell -m org.gnome.Shell.Eval \
        'Main.layoutManager._startingUp ? 0 : 1' 2>/dev/null | grep -q "'1'"; then
        break
    fi
    sleep 0.25
done
sleep 0.8

if [ "$SCALE" != "1" ]; then
    python3 - "$SCALE" <<'PY'
import sys, time
from gi.repository import Gio, GLib
scale = float(sys.argv[1])
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
serial, monitors, _logicals, _props = bus.call_sync(
    "org.gnome.Mutter.DisplayConfig", "/org/gnome/Mutter/DisplayConfig",
    "org.gnome.Mutter.DisplayConfig", "GetCurrentState", None, None, 0, 10000, None).unpack()
lconfigs = []
x = 0
for i, m in enumerate(monitors):
    (conn, _v, _p, _s), modes, _mp = m
    cur = next((md for md in modes if md[6].get('is-current')), modes[0])
    lconfigs.append((x, 0, scale, 0, i == 0, [(conn, cur[0], {})]))
    x += round(cur[1] / scale)
bus.call_sync(
    "org.gnome.Mutter.DisplayConfig", "/org/gnome/Mutter/DisplayConfig",
    "org.gnome.Mutter.DisplayConfig", "ApplyMonitorsConfig",
    GLib.Variant("(uua(iiduba(ssa{sv}))a{sv})", (serial, 1, lconfigs, {})),
    None, 0, 10000, None)
time.sleep(0.6)
PY
fi

eval_file() {
python3 - "$1" <<'PY'
import sys, pathlib
from gi.repository import Gio, GLib
code = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
ok, val = bus.call_sync("org.gnome.Shell", "/org/gnome/Shell", "org.gnome.Shell", "Eval",
    GLib.Variant("(s)", (code,)), None, 0, 240000, None).unpack()
print(val)
sys.exit(0 if ok else 1)
PY
}

eval_file "/src/tests/desktop/helpers.js" >/dev/null
RESULT="$(eval_file "$CHECK_FILE")"
echo "RESULT: $RESULT"

echo "--- Relevant Shell Log ---"
grep -E "ActionBar|JS ERROR|JS WARN|St-CRITICAL" "$WORK/shell.log" | grep -v "desktop-tweaks\|window-memory" | head -n 30 || echo "none"
if grep -q "St-CRITICAL.*ActionBarTask" "$WORK/shell.log"; then
    echo "KNOWN BUG LOG [BUG-9]: St-CRITICAL st_widget_get_theme_node on unparented ActionBarTask (bar/task.js:134)"
fi

RESULT_JSON="$RESULT" python3 - <<'PY'
import json, os, sys
data = json.loads(os.environ["RESULT_JSON"])
passed = data.get("passed", 0)
failed = data.get("FAILED", [])
known = [f for f in failed if "[KNOWN BUG" in f]
unexp = [f for f in failed if "[KNOWN BUG" not in f]
print(f"TALLY: passed={passed} known_bug_fails={len(known)} unexpected_fails={len(unexp)}")
for f in known:
    print("  KNOWN BUG FAIL:", f)
for f in unexp:
    print("  UNEXPECTED FAIL:", f)
if unexp:
    sys.exit(1)
sys.exit(3 if known else 0)
PY
INNER

chown -R tester:tester "$WORK"
su - tester -c "dbus-run-session -- bash '$WORK/run_session.sh' '$WORK' '$UUID' '$SCHEMA_DIR' '$SCREENS' '$SCALE' '$PRELOAD_INI' '$CHECK_FILE'"
OUTER
}

UNEXPECTED=0
KNOWN_BUGS=0
record_rc() {
    local rc="$1"
    if [ "$rc" -eq 3 ]; then
        KNOWN_BUGS=$((KNOWN_BUGS + 1))
    elif [ "$rc" -ne 0 ]; then
        UNEXPECTED=$((UNEXPECTED + 1))
    fi
}
[ "$IMP_RC" -eq 3 ] && KNOWN_BUGS=$((KNOWN_BUGS + 1))

set +e
run_session "00-stock-startup (stock Fedora 45 GNOME 51.2)" stock "1920x1080" "1" "" "/src/tests/bar/checks/00-stock-startup.js"
record_rc $?

run_session "01-restore-deep (10x on/off, lock/unlock, signals, timers, shortcuts)" overlay "1920x1080 1280x720" "1" "" "/src/tests/bar/checks/01-restore-deep.js"
record_rc $?

run_session "02-two-screens (1920x1080 + 1280x720)" overlay "1920x1080 1280x720" "1" "" "/src/tests/bar/checks/02-two-screens.js"
record_rc $?

run_session "03-scale-125 (125% fractional scaling on two screens)" overlay "1920x1080 1920x1080" "1.25" "" "/src/tests/bar/checks/03-scale-125.js"
record_rc $?

run_session "04-features-and-elite-import (Elite defaults.ini live on screen + uncovered features)" overlay "1920x1080 1280x720" "1" "/src/tests/bar/fixtures/elite-dash-to-panel.ini" "/src/tests/bar/checks/04-features-and-elite-import.js"
record_rc $?
set -e

echo ""
echo "================================================================"
echo "FINAL SUITE SUMMARY: unexpected_failures=$UNEXPECTED suites_with_known_bugs=$KNOWN_BUGS"
echo "================================================================"
if [ "$UNEXPECTED" -gt 0 ]; then
    exit 1
fi
exit 0
