#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Real headless GNOME Shell 51 integration test for ActionBar window-memory.
# Run inside the Fedora 45 / GNOME Shell 51 container (actionbar-gnome51-test):
#   docker run --rm -v "$PWD:/src:ro" actionbar-gnome51-test bash /src/window-memory/tests/test_gnome51_session.sh
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d /tmp/ab-wm-test.XXXXXX)"
EXT_UUID="actionbar@djshiye.github.io"
EXT_DIR="$WORK/ext/$EXT_UUID"

cleanup() {
    kill "${SHELL_PID:-}" "${MOCK_PID:-}" "${BUS_PID:-}" 2>/dev/null || true
    rm -rf "$WORK"
}
trap cleanup EXIT

echo "== Building ActionBar into $EXT_DIR"
cp -a "$SRC_DIR" "$WORK/repo"
chmod -R u+w "$WORK/repo"
"$WORK/repo/tools/build.sh" "$EXT_DIR"

# Install extension system-wide for tester
mkdir -p /usr/share/gnome-shell/extensions
rm -rf "/usr/share/gnome-shell/extensions/$EXT_UUID"
cp -a "$EXT_DIR" "/usr/share/gnome-shell/extensions/$EXT_UUID"

# Start system D-Bus + logind mock (no systemd in container)
mkdir -p /run/dbus
rm -f /run/dbus/system_bus_socket /run/dbus/pid
BUS_PID="$(dbus-daemon --system --fork --print-pid)"
python3 -m dbusmock --system --template logind > "$WORK/logind.log" 2>&1 &
MOCK_PID=$!
sleep 1

cat > "$WORK/app.py" <<'PY'
import sys
import gi
gi.require_version("Gtk", "4.0")
from gi.repository import Gtk, Gio, GLib

app_id = sys.argv[1]
title = sys.argv[2]
width = int(sys.argv[3])
height = int(sys.argv[4])
lifetime = int(sys.argv[5])

app = Gtk.Application(application_id=app_id, flags=Gio.ApplicationFlags.NON_UNIQUE)
def on_activate(a):
    win = Gtk.ApplicationWindow(application=a, title=title)
    win.set_default_size(width, height)
    label = Gtk.Label(label=title)
    win.set_child(label)
    win.present()
    GLib.timeout_add(lifetime, lambda: (win.close(), a.quit(), False)[2])
app.connect("activate", on_activate)
app.run(None)
PY

cat > "$WORK/session.sh" <<'SH'
set -euo pipefail
WORK="$1"
EXT_UUID="$2"
export XDG_SESSION_TYPE=wayland
export XDG_CURRENT_DESKTOP=GNOME
export LIBGL_ALWAYS_SOFTWARE=1
export GSETTINGS_SCHEMA_DIR="/usr/share/gnome-shell/extensions/$EXT_UUID/schemas"
export XDG_RUNTIME_DIR="$WORK/xdg"
mkdir -p -m 700 "$XDG_RUNTIME_DIR"
dbus-update-activation-environment XDG_RUNTIME_DIR XDG_SESSION_TYPE XDG_CURRENT_DESKTOP LIBGL_ALWAYS_SOFTWARE

# Seed legacy Deja Window dconf values (with NO Deja Window extension/schema installed)
dconf load /org/gnome/shell/extensions/deja-window/ <<'EOF'
[/]
functionality-enabled=true
window-global-defaults='{"enabled":true,"restore_size":true,"restore_pos":true,"restore_maximized":false,"restore_workspace":false,"switch_to_workspace":false,"restore_minimized":false,"restore_above":false,"restore_sticky":false,"avoid_overlap":true,"locked":false,"excluded_wm_classes":["io.actionbar.Excluded"]}'
window-app-configs='[{"wm_class":"io.actionbar.TestApp","restore_size":true,"restore_pos":true,"is_regex":false}]'
window-app-states='{"io.actionbar.Legacy":{"w":640,"h":420,"x":140,"y":120,"title":"LEGACY_SECRET_TITLE"},"title:ANOTHER_SECRET":{"w":400,"h":300,"x":10,"y":10}}'
EOF

# Disable bar and desktop-tweaks parts so this test isolates window-memory
gsettings set org.gnome.shell.extensions.actionbar parts-off "['bar', 'desktop-tweaks']"
gsettings set org.gnome.shell disable-user-extensions false
gsettings set org.gnome.shell enabled-extensions "['$EXT_UUID']"

gnome-shell --headless --wayland --no-x11 --unsafe-mode \
    --virtual-monitor 1920x1080 \
    --virtual-monitor 1280x720 \
    > "$WORK/shell.log" 2>&1 &
