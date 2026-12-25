#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Real headless GNOME Shell 51 integration test for ActionBar desktop-tweaks.
# Run inside the Fedora 45 / GNOME Shell 51 container (actionbar-gnome51-test):
#   docker run --rm -v "$PWD:/src:ro" actionbar-gnome51-test bash /src/desktop-tweaks/tests/test_gnome51_session.sh
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d /tmp/ab-dt-test.XXXXXX)"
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

# Seed legacy Just Perfection dconf values (NO Just Perfection extension/schema installed)
dconf load /org/gnome/shell/extensions/just-perfection/ <<'EOF'
[/]
workspace-wrap-around=true
panel-button-padding-size=10
activities-button=false
EOF

# Leave extension disabled initially so we can capture the pristine GNOME 51 baseline!
gsettings set org.gnome.shell.extensions.actionbar parts-off "['bar', 'window-memory']"
gsettings set org.gnome.shell disable-user-extensions false
gsettings set org.gnome.shell enabled-extensions "[]"

gnome-shell --headless --wayland --no-x11 --unsafe-mode \
    --virtual-monitor 1920x1080 \
    > "$WORK/shell.log" 2>&1 &
SHELL_PID=$!

for _ in $(seq 1 160); do
    if gdbus call --session --dest org.freedesktop.DBus --object-path /org/freedesktop/DBus \
        --method org.freedesktop.DBus.NameHasOwner org.gnome.Shell 2>/dev/null | grep -q true; then
        break
    fi
    sleep 0.25
done
sleep 2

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
s = m.group(1).replace("\\\\", "\\")
if s.startswith('"') and s.endswith('"'):
    s = json.loads(s)
print(s)
PY
}

# Save baseline method references for exact identity comparison after disable().
eval_js 'globalThis.__abOrigRefs = null;
import("resource:///org/gnome/shell/ui/main.js").then(async Main => {
    const Dash = await import("resource:///org/gnome/shell/ui/dash.js");
    const Meta = (await import("gi://Meta")).default;
    const Search = await import("resource:///org/gnome/shell/ui/search.js");
    const WP = await import("resource:///org/gnome/shell/ui/windowPreview.js");
    const controlsProto = Object.getPrototypeOf(Main.overview._overview.controls.layout_manager);
    globalThis.__abOrigRefs = {
        updateBoxes: Object.getPrototypeOf(Main.layoutManager)._updateBoxes,
        showOsd: Main.osdWindowManager._showOsdWindow,
        showNotif: Main.messageTray._showNotification,
        adjustDash: Dash.Dash.prototype._adjustIconSize,
        getNeighbor: Meta.Workspace.prototype.get_neighbor,
        maxSearch: Search.ListSearchResults.prototype._getMaxDisplayedResults,
        canClose: WP.WindowPreview.prototype._windowCanClose,
        computeWs: controlsProto._computeWorkspacesBoxForState,
    };
}); "OK"' >/dev/null
sleep 0.3

