#!/bin/bash
# Inside the test container, as the user "dino": a session bus, GNOME settings, then GNOME Shell
# without a screen. desktop.sh starts it; see there.
set -u
export HOME=/home/dino USER=dino XDG_RUNTIME_DIR=/run/user/1000 XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=GNOME
export GSK_RENDERER=cairo GDK_DISABLE=vulkan LIBGL_ALWAYS_SOFTWARE=1 NO_AT_BRIDGE=1 DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus
UUID=actionbar@djshiye.github.io
EXT=$HOME/.local/share/gnome-shell/extensions
mkdir -p "$EXT" "$HOME"/{Desktop,Documents,Downloads,Music,Pictures,Videos}
[ -S "$XDG_RUNTIME_DIR/bus" ] || dbus-daemon --session --address="$DBUS_SESSION_BUS_ADDRESS" --fork

# Three small apps of our own, so a test doesn't wait for real ones to start.
mkdir -p "$HOME/.local/share/applications"
while read -r id name icon; do
    printf '[Desktop Entry]\nType=Application\nName=%s\nExec=gjs -m /src/tests/desktop/container/window.js %s\nIcon=%s\nActions=new;\n\n[Desktop Action new]\nName=New Window\nExec=gjs -m /src/tests/desktop/container/window.js %s\n' \
        "$name" "$id" "$icon" "$id" > "$HOME/.local/share/applications/$id.desktop"
done <<'APPS'
org.test.One One org.gnome.Settings
org.test.Two Two org.gnome.Extensions
org.test.Three Three org.gnome.Tecla
APPS

# In an image with the package installed (see docs/BAR.md), that is what runs.
PACKAGED=$([ ! -d "/usr/share/gnome-shell/extensions/$UUID" ] || echo yes)
install_extension() {
    [ -z "$PACKAGED" ] || return 0
    rm -rf "${EXT:?}/$UUID"
    cp -r "/src/dist/$UUID" "$EXT/$UUID"
}

start_shell() {
    install_extension
    local screens=()
    for s in ${AB_SCREENS:-1920x1080}; do screens+=(--virtual-monitor "$s"); done
    gnome-shell --headless "${screens[@]}" --unsafe-mode --wayland > /out/shell.log 2>&1 &
    SHELL_PID=$!
    export WAYLAND_DISPLAY=wayland-0
    for n in $(seq 60); do
        gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell -m org.gnome.Shell.Eval \
            'Main.layoutManager._startingUp ? 0 : 1' 2>/dev/null | grep -q "'1'" && break
        sleep 0.5
        [ "$n" != 60 ] || echo "STUCK: GNOME Shell never finished starting" >> /out/shell.log
    done
    [ "${AB_SCALE:-1}" = 1 ] || python3 /src/tests/desktop/container/scale.py "$AB_SCALE" > /out/scale.txt 2>&1
}

gsettings set org.gnome.desktop.interface color-scheme prefer-dark
gsettings set org.gnome.desktop.interface clock-format 24h
gsettings set org.gnome.desktop.background picture-options none
gsettings set org.gnome.desktop.background color-shading-type vertical
gsettings set org.gnome.desktop.background primary-color '#3b5b8c'
gsettings set org.gnome.desktop.background secondary-color '#8c4a7a'
gsettings set org.gnome.desktop.session idle-delay 0
gsettings set org.gnome.mutter experimental-features "['scale-monitor-framebuffer']"
gsettings set org.gnome.shell welcome-dialog-last-shown-version '999'
gsettings set org.gnome.shell favorite-apps "['org.gnome.Nautilus.desktop','org.gnome.Ptyxis.desktop','org.test.One.desktop','org.test.Two.desktop']"
if [ -n "$PACKAGED" ]; then
    gsettings set org.gnome.shell enabled-extensions "['dash-to-panel@jderose9.github.com']"
    actionbar-enable > /out/enable.txt 2>&1
else
    gsettings set org.gnome.shell enabled-extensions "['$UUID']"
fi
[ ! -f /out/settings.ini ] || dconf load / < /out/settings.ini

trap 'kill "$SHELL_PID"; wait "$SHELL_PID"; rm -f "$XDG_RUNTIME_DIR"/wayland-0*; start_shell; echo RESTARTED >> /out/state' USR1
start_shell
echo $$ > /out/session.pid
echo READY > /out/state
while :; do sleep 1000 & wait $!; done