SHELL_PID=$!

for _ in $(seq 1 160); do
    if gdbus call --session --dest org.freedesktop.DBus --object-path /org/freedesktop/DBus \
        --method org.freedesktop.DBus.NameHasOwner org.gnome.Shell 2>/dev/null | grep -q true; then
        break
    fi
    sleep 0.25
done

# Wait for extension ACTIVE
state=""
for _ in $(seq 1 80); do
    info="$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Extensions.GetExtensionInfo "$EXT_UUID" 2>/dev/null || true)"
    state="$(echo "$info" | grep -o "'state': <[0-9.]*>" | grep -o '[0-9]*' | head -n1 || true)"
    [ "$state" = "1" ] && break
    sleep 0.25
done
echo "Extension state: $state"
[ "$state" = "1" ]

export WAYLAND_DISPLAY=wayland-0
dbus-update-activation-environment WAYLAND_DISPLAY

eval_js() {
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Eval "$1"
}

eval_js_json() {
    local expr="$1"
    local raw
    raw="$(eval_js "$expr")"
    RAW_EVAL="$raw" python3 - <<'PY'
import json, os, re
raw = os.environ["RAW_EVAL"].strip()
m = re.match(r"^\(true,\s*'(.+)'\)$", raw, re.S)
assert m, f"Unexpected Eval reply: {raw}"
# Unwrap gdbus single-quoted string -> JSON string literal -> inner JSON string
s = m.group(1)
# gdbus escapes backslashes as \\ when printing GVariant text
s = s.replace("\\\\", "\\")
if s.startswith('"') and s.endswith('"'):
    s = json.loads(s)
print(s)
PY
}

echo "== Verifying legacy import without Deja Window schema"
SAVED="$(gsettings get org.gnome.shell.extensions.actionbar.window-memory saved-states)"
EXCL="$(gsettings get org.gnome.shell.extensions.actionbar.window-memory excluded-wm-classes)"
echo "Imported saved-states: $SAVED"
echo "Imported excluded: $EXCL"
[[ "$SAVED" == *"io.actionbar.Legacy"* ]]
[[ "$SAVED" != *"SECRET"* ]]
[[ "$EXCL" == *"io.actionbar.Excluded"* ]]
# Legacy keys untouched
LEGACY_CHECK="$(dconf read /org/gnome/shell/extensions/deja-window/window-app-states)"
[[ "$LEGACY_CHECK" == *"LEGACY_SECRET_TITLE"* ]]

echo "== Testing real GTK4 window save, restore, and 2-window overlap avoidance"
python3 "$WORK/app.py" io.actionbar.TestApp "SECRET_WIN_TITLE_ONE" 700 500 5000 &
APP1=$!
for _ in $(seq 1 50); do
    W_INFO="$(eval_js_json '(() => {
        const w = global.get_window_actors().map(a => a.meta_window).find(x => x.get_wm_class() === "io.actionbar.TestApp");
        if (!w) return JSON.stringify({w: 0});
        const r = w.get_frame_rect();
        return JSON.stringify({x: r.x, y: r.y, w: r.width, h: r.height});
    })()')"
    if echo "$W_INFO" | python3 -c 'import json, sys; d = json.load(sys.stdin); sys.exit(0 if d.get("w", 0) > 0 else 1)'; then
        break
    fi
    sleep 0.2
done
sleep 0.9
MOVED="$(eval_js_json '(() => {
    const w = global.get_window_actors().map(a => a.meta_window).find(x => x.get_wm_class() === "io.actionbar.TestApp");
    w.move_resize_frame(true, 180, 140, 720, 480);
    const r = w.get_frame_rect();
    return JSON.stringify({x: r.x, y: r.y, w: r.width, h: r.height, mon: w.get_monitor()});
})()')"
echo "Moved window 1: $MOVED"
sleep 1.0
wait "$APP1" || true
sleep 0.8

SAVED_AFTER="$(gsettings get org.gnome.shell.extensions.actionbar.window-memory saved-states)"
echo "saved-states after close: $SAVED_AFTER"
[[ "$SAVED_AFTER" == *"io.actionbar.TestApp"* ]]
[[ "$SAVED_AFTER" == *"\"m\":\"Meta-0\""* ]]
[[ "$SAVED_AFTER" != *"SECRET_WIN_TITLE"* ]]