# Store snapshot helper on globalThis (sync eval wrapper via idle promise)
eval_js 'globalThis.__abSnap = null; globalThis.__abSnapErr = null;
globalThis.__abTakeSnap = () => {
    globalThis.__abSnap = null;
    globalThis.__abSnapErr = null;
    import("resource:///org/gnome/shell/ui/main.js").then(async Main => {
        const St = (await import("gi://St")).default;
        const Dash = await import("resource:///org/gnome/shell/ui/dash.js");
        const Meta = (await import("gi://Meta")).default;
        const Search = await import("resource:///org/gnome/shell/ui/search.js");
        const WP = await import("resource:///org/gnome/shell/ui/windowPreview.js");
        const controlsProto = Object.getPrototypeOf(Main.overview._overview.controls.layout_manager);
        const orig = globalThis.__abOrigRefs;
        const dm = Main.panel.statusArea.dateMenu;
        const qs = Main.panel.statusArea.quickSettings;
        const calCol = dm?._calendar?.get_parent();
        const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
        const osd = Main.osdWindowManager._osdWindows?.[0];
        globalThis.__abSnap = JSON.stringify({
            panelVisible: Main.layoutManager.panelBox.visible,
            panelX: Main.layoutManager.panelBox.x,
            panelY: Main.layoutManager.panelBox.y,
            panelStyle: Main.panel.get_style(),
            activitiesVis: Main.panel.statusArea.activities?.container?.visible,
            clockVis: dm?.container?.visible,
            clockInLeft: Main.panel._leftBox.get_children().includes(dm?.container),
            clockInCenter: Main.panel._centerBox.get_children().includes(dm?.container),
            clockInRight: Main.panel._rightBox.get_children().includes(dm?.container),
            a11yVis: Main.panel.statusArea.a11y?.container?.visible,
            kbVis: Main.panel.statusArea.keyboard?.container?.visible,
            qsVis: qs?.container?.visible,
            powerVis: qs?._system?.visible,
            notifDotVis: dm?._indicator?.visible,
            worldClockVis: dm?._clocksItem?.visible,
            weatherVis: dm?._weatherItem?.visible,
            calendarVis: dm?._calendar?.visible,
            eventsVis: dm?._eventsItem?.visible,
            calFirstClass: calCol?.get_first_child()?.get_style_class_name() ?? "",
            calLastClass: calCol?.get_last_child()?.get_style_class_name() ?? "",
            dashVis: Main.overview.dash?.visible,
            dashIconSize: Main.overview.dash?.iconSize,
            showAppsVis: Main.overview.dash?._showAppsIcon?.visible,
            searchVis: Main.overview._overview.controls._searchEntryBin.visible,
            slowDown: St.Settings.get().slow_down_factor,
            enableAnims: St.Settings.get().enable_animations,
            bannerAlign: Main.messageTray.bannerAlignment,
            bannerYAlign: Main.messageTray._bannerBin.y_align,
            osdX: osd?.x_align ?? null,
            osdY: osd?.y_align ?? null,
            uiClasses: (Main.uiGroup.get_style_class_name() ?? "").split(" ").filter(c => c.startsWith("actionbar-dt-")).sort(),
            dtStylesheets: theme.get_custom_stylesheets().filter(f => f.get_path().includes("desktop-tweaks")).length,
            updateBoxesOrig: Object.getPrototypeOf(Main.layoutManager)._updateBoxes === orig.updateBoxes,
            showOsdOrig: Main.osdWindowManager._showOsdWindow === orig.showOsd,
            showNotifOrig: Main.messageTray._showNotification === orig.showNotif,
            adjustDashOrig: Dash.Dash.prototype._adjustIconSize === orig.adjustDash,
            getNeighborOrig: Meta.Workspace.prototype.get_neighbor === orig.getNeighbor,
            maxSearchOrig: Search.ListSearchResults.prototype._getMaxDisplayedResults === orig.maxSearch,
            canCloseOrig: WP.WindowPreview.prototype._windowCanClose === orig.canClose,
            computeWsOrig: controlsProto._computeWorkspacesBoxForState === orig.computeWs,
        });
    }).catch(e => { globalThis.__abSnapErr = String(e); });
    return "STARTED";
}; "OK"' >/dev/null

take_snap() {
    eval_js 'globalThis.__abTakeSnap()' >/dev/null
    for _ in $(seq 1 30); do
        local s
        s="$(eval_js_json 'globalThis.__abSnap ?? (globalThis.__abSnapErr ? "ERR:" + globalThis.__abSnapErr : "PENDING")')"
        if [ "$s" != "PENDING" ]; then
            echo "$s"
            return 0
        fi
        sleep 0.15
    done
    echo "TIMEOUT" >&2
    return 1
}

echo "== Capturing pristine GNOME Shell 51.2 baseline"
BASELINE="$(take_snap)"
echo "Baseline: $BASELINE"

echo "== Enabling ActionBar (desktop-tweaks only)"
gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
    --method org.gnome.Shell.Extensions.EnableExtension "$EXT_UUID" >/dev/null
sleep 1.2

info="$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
    --method org.gnome.Shell.Extensions.GetExtensionInfo "$EXT_UUID")"
