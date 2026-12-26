#!/bin/sh
# Tries the installed everbar-enable on settings made up for it, in a folder of their own: nobody's real settings
# are read or changed. Run where the package is installed (the Release workflow does, on Fedora, Ubuntu and Arch).
set -eu
XDG_CONFIG_HOME="$(mktemp -d)"
system="$(mktemp -d)"
trap 'rm -rf "$XDG_CONFIG_HOME" "$system"' EXIT
export XDG_CONFIG_HOME GSETTINGS_BACKEND=keyfile
# Two systems made up for it: a plain one, and one like Ubuntu, whose session turns its dock on by itself, without
# putting it on the list of extensions that are on. What the real one does by itself is left out.
for name in plain ubuntu; do
    mkdir -p "$system/$name/gnome-shell/modes"
    ln -s /usr/share/glib-2.0 "$system/$name/glib-2.0"
done
echo '{"parentMode": "user", "enabledExtensions": ["ubuntu-dock@ubuntu.com", "ding@rastersoft.com"]}' > "$system/ubuntu/gnome-shell/modes/ubuntu.json"
export XDG_DATA_DIRS="$system/plain"
unset SUDO_USER
with_dock() { XDG_DATA_DIRS="$system/ubuntu" everbar-enable "$@"; }

is() { # KEY VALUE
    have="$(gsettings get org.gnome.shell "$1")"
    [ "$have" = "$2" ] || { echo "$3: $1 is $have, not $2" >&2; exit 1; }
}
gsettings set org.gnome.shell enabled-extensions "['dash-to-panel@jderose9.github.com', 'other@example.org', 'deja-window@mcast.gnomext.com']"
gsettings set org.gnome.shell disabled-extensions "['everbar@djshiye.github.io', 'off@example.org']"
gsettings set org.gnome.shell.extensions.everbar parts-off "['keep-awake', 'system-monitor', 'desktop-icons', 'window-memory']"

everbar-enable
everbar-enable >/dev/null     # a second time changes nothing
is enabled-extensions "['other@example.org', 'deja-window@mcast.gnomext.com', 'everbar@djshiye.github.io']" "turned on"
is disabled-extensions "['off@example.org']" "turned on"

everbar-enable --remove
is enabled-extensions "['other@example.org', 'deja-window@mcast.gnomext.com', 'dash-to-panel@jderose9.github.com']" "turned off"
is disabled-extensions "['off@example.org']" "turned off"

with_dock
with_dock >/dev/null
is enabled-extensions "['other@example.org', 'deja-window@mcast.gnomext.com', 'everbar@djshiye.github.io']" "with Ubuntu's dock"
is disabled-extensions "['off@example.org', 'ubuntu-dock@ubuntu.com']" "with Ubuntu's dock"
with_dock --remove
is enabled-extensions "['other@example.org', 'deja-window@mcast.gnomext.com', 'dash-to-panel@jderose9.github.com']" "Ubuntu's dock back"
is disabled-extensions "['off@example.org']" "Ubuntu's dock back"
# A dock the person had turned off themselves stays off.
gsettings set org.gnome.shell disabled-extensions "['ubuntu-dock@ubuntu.com']"
with_dock; with_dock --remove
is disabled-extensions "['ubuntu-dock@ubuntu.com']" "a dock that was off"

if everbar-enable --bogus 2>/dev/null; then echo "a wrong option was accepted" >&2; exit 1; fi
if SUDO_USER=someone everbar-enable 2>/dev/null; then echo "it ran under sudo" >&2; exit 1; fi
echo "everbar-enable: ok"
