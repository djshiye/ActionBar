#!/bin/bash
# ActionBar together with the rest of the Elite stack: Everglass, Spawn and Tray Icons, on two screens at 125 %, with
# Elite's settings for the four extensions ActionBar takes over from. Needs Elite and fedora-glass next to this
# folder (or AB_ELITE, AB_GLASS, AB_SPAWN), and Dockerfile.fedora built.
#
#   tests/desktop/stack.sh start            two logins, and Everglass applied, as on a PC that just got it
#   tests/desktop/stack.sh apply            apply Everglass again after a change in its folder
#   tests/desktop/stack.sh restart|run|shot|log|stop…    as desktop.sh
#
# AB_USER_THEME: a folder with GNOME's user-theme extension, if the image has none. Everglass's menus need it.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
NEXT=$(cd "$HERE/../../.." && pwd)
ELITE=${AB_ELITE:-$NEXT/Elite} GLASS=${AB_GLASS:-$NEXT/fedora-glass}
export AB_NAME=stack AB_OUT=${AB_OUT:-/tmp/actionbar-stack} AB_SCREENS=${AB_SCREENS:-1920x1080 1920x1080} AB_SCALE=${AB_SCALE:-1.25}
export AB_RUN_ARGS="-v $ELITE:/elite:ro -v ${AB_SPAWN:-$ELITE/vendor/spawn}:/spawn:ro -v $GLASS:/glass:ro ${AB_USER_THEME:+-v $AB_USER_THEME:/user-theme:ro}"
desktop() { "$HERE/desktop.sh" "$@"; }
apply() { desktop sh 'rm -rf ~/glass; cp -r /glass ~/glass; cd ~/glass; PYTHONDONTWRITEBYTECODE=1 python3 -m everglass apply 2>&1 | grep -v skipped'; }

case ${1:-} in
start)
    mkdir -p "$AB_OUT"
    # Each file says in a comment which part of dconf it is for.
    for name in dash-to-panel just-perfection deja-window extension-list; do
        sed -n 's|^# path: /\(.*\)/$|[\1]|p' "$ELITE/modules/$name/defaults.ini"
        grep -v '^#\|^\[/\]' "$ELITE/modules/$name/defaults.ini"
    done > "$AB_OUT/settings.ini"
    desktop start
    desktop sh 'E=~/.local/share/gnome-shell/extensions
        cp -r /spawn "$E/spawn@djshiye.github.io"; cp -r "/elite/vendor/trayicons/trayicons@djshiye.github.io" "$E/"
        [ ! -d /user-theme ] || cp -r /user-theme "$E/user-theme@gnome-shell-extensions.gcampax.github.com"
        for d in "$E"/*/schemas; do glib-compile-schemas "$d"; done
        for m in spawn trayicons; do grep -v "^#" "/elite/modules/$m/defaults.ini" | dconf load "/org/gnome/shell/extensions/$m/"; done
        gsettings set org.gnome.shell enabled-extensions "[\"actionbar@djshiye.github.io\", \"trayicons@djshiye.github.io\", \"spawn@djshiye.github.io\"]"
        mkdir -p ~/.config/liquid-glass
        echo "{\"overview_off\": true, \"start_on_desktop\": true, \"glass_quality\": \"full\"}" > ~/.config/liquid-glass/settings.json'
    desktop restart
    apply; desktop restart; apply ;;     # the glass itself starts at the next login
apply) apply ;;
*) desktop "$@" ;;
esac