echo "Extension info: $info"
echo "$info" | grep -q "'state': <1"

echo "== Verifying legacy Just Perfection import without JP schema"
IMP_WRAP="$(gsettings get org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-wrap-around)"
IMP_PAD="$(gsettings get org.gnome.shell.extensions.actionbar.desktop-tweaks panel-button-padding-size)"
IMP_ACT="$(gsettings get org.gnome.shell.extensions.actionbar.desktop-tweaks activities-button)"
IMP_MARK="$(gsettings get org.gnome.shell.extensions.actionbar.desktop-tweaks imported-from)"
echo "Imported: wrap=$IMP_WRAP pad=$IMP_PAD activities=$IMP_ACT marker=$IMP_MARK"
[ "$IMP_WRAP" = "true" ]
[ "$IMP_PAD" = "10" ]
[ "$IMP_ACT" = "false" ]
[ "$IMP_MARK" = "'just-perfection'" ]
# Legacy key untouched
[ "$(dconf read /org/gnome/shell/extensions/just-perfection/activities-button)" = "false" ]

ACTIVE_SNAP="$(take_snap)"
echo "Active snapshot: $ACTIVE_SNAP"
ACTIVE_ENV="$ACTIVE_SNAP" python3 - <<'PY'
import json, os
s = json.loads(os.environ["ACTIVE_ENV"])
assert s["activitiesVis"] is False, f"activities-button should be hidden: {s}"
assert "actionbar-dt-theme" in s["uiClasses"], f"theme class should be active: {s}"
assert "actionbar-dt-panel-btn-pad-9" in s["uiClasses"], f"pad class should be active: {s}"
assert s["dtStylesheets"] == 1, f"stylesheet should be loaded once: {s}"
print("Initial imported tweaks verified OK")
PY

echo "== Exercising tweaks across EVERY category live"
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks top-panel-position 1
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel-size 40
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel-icon-size 20
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel-indicator-padding-size 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks clock-menu-position 1
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks clock-menu-position-offset 1
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks invert-calendar-column-items true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks calendar false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks weather false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks world-clock false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks events-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks quick-settings-dark-mode false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks quick-settings-night-light false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks quick-settings-do-not-disturb false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks quick-settings-backlight false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks quick-settings-airplane-mode false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks dash false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks dash-icon-size 32
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks dash-separator false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks dash-app-running false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks show-apps-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks search false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks type-to-search false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks max-displayed-search-results 3
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-switcher-size 12
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspaces-in-app-grid false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-background-corner-size 16
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-peek false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-thumbnail-to-main-view true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks controls-manager-spacing-size 24
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-picker-icon false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-preview-caption false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-preview-close-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks animation 0
sleep 0.3
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks animation 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks overlay-key false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks double-super-to-appgrid false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-demands-attention-focus true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-maximized-on-create true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-popup false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks osd false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks osd-position 8
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks notification-banner-position 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks switcher-popup-delay false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks alt-tab-window-preview-size 256
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks alt-tab-small-icon-size 64
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks alt-tab-icon-size 64
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks background-menu false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks ripple-box false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-menu false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-menu-take-screenshot-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks looking-glass-width 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks looking-glass-height 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks accent-color-icon true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel-in-overview false
sleep 0.6

