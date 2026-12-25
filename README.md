<p align="center">
  <img src="pages/icon.svg" alt="" width="104">
</p>

<h1 align="center">ActionBar</h1>

<p align="center">
  <strong>One bar for your apps, windows and system menus.</strong><br>
  A GNOME bar that looks good from the start, written from scratch.
</p>

<p align="center">
  GNOME Shell 51 &nbsp;|&nbsp; Fedora · Ubuntu · Arch &nbsp;|&nbsp; signed packages &nbsp;|&nbsp; GPL-2.0-or-later
</p>

<p align="center">
  <a href="#install"><strong>Install</strong></a> ·
  <a href="#why-actionbar">Why ActionBar</a> ·
  <a href="#settings">Settings</a> ·
  <a href="https://djshiye.github.io/ActionBar/">Website</a>
</p>

<p align="center">
  <a href="pages/media/demo.mp4"><img src="docs/media/demo.webp" alt="ActionBar in use: live window previews, moving an app along the bar, turning an extension on and off, the bar on all four edges and as a floating bar, and a window coming back where it was" width="100%"></a>
</p>

ActionBar takes over from four extensions: Dash to Panel, Just Perfection, Deja Window and Extension List. The
first time it runs, it brings their settings over by itself. It only reads them, so they stay as they were.

## Why ActionBar

<table>
  <tr><td><strong>Put it where you like</strong></td><td>Any screen edge, on your main screen or on every screen, with its own size, length and order on each one. It can hide when you don't need it.</td></tr>
  <tr><td><strong>Your windows at a glance</strong></td><td>Point at an app to see live previews of its windows, and hold on one to peek at it. The bar shows just icons; a switch gives each window a button with its name. Badges and progress show on the icons.</td></tr>
  <tr><td><strong>Quick to use</strong></td><td>Super and a number key (1 to 9) opens that app, and again picks one of its windows. Drag an app off the bar to unpin it. Drag a file over an app to bring its window up. The overview opens on the screen you clicked. Right-click an app or the bar for a menu.</td></tr>
  <tr><td><strong>Desktop tweaks</strong></td><td>Show, hide or move parts of GNOME.</td></tr>
  <tr><td><strong>Window memory</strong></td><td>Windows open at the size and place you left them, with places of their own for each set of screens. Make rules by app or window title, lock a layout, and put all windows back with one shortcut.</td></tr>
  <tr><td><strong>Extension menu</strong></td><td>Turn your GNOME extensions on and off from the main bar, open their settings, or remove one. Type to find it.</td></tr>
  <tr><td><strong>Four parts, four switches</strong></td><td>The bar, the desktop tweaks, window memory and the extension menu each turn on and off under Settings > More. A fault in one doesn't take the others down. While another extension that does the same job is on, that part waits, and Settings offers to turn the other one off.</td></tr>
  <tr><td><strong>Good company</strong></td><td>Made to sit with <a href="https://github.com/djshiye/fedora-glass">Everglass</a> (the glass look), <a href="https://github.com/djshiye/spawn">Spawn</a> (the app menu) and <a href="https://github.com/djshiye/trayicons">Tray Icons</a>. It will be part of <a href="https://github.com/djshiye/Elite">Elite</a>.</td></tr>
  <tr><td><strong>Private</strong></td><td>ActionBar doesn't use the network. Window memory keeps app names and where their windows were. It never keeps a window's title, except one you make a rule for.</td></tr>
</table>

<p align="center">
  <img src="docs/screenshots/desktop.webp" alt="A dark GNOME desktop with ActionBar along the bottom, showing live previews of two Files windows" width="49%">
  <img src="docs/screenshots/light.webp" alt="The same desktop in the light style: the bar and the previews are light too" width="49%">
</p>

## Install

Not released yet: the commands on the install page work from the first release on.

ActionBar needs **GNOME Shell 51**. Pick your Linux, copy the block and paste it into a terminal. From then on,
your normal system update brings new versions.

**Fedora**

