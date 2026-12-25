#!/bin/sh
# Tries the installed actionbar-enable on settings made up for it, in a folder of their own: nobody's real settings
# are read or changed. Run where the package is installed (the Release workflow does, on Fedora, Ubuntu and Arch).
set -eu
XDG_CONFIG_HOME="$(mktemp -d)"
trap 'rm -rf "$XDG_CONFIG_HOME"' EXIT
export XDG_CONFIG_HOME GSETTINGS_BACKEND=keyfile
unset SUDO_USER

is() { # KEY VALUE
    have="$(gsettings get org.gnome.shell "$1")"
    [ "$have" = "$2" ] || { echo "$3: $1 is $have, not $2" >&2; exit 1; }
}
gsettings set org.gnome.shell enabled-extensions "['dash-to-panel@jderose9.github.com', 'other@example.org', 'deja-window@mcast.gnomext.com']"
gsettings set org.gnome.shell disabled-extensions "['actionbar@djshiye.github.io', 'off@example.org']"
gsettings set org.gnome.shell.extensions.actionbar parts-off "['window-memory']"

actionbar-enable
actionbar-enable >/dev/null     # a second time changes nothing
is enabled-extensions "['other@example.org', 'deja-window@mcast.gnomext.com', 'actionbar@djshiye.github.io']" "turned on"
is disabled-extensions "['off@example.org']" "turned on"

actionbar-enable --remove
is enabled-extensions "['other@example.org', 'deja-window@mcast.gnomext.com', 'dash-to-panel@jderose9.github.com']" "turned off"
is disabled-extensions "['off@example.org']" "turned off"

if actionbar-enable --bogus 2>/dev/null; then echo "a wrong option was accepted" >&2; exit 1; fi
if SUDO_USER=someone actionbar-enable 2>/dev/null; then echo "it ran under sudo" >&2; exit 1; fi
echo "actionbar-enable: ok"