STRESSED_SNAP="$(take_snap)"
echo "Stressed snapshot: $STRESSED_SNAP"
STRESSED_ENV="$STRESSED_SNAP" python3 - <<'PY'
import json, os
s = json.loads(os.environ["STRESSED_ENV"])
assert s["panelVisible"] is False, f"panel should be hidden: {s}"
assert s["panelY"] > 0, f"panel should be moved to bottom: {s}"
assert s["clockInRight"] is True, f"clock should be in right box: {s}"
assert s["dashVis"] is False, f"dash should be hidden: {s}"
assert s["searchVis"] is False, f"search should be hidden: {s}"
assert abs(s["slowDown"] - 0.75) < 0.01, f"animation=5 should set slow_down_factor=0.75: {s}"
assert s["updateBoxesOrig"] is False, f"_updateBoxes should be overridden: {s}"
assert s["showOsdOrig"] is False, f"_showOsdWindow should be overridden: {s}"
assert s["showNotifOrig"] is False, f"_showNotification should be overridden: {s}"
assert s["adjustDashOrig"] is False, f"Dash._adjustIconSize should be overridden: {s}"
assert s["getNeighborOrig"] is False, f"Workspace.get_neighbor should be overridden: {s}"
assert s["maxSearchOrig"] is False, f"ListSearchResults._getMaxDisplayedResults should be overridden: {s}"
assert s["canCloseOrig"] is False, f"WindowPreview._windowCanClose should be overridden: {s}"
assert s["computeWsOrig"] is False, f"ControlsManagerLayout._computeWorkspacesBoxForState should be overridden: {s}"
assert "actionbar-dt-accent-color-icon" in s["uiClasses"]
print("All stressed tweak assertions OK")
PY

echo "== Verifying overlay-key blocking while disabled"
eval_js 'import("resource:///org/gnome/shell/ui/main.js").then(M => { M.overview.hide(); }); "HIDING"' >/dev/null
sleep 0.5
eval_js 'global.display.emit("overlay-key"); "EMITTED"' >/dev/null
sleep 0.3
eval_js 'globalThis.__ovVis = null; import("resource:///org/gnome/shell/ui/main.js").then(M => { globalThis.__ovVis = String(M.overview.visible); }); "OK"' >/dev/null
sleep 0.2
OV_VIS="$(eval_js_json 'globalThis.__ovVis')"
echo "Overview visible after overlay-key emit while blocked: $OV_VIS"
[ "$OV_VIS" = "false" ]

echo "== Verifying live individual tweak turn-off restores GNOME baseline"
for k in \
    workspace-wrap-around \
    panel-button-padding-size \
    activities-button \
    top-panel-position \
    panel-size \
    panel-icon-size \
    panel-indicator-padding-size \
    clock-menu-position \
    clock-menu-position-offset \
    invert-calendar-column-items \
    calendar \
    weather \
    world-clock \
    events-button \
    quick-settings-dark-mode \
    quick-settings-night-light \
    quick-settings-do-not-disturb \
    quick-settings-backlight \
    quick-settings-airplane-mode \
    dash \
    dash-icon-size \
    dash-separator \
    dash-app-running \
    show-apps-button \
    search \
    type-to-search \
    max-displayed-search-results \
    workspace \
    workspace-switcher-size \
    workspaces-in-app-grid \
    workspace-background-corner-size \
    workspace-peek \
    workspace-thumbnail-to-main-view \
    controls-manager-spacing-size \
    window-picker-icon \
    window-preview-caption \
    window-preview-close-button \
    animation \
    overlay-key \
    double-super-to-appgrid \
    window-demands-attention-focus \
    window-maximized-on-create \
    workspace-popup \
    osd \
    osd-position \
    notification-banner-position \
    switcher-popup-delay \
    alt-tab-window-preview-size \
    alt-tab-small-icon-size \
    alt-tab-icon-size \
    background-menu \
    ripple-box \
    window-menu \
    window-menu-take-screenshot-button \
    looking-glass-width \
    looking-glass-height \
    accent-color-icon \
    panel \
    panel-in-overview; do
    gsettings reset org.gnome.shell.extensions.actionbar.desktop-tweaks "$k"
done
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks theme false
sleep 0.6

TURNED_OFF_SNAP="$(take_snap)"
echo "Turned-off snapshot: $TURNED_OFF_SNAP"
BASE_ENV="$BASELINE" OFF_ENV="$TURNED_OFF_SNAP" python3 - <<'PY'
import json, os
base = json.loads(os.environ["BASE_ENV"])
off = json.loads(os.environ["OFF_ENV"])
diffs = []
for k in sorted(base.keys()):
    if k == "dtStylesheets":
        if off[k] != 1:
            diffs.append((k, 1, off[k]))
        continue
    if base[k] != off[k]:
        diffs.append((k, base[k], off[k]))
