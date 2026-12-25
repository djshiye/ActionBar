#!/bin/bash
# A real GNOME 51 desktop in a container, to try ActionBar on. Nothing here ships.
#
#   tests/desktop/desktop.sh start          build ActionBar and start the desktop
#   tests/desktop/desktop.sh restart        build again and restart GNOME Shell
#   tests/desktop/desktop.sh eval 'code'    run JavaScript in GNOME Shell, print what it returns
#   tests/desktop/desktop.sh run file.js    the same, from a file
#   tests/desktop/desktop.sh check [NAME…]  the checks in tests/desktop/checks, all of them or the named ones;
#                                           those in tests/bar/checks by their name
#   tests/desktop/desktop.sh import         the checks for taking over Dash to Panel's settings
#   tests/desktop/desktop.sh shot NAME      a picture of the whole desktop, in $AB_OUT/NAME.png
#   tests/desktop/desktop.sh sh 'command'   run a command in the session
#   tests/desktop/desktop.sh log            what GNOME Shell wrote about ActionBar
#   tests/desktop/desktop.sh stop
#
# AB_SCREENS="1920x1080 1920x1080"  one size for each screen     AB_SCALE=1.25
# AB_OUT=/tmp/actionbar-desktop     pictures and logs            AB_NAME=actionbar-desktop
# AB_IMAGE=actionbar-fedora         Fedora's GNOME, see Dockerfile.fedora. AB_IMAGE=lgqa-desktop-51 is Ubuntu's,
#     from AB_SUITE=../fedora-glass/qa/desktop: build it once with qa/desktop/run.sh --gnome 51 --build-only
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=${AB_OUT:-/tmp/actionbar-desktop} NAME=${AB_NAME:-actionbar-desktop}
SUITE=${AB_SUITE:-$ROOT/../fedora-glass/qa/desktop} IMAGE=${AB_IMAGE:-actionbar-fedora}
BUS=unix:path=/run/user/1000/bus

in_session() { docker exec -u dino -e DBUS_SESSION_BUS_ADDRESS=$BUS -e XDG_RUNTIME_DIR=/run/user/1000 -e HOME=/home/dino \
    -e WAYLAND_DISPLAY=wayland-0 -e GDK_BACKEND=wayland -e LIBGL_ALWAYS_SOFTWARE=1 "$@"; }
wait_for() { for _ in $(seq 120); do grep -q "$1" "$OUT/state" 2>/dev/null && return; sleep 0.5; done; tail -30 "$OUT/shell.log" >&2; exit 2; }

case ${1:-} in
start)
    "$ROOT/tools/build.sh" >/dev/null
    mkdir -p "$OUT"; rm -f "$OUT/state"; chmod 777 "$OUT"
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    docker run -d --name "$NAME" --network none --hostname desktop --shm-size 1g \
        -e AB_SCREENS="${AB_SCREENS:-1920x1080}" -e AB_SCALE="${AB_SCALE:-1}" \
        -v "$ROOT":/src:ro -v "$SUITE":/opt/lgqa/suite:ro -v "$SUITE/checks/scale.py":/opt/scale.py:ro -v "$OUT":/out ${AB_RUN_ARGS:-} \
        "$IMAGE" /src/tests/desktop/start.sh >/dev/null
    wait_for READY
    "$0" run "$ROOT/tests/desktop/helpers.js" ;;
restart)
    "$ROOT/tools/build.sh" >/dev/null
    echo WAIT > "$OUT/state"
    docker exec "$NAME" sh -c 'kill -USR1 $(cat /out/session.pid)'
    wait_for RESTARTED
    "$0" run "$ROOT/tests/desktop/helpers.js" ;;
eval|run)
    code=$2; [ "$1" = eval ] || code=$(cat "$2")
    in_session -i "$NAME" python3 -I - "$code" <<'PY'
import sys
from gi.repository import Gio, GLib
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
ok, value = bus.call_sync("org.gnome.Shell", "/org/gnome/Shell", "org.gnome.Shell", "Eval",
                          GLib.Variant("(s)", (sys.argv[1],)), None, 0, 100000, None).unpack()
print(value)
sys.exit(0 if ok else 1)
PY
    ;;
shot)
    in_session "$NAME" gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell/Screenshot \
        -m org.gnome.Shell.Screenshot.Screenshot false false "/out/$2.png" >/dev/null
    echo "$OUT/$2.png" ;;
check)
    shift; [ $# -gt 0 ] || set -- $(cd "$ROOT/tests/desktop/checks" && ls | sed 's/\.js$//')
    failed=0
    for name in "$@"; do
        file=$ROOT/tests/desktop/checks/$name.js
        [ -f "$file" ] || file=$ROOT/tests/bar/checks/$name.js
        result=$("$0" run "$file" || true)
        echo "$name: $result"
        case $result in '{"passed":'*'}') case $result in *FAILED*) failed=1 ;; esac ;; *) failed=1 ;; esac
    done
    exit $failed ;;
import)
    in_session "$NAME" bash -c 'export HOME=$(mktemp -d); export DBUS_SESSION_BUS_ADDRESS=$(dbus-daemon --session --fork --print-address)
        gjs -m /src/tests/bar/import.gjs.js /src/dist/actionbar@djshiye.github.io /src/tests/bar/fixtures/elite-dash-to-panel.ini' ;;
sh) in_session "$NAME" bash -c "$2" ;;
log) grep -v "Failed to\|No permission\|Glycin\|Update check\|RegisterDisplay\|with GDM\|Will monitor" "$OUT/shell.log" | grep -n "ActionBar\|JS ERROR\|JS WARN\|actionbar@\|CRITICAL\|WARNING\|assert" -A8 || echo "nothing" ;;
stop) docker rm -f "$NAME" >/dev/null ;;
*) sed -n '2,24p' "$0"; exit 64 ;;
esac
