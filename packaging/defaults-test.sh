#!/bin/sh
# A system can set defaults of its own for Everbar's settings, with a schema override in /usr/share/glib-2.0/schemas
# (Elite does). GNOME looks for settings in the extension's own folder first, so whatever is found there hides them.
# This checks that they reach every part of Everbar. Nobody's real settings are read or changed.
#
#   packaging/defaults-test.sh [DIR]     DIR: a folder that install-tree.sh filled; without it, the installed package
set -eu
root="${1:-}"
schemas="$root/usr/share/glib-2.0/schemas"
own="$root/usr/share/gnome-shell/extensions/everbar@djshiye.github.io/schemas"
everbar=org.gnome.shell.extensions.everbar
system="$(mktemp -d)"
trap 'rm -rf "$system"' EXIT
mkdir -p "$system/with/glib-2.0/schemas" "$system/without"
cp "$schemas/$everbar"*.gschema.xml "$system/with/glib-2.0/schemas/"
printf '[%s]\npanel-size=31\n' "$everbar" > "$system/with/glib-2.0/schemas/zz-test.gschema.override"
glib-compile-schemas --strict "$system/with/glib-2.0/schemas"
export GSETTINGS_BACKEND=memory XDG_DATA_HOME="$system/without"

# As the extension, its settings window and the desktop icons do: their own folder first, then the system's.
have="$(XDG_DATA_DIRS="$system/with" gsettings --schemadir "$own" get $everbar panel-size)"
[ "$have" = 31 ] || { echo "the system's default for panel-size is 31, but Everbar gets $have" >&2; exit 1; }
for file in "$schemas/$everbar"*.gschema.xml; do
    id="$(basename "$file" .gschema.xml)"
    XDG_DATA_DIRS="$system/with" gsettings --schemadir "$own" list-keys "$id" >/dev/null
    if XDG_DATA_DIRS="$system/without" gsettings --schemadir "$own" list-keys "$id" >/dev/null 2>&1; then
        echo "$id is in the extension's own folder too, and hides the system's defaults" >&2; exit 1
    fi
done
# The ones for reading the old settings of the extensions Everbar takes over from are only there.
for old in dash-to-panel just-perfection deja-window extension-list; do
    XDG_DATA_DIRS="$system/without" gsettings --schemadir "$own" list-keys "$everbar.old-$old" >/dev/null
done
echo "the system's own defaults: ok"