```sh
k=$(mktemp) && curl -fsSLo "$k" https://djshiye.github.io/ActionBar/RPM-GPG-KEY-actionbar &&
{ [ "$(gpg --show-keys --with-colons "$k" | awk -F: '$1 == "pub" { getline; print $10 }')" = D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 ] || { echo "Stopped: not the ActionBar key."; false; }; } &&
sudo install -Dm644 "$k" /etc/pki/rpm-gpg/RPM-GPG-KEY-actionbar && sudo rpm --import "$k" &&
printf '[actionbar-setup]\nname=ActionBar\nbaseurl=https://djshiye.github.io/ActionBar/rpms/\nincludepkgs=actionbar\ngpgcheck=1\nrepo_gpgcheck=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-actionbar\nmetadata_expire=1h\n' | sudo tee /etc/yum.repos.d/actionbar-setup.repo >/dev/null &&
sudo dnf install actionbar
sudo rm -f /etc/yum.repos.d/actionbar-setup.repo
```

**Ubuntu and Debian**

```sh
k=$(mktemp) && wget -qO "$k" https://djshiye.github.io/ActionBar/RPM-GPG-KEY-actionbar &&
{ [ "$(gpg --show-keys --with-colons "$k" | awk -F: '$1 == "pub" { getline; print $10 }')" = D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 ] || { echo "Stopped: not the ActionBar key."; false; }; } &&
sudo install -Dm644 "$k" /usr/share/keyrings/actionbar.asc &&
printf 'Types: deb\nURIs: https://djshiye.github.io/ActionBar/apt/\nSuites: ./\nSigned-By: /usr/share/keyrings/actionbar.asc\n' | sudo tee /etc/apt/sources.list.d/actionbar-setup.sources >/dev/null &&
sudo apt update && sudo apt install actionbar
sudo rm -f /etc/apt/sources.list.d/actionbar-setup.sources
```

**Arch Linux**

```sh
k=$(mktemp) && curl -fsSLo "$k" https://djshiye.github.io/ActionBar/RPM-GPG-KEY-actionbar &&
{ [ "$(gpg --show-keys --with-colons "$k" | awk -F: '$1 == "pub" { getline; print $10 }')" = D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 ] || { echo "Stopped: not the ActionBar key."; false; }; } &&
sudo pacman-key --add "$k" &&
sudo pacman-key --lsign-key D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 &&
{ grep -q '^\[actionbar\]' /etc/pacman.conf || printf '\n[actionbar]\nSigLevel = Required DatabaseRequired\nServer = https://djshiye.github.io/ActionBar/arch\n' | sudo tee -a /etc/pacman.conf >/dev/null; } &&
sudo pacman -Syu actionbar
```

**Then, on every Linux**, run this as yourself (not with `sudo`), then log out and back in:

```sh
actionbar-enable
```

It also turns off Dash to Panel, App Icons Taskbar, Dash to Dock, Ubuntu Dock, Just Perfection, Deja Window and
Extension List if they are on, because ActionBar does their jobs, and it remembers which. More on updating, removing and installing by hand is in
[docs/INSTALL.md](docs/INSTALL.md).

To remove it, run `actionbar-enable --remove` (it turns those extensions back on), then remove the `actionbar`
package.

## Settings

Right-click an empty part of the bar and choose **ActionBar Settings**, open the **Extensions** app, or run
`gnome-extensions prefs actionbar@djshiye.github.io`.

<p align="center">
  <img src="docs/screenshots/settings.webp" alt="The settings window: a small picture of the screen, then screen edge, thickness and length" width="62%">
</p>

## Credits and licence

Written from scratch by Dino Klisura. It follows the behaviour of
[Dash to Panel](https://github.com/home-sweet-gnome/dash-to-panel),
[Just Perfection](https://gitlab.gnome.org/jrahmatzadeh/just-perfection),
[Deja Window](https://github.com/ihpled/deja-window) and
[Extension List](https://github.com/tuberry/extension-list); no code is copied from them. How it is put together:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Licensed under the [GNU GPL, version 2 or later](LICENSE).
