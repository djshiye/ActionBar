#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Records Everbar on Fedora's GNOME and makes the video and the pictures of the README and the website from it:
#
#   tools/demo-video/make.sh              everything, about 6 minutes
#   tools/demo-video/make.sh pictures     only the pictures, docs/screenshots
#   tools/demo-video/make.sh record       only records the scenes. Each one goes on where the one before ended
#   tools/demo-video/make.sh cut          only cuts the video, from what was recorded before: pages/media/demo.mp4,
#                                         pages/media/demo-poster.jpg and docs/media/demo.webp
#
# Needs the test desktop's image (tests/desktop/Dockerfile.fedora), ffmpeg, rsvg-convert, and python3 with numpy and
# Pillow. What was recorded stays in $WORK.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd) ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=${WORK:-/tmp/everbar-video}
export AB_NAME=${AB_NAME:-everbar-video} AB_OUT=$WORK
desktop() { "$ROOT/tests/desktop/desktop.sh" "$@"; }

# A desktop of 1280x720, on a screen with more pixels than that: start 1920x1080 1.5
start() {
    trap 'desktop stop' EXIT
    # GNOME opens the wallpaper in a sandbox of its own, which a container only allows with --privileged.
    AB_SCREENS=$1 AB_SCALE=$2 AB_RUN_ARGS=--privileged desktop start >/dev/null
    python3 "$HERE/wallpaper.py" "$WORK/wallpaper.png"
    python3 "$HERE/wallpaper.py" "$WORK/wallpaper-light.png" light
    docker exec "$AB_NAME" sh -c 'mkdir -p "$(readlink -m /usr/local)/bin"; cp /src/tools/demo-video/systemd-run /usr/local/bin/'
    docker exec "$AB_NAME" cat /usr/share/fonts/adwaita-sans-fonts/AdwaitaSans-Regular.ttf > "$WORK/font.ttf"
    desktop sh 'bash /src/tools/demo-video/session.sh'
    desktop run "$HERE/scenes.js" >/dev/null
    desktop eval 'demo.prepare()' >/dev/null
}

# Waits until capture.py says so.
says() {
    for _ in $(seq 100); do ! grep -qs "$2" "$WORK/$1.log" || return 0; sleep 0.1; done
    cat "$WORK/$1.log" >&2
    return 1
}

record() {
    local name=$1
    desktop eval "demo.ready('$name')" >/dev/null
    rm -f "$WORK/$name.log"
    desktop sh "python3 /src/tools/demo-video/capture.py /out/$name >/out/$name.log 2>&1 & echo \$! >/out/capture.pid"
    says "$name" RECORDING
    sleep 0.3
    desktop eval "demo.play('$name')" > "$WORK/$name.json"
    desktop sh 'kill -INT $(cat /out/capture.pid)'
    says "$name" SAVED
    echo "recorded: $name"
}

what=${1:-everything}
case $what in everything|pictures)
    start 2560x1440 2
    desktop eval 'demo.showSettings()' > "$WORK/settings.json"
    desktop shot settings >/dev/null
    desktop eval 'demo.showPreviews()' >/dev/null
    desktop shot desktop >/dev/null
    desktop sh "gsettings set org.gnome.desktop.interface color-scheme prefer-light"
    sleep 2
    desktop shot light >/dev/null
    desktop sh "gsettings set org.gnome.desktop.interface color-scheme prefer-dark"
    desktop eval 'demo.showZones()' >/dev/null
    desktop shot snap >/dev/null
    desktop eval 'demo.showMore()' >/dev/null
    desktop shot more >/dev/null
    desktop stop
    python3 "$HERE/pictures.py" "$WORK" "$ROOT/docs/screenshots" ;;
esac
case $what in everything|record)
    start 1920x1080 1.5
    for name in previews extensions snap edges dock memory switches extras; do record "$name"; done ;;
esac
case $what in everything|cut)
    mkdir -p "$ROOT/pages/media" "$ROOT/docs/media"
    python3 "$HERE/cut.py" "$WORK" "$ROOT" ;;
esac