assert not diffs, f"Baseline mismatch after live tweak turn-off: {diffs}"
print("Live turn-off baseline restoration verified OK across all", len(base), "properties!")
PY

echo "== Re-enabling representative stressed tweaks before lifecycle tests"
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks top-panel-position 1
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel-size 40
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks clock-menu-position 1
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks invert-calendar-column-items true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks activities-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks events-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks calendar false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks dash false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks dash-icon-size 32
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks search false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks animation 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks overlay-key false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks osd false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks osd-position 8
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks notification-banner-position 5
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspace-wrap-around true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks max-displayed-search-results 3
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks window-preview-close-button false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks workspaces-in-app-grid false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks controls-manager-spacing-size 24
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks panel-in-overview false
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks theme true
gsettings set org.gnome.shell.extensions.actionbar.desktop-tweaks accent-color-icon true
sleep 0.4

echo "== Testing 5x repeated enable/disable cycles"
for i in 1 2 3 4 5; do
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Extensions.DisableExtension "$EXT_UUID" >/dev/null
    sleep 0.35
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Extensions.EnableExtension "$EXT_UUID" >/dev/null
    sleep 0.35
done

echo "== Testing lock/unlock transition and monitors-changed"
eval_js 'Main.sessionMode.pushMode("unlock-dialog"); "LOCKED"' >/dev/null
sleep 0.35
eval_js 'Main.sessionMode.popMode("unlock-dialog"); "UNLOCKED"' >/dev/null
sleep 0.35
eval_js 'Main.layoutManager.emit("monitors-changed"); "OK"' >/dev/null
sleep 0.5

echo "== Disabling ActionBar and asserting 100% exact restoration to GNOME 51 baseline"
gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
    --method org.gnome.Shell.Extensions.DisableExtension "$EXT_UUID" >/dev/null
sleep 0.8

RESTORED="$(take_snap)"
echo "Restored: $RESTORED"
BASE_ENV="$BASELINE" REST_ENV="$RESTORED" python3 - <<'PY'
import json, os
base = json.loads(os.environ["BASE_ENV"])
rest = json.loads(os.environ["REST_ENV"])
diffs = []
for k in sorted(base.keys()):
    if base[k] != rest[k]:
        diffs.append((k, base[k], rest[k]))
assert not diffs, f"Baseline mismatch after disable(): {diffs}"
print("100% exact baseline restoration verified across all", len(base), "properties!")
PY

echo "== Verifying overlay-key works again after disable()"
eval_js 'import("resource:///org/gnome/shell/ui/main.js").then(M => { M.overview.hide(); }); "HIDING"' >/dev/null
sleep 0.4
eval_js 'global.display.emit("overlay-key"); "EMITTED"' >/dev/null
sleep 0.4
eval_js 'globalThis.__ovAfter = null; import("resource:///org/gnome/shell/ui/main.js").then(M => { globalThis.__ovAfter = String(M.overview.visible); }); "OK"' >/dev/null
sleep 0.2
OV_AFTER="$(eval_js_json 'globalThis.__ovAfter')"
echo "Overview visible after overlay-key emit post-disable: $OV_AFTER"
[ "$OV_AFTER" = "true" ]

echo "== Checking shell log for desktop-tweaks errors"
if grep -E "ActionBar/desktop-tweaks" "$WORK/shell.log"; then
    echo "FOUND DESKTOP-TWEAKS ERROR IN LOG"
    exit 1
fi

kill "$SHELL_PID" 2>/dev/null || true
wait "$SHELL_PID" 2>/dev/null || true
echo "PASS: desktop-tweaks GNOME 51 headless session test"
SH

chown -R tester:tester "$WORK"
su - tester -c "dbus-run-session -- bash '$WORK/session.sh' '$WORK' '$EXT_UUID'"
echo "--- JS ERROR summary ---"
grep -A2 "JS ERROR" "$WORK/shell.log" || echo "none"
