#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Inside the test desktop: the wallpaper, apps and folders of the demo video, and GNOME's screen recording.
E='/org/gnome/desktop/background/'
dconf write "${E}picture-uri" "'file:///out/wallpaper-light.png'"
dconf write "${E}picture-uri-dark" "'file:///out/wallpaper.png'"
dconf write "${E}picture-options" "'zoom'"
gsettings set org.gnome.shell favorite-apps "['org.gnome.Nautilus.desktop','org.gnome.Ptyxis.desktop','org.gnome.Settings.desktop','org.gnome.Software.desktop','org.gnome.SystemMonitor.desktop']"
umask 022
cd ~
rmdir Templates Public 2>/dev/null
mkdir -p Desktop/{Invoices,Trip} Projects Pictures/{Family,Holiday,Screenshots,Work}
echo 'Milk, bread, coffee' > Desktop/Notes.txt
echo 'Rent,900' > Desktop/Budget.csv
cat > .bashrc <<'BASH'
PS1='\[\e[1;34m\]~ \[\e[1;35m\]❯\[\e[0m\] '
printf '\e[1;34m~ \e[1;35m❯\e[0m ls\n'
ls --color=always -C -w 44
BASH
{ pipewire & sleep 1; wireplumber & } >/tmp/pipewire.log 2>&1
nautilus --new-window ~ >/dev/null 2>&1 & sleep 2
nautilus --new-window ~/Pictures >/dev/null 2>&1 & sleep 1
ptyxis --new-window >/dev/null 2>&1 & sleep 3
