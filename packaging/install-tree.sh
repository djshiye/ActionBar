#!/bin/sh
# Puts Everbar's files into a package tree: the RPM, the .deb and the Arch package all use it.
#
#   packaging/install-tree.sh SOURCE_DIR DEST_DIR
#
# The extension goes to /usr/share/gnome-shell/extensions as tools/build.sh makes it, with its compiled settings
# schemas. The schemas people and other programs use also go to /usr/share/glib-2.0/schemas, so `gsettings`,
# Everglass and Elite find them (glib compiles that folder when a package is installed: an rpm file trigger, a dpkg
# trigger, a pacman hook). They are only there: GNOME looks in the extension's folder first, so a second copy would
# hide the defaults a system sets for them (defaults-test.sh). The ones for reading the old settings of the extensions
# Everbar takes over from stay inside. everbar-enable goes to /usr/bin.
set -eu
umask 022      # the folders made here get these rights, whatever the builder's own are
src="$1"
dest="$2"
ext="$dest/usr/share/gnome-shell/extensions/everbar@djshiye.github.io"

bash "$src/tools/build.sh" "$ext" >/dev/null
for schema in "$src"/schemas/*.gschema.xml; do
    case "$schema" in *.everbar.old-*) continue ;; esac
    install -Dm644 "$schema" "$dest/usr/share/glib-2.0/schemas/$(basename "$schema")"
    rm "$ext/schemas/$(basename "$schema")"
done
glib-compile-schemas --strict "$ext/schemas"
find "$ext" -type d -exec chmod 755 {} +
find "$ext" -type f -exec chmod 644 {} +

install -Dm755 "$src/packaging/everbar-enable" "$dest/usr/bin/everbar-enable"