# Reopen same app with different default size (500x350) and verify restored (180, 140, 720, 480)
python3 "$WORK/app.py" io.actionbar.TestApp "SECRET_WIN_TITLE_TWO" 500 350 5500 &
APP2=$!
sleep 2.2
RECT1_JSON="$(eval_js_json '(() => {
    const w = global.get_window_actors().map(a => a.meta_window).find(x => x.get_wm_class() === "io.actionbar.TestApp");
    if (!w) return JSON.stringify({err: "NO_WIN"});
    const r = w.get_frame_rect();
    return JSON.stringify({x: r.x, y: r.y, w: r.width, h: r.height, mon: w.get_monitor()});
})()')"
echo "Restored window 1: $RECT1_JSON"

# Open a second window of the same app and verify overlap avoidance
python3 "$WORK/app.py" io.actionbar.TestApp "SECRET_WIN_TITLE_THREE" 500 350 2500 &
APP3=$!
sleep 2.0
BOTH_JSON="$(eval_js_json '(() => {
    const ws = global.get_window_actors().map(a => a.meta_window).filter(x => x.get_wm_class() === "io.actionbar.TestApp");
    return JSON.stringify(ws.map(w => { const r = w.get_frame_rect(); return {x: r.x, y: r.y, w: r.width, h: r.height, mon: w.get_monitor()}; }));
})()')"
echo "Two windows rects: $BOTH_JSON"
wait "$APP3" || true
wait "$APP2" || true

# Verify exact restore and overlap avoidance
RECT1_ENV="$RECT1_JSON" BOTH_ENV="$BOTH_JSON" python3 - <<'PY'
import json, os
r1 = json.loads(os.environ["RECT1_ENV"])
rects = json.loads(os.environ["BOTH_ENV"])
assert abs(r1["x"] - 180) <= 2 and abs(r1["y"] - 140) <= 2, f"Position did not restore to (180,140): {r1}"
assert abs(r1["w"] - 720) <= 2 and abs(r1["h"] - 480) <= 2, f"Size did not restore to 720x480: {r1}"
assert len(rects) == 2, f"Expected 2 windows, got {rects}"
assert rects[0]["x"] != rects[1]["x"] or rects[0]["y"] != rects[1]["y"], f"Windows overlapped: {rects}"
for r in rects:
    assert r["x"] >= 0 and r["y"] >= 0 and r["x"] + r["w"] <= 1920 and r["y"] + r["h"] <= 1080, f"Off screen: {r}"
print("Restore & overlap avoidance OK:", rects)
PY

echo "== Testing locked and enabled toggles"
gsettings set org.gnome.shell.extensions.actionbar.window-memory locked true
gsettings set org.gnome.shell.extensions.actionbar.window-memory locked false
gsettings set org.gnome.shell.extensions.actionbar.window-memory enabled false
sleep 0.5
gsettings set org.gnome.shell.extensions.actionbar.window-memory enabled true
sleep 0.5

echo "== Testing 5x repeated enable/disable cycles"
for i in 1 2 3 4 5; do
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Extensions.DisableExtension "$EXT_UUID" >/dev/null
    sleep 0.4
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Extensions.EnableExtension "$EXT_UUID" >/dev/null
    sleep 0.4
done

echo "== Testing lock/unlock session mode transition and monitors-changed"
eval_js 'Main.sessionMode.pushMode("unlock-dialog"); "LOCKED"'
sleep 0.4
eval_js 'Main.sessionMode.popMode("unlock-dialog"); "UNLOCKED"'
sleep 0.4
eval_js 'Main.layoutManager.emit("monitors-changed"); "OK"'
sleep 0.6

echo "== Checking shell log for JS errors and leaked titles"
if grep -E "ActionBar/window-memory" "$WORK/shell.log"; then
    echo "FOUND WINDOW-MEMORY ERROR IN LOG"
    exit 1
fi
if grep -q "SECRET_WIN_TITLE" "$WORK/shell.log"; then
    echo "WINDOW TITLE LEAKED INTO LOG"
    exit 1
fi
if grep -q "LEGACY_SECRET_TITLE" "$WORK/shell.log"; then
    echo "LEGACY TITLE LEAKED INTO LOG"
    exit 1
fi

kill "$SHELL_PID" 2>/dev/null || true
wait "$SHELL_PID" 2>/dev/null || true
echo "PASS: window-memory GNOME 51 headless session test"
SH

chown -R tester:tester "$WORK"
su - tester -c "dbus-run-session -- bash '$WORK/session.sh' '$WORK' '$EXT_UUID'"
echo "--- JS ERROR summary ---"
grep -A2 "JS ERROR" "$WORK/shell.log" || echo "none"
