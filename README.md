<p align="center">
  <img src="pages/icon.svg" alt="" width="104">
</p>

<h1 align="center">Everbar</h1>

<p align="center">
  <strong>One bar for your apps, windows and system menus.</strong><br>
  A GNOME bar that looks good from the start, written from scratch.
</p>

<p align="center">
  GNOME Shell 51 &nbsp;|&nbsp; Fedora · Ubuntu · Arch &nbsp;|&nbsp; signed packages &nbsp;|&nbsp; GPL-2.0-or-later
</p>

<p align="center">
  <a href="#install"><strong>Install</strong></a> ·
  <a href="#why-everbar">Why Everbar</a> ·
  <a href="#settings">Settings</a> ·
  <a href="https://djshiye.github.io/Everbar/">Website</a>
</p>

<p align="center">
  <a href="pages/media/demo.mp4"><img src="docs/media/demo.webp" alt="Everbar in use: live window previews, turning an extension on, dropping windows into zones, the bar on all four edges and as a floating bar, a window coming back where it was, then keep awake, the system monitor and desktop icons, which are off until they are switched on in the settings" width="100%"></a>
</p>

Everbar takes over from Dash to Panel, Just Perfection, Deja Window and Extension List. The first time it runs, it
brings their settings over by itself. It only reads them, so they stay as they were. Its newer parts also do what
people use other extensions for: snapping, keeping awake, a system monitor and desktop icons.

## Why Everbar

<table>
  <tr><td><strong>Put it where you like</strong></td><td>Any screen edge, on your main screen or on every screen, with its own size, length and order on each one. It can hide when you don't need it.</td></tr>
  <tr><td><strong>Your windows at a glance</strong></td><td>Point at an app to see live previews of its windows, and hold on one to peek at it. The bar shows just icons; a switch gives each window a button with its name. Badges and progress show on the icons.</td></tr>
  <tr><td><strong>Quick to use</strong></td><td>Super and a number key (1 to 9) opens that app, and again picks one of its windows. Drag an app off the bar to unpin it. Drag a file over an app to bring its window up. The overview opens on the screen you clicked. Right-click an app or the bar for a menu.</td></tr>
  <tr><td><strong>Desktop tweaks</strong></td><td>Show, hide or move parts of GNOME.</td></tr>
  <tr><td><strong>Window memory</strong></td><td>Windows open at the size and place you left them, with places of their own for each set of screens. Make rules by app or window title, lock a layout, and put all windows back with one shortcut.</td></tr>
  <tr><td><strong>Extension menu</strong></td><td>Turn your GNOME extensions on and off from the main bar, open their settings, or remove one. Type to find it.</td></tr>
  <tr><td><strong>Window snapping</strong></td><td>Drag a window into a corner for a quarter of the screen. Hold Ctrl while you drag to drop it into a zone, from six layouts. There are keys for all of it. GNOME's own halves and full size stay as they are.</td></tr>
  <tr><td><strong>Keep awake</strong></td><td>A switch in Quick Settings that keeps the screen on, for half an hour, for some hours or until you turn it off. It can also do so by itself while an app fills the screen. Off until you turn it on.</td></tr>
  <tr><td><strong>System monitor</strong></td><td>Processor, memory, temperature and network on the bar, with graphs when you click. Off until you turn it on.</td></tr>
  <tr><td><strong>Desktop icons</strong></td><td>The files in your Desktop folder, on the desktop: drag, rename, copy and paste, sort. Deleting moves a file to the trash. Off until you turn it on.</td></tr>
  <tr><td><strong>Eight parts, eight switches</strong></td><td>Each part turns on and off by itself, on the Desktop and More pages of the settings. A fault in one doesn't take the others down. While another extension that does the same job is on, that part waits, and Settings offers to turn the other one off.</td></tr>
  <tr><td><strong>Good company</strong></td><td>Made to sit with <a href="https://github.com/djshiye/fedora-glass">Everglass</a> (the glass look), <a href="https://github.com/djshiye/spawn">Spawn</a> (the app menu) and <a href="https://github.com/djshiye/trayicons">Tray Icons</a>. It will be part of <a href="https://github.com/djshiye/Elite">Elite</a>.</td></tr>
  <tr><td><strong>Private</strong></td><td>Everbar doesn't use the network. Window memory keeps app names and where their windows were. It never keeps a window's title, except one you make a rule for.</td></tr>
</table>

<p align="center">
  <img src="docs/screenshots/desktop.webp" alt="A dark GNOME desktop with Everbar along the bottom, showing live previews of two Files windows" width="49%">
  <img src="docs/screenshots/light.webp" alt="The same desktop in the light style: the bar and the previews are light too" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/snap.webp" alt="Two Files windows, one of them being dragged: the screen shows three zones, and the one it will drop into is lit" width="49%">
  <img src="docs/screenshots/more.webp" alt="Files and folders on the desktop, and the system monitor's menu above the bar with graphs of the processor and memory" width="49%">
</p>
<p align="center">
  Second row: window snapping, then the system monitor, desktop icons and keep awake (the cup next to the power
  button).<br>Those last three are off until you turn them on.
</p>

## Install

Not released yet: the commands on the install page work from the first release on.

Everbar needs **GNOME Shell 51**. Pick your Linux, copy the block and paste it into a terminal. From then on,
your normal system update brings new versions.

**Fedora**

```sh
k=$(mktemp) && curl -fsSLo "$k" https://djshiye.github.io/Everbar/RPM-GPG-KEY-everbar &&
{ [ "$(gpg --show-keys --with-colons "$k" | awk -F: '$1 == "pub" { getline; print $10 }')" = D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 ] || { echo "Stopped: not the Everbar key."; false; }; } &&
sudo install -Dm644 "$k" /etc/pki/rpm-gpg/RPM-GPG-KEY-everbar && sudo rpm --import "$k" &&
printf '[everbar-setup]\nname=Everbar\nbaseurl=https://djshiye.github.io/Everbar/rpms/\nincludepkgs=everbar\ngpgcheck=1\nrepo_gpgcheck=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-everbar\nmetadata_expire=1h\n' | sudo tee /etc/yum.repos.d/everbar-setup.repo >/dev/null &&
sudo dnf install everbar
sudo rm -f /etc/yum.repos.d/everbar-setup.repo
```

**Ubuntu and Debian**

```sh
k=$(mktemp) && wget -qO "$k" https://djshiye.github.io/Everbar/RPM-GPG-KEY-everbar &&
{ [ "$(gpg --show-keys --with-colons "$k" | awk -F: '$1 == "pub" { getline; print $10 }')" = D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 ] || { echo "Stopped: not the Everbar key."; false; }; } &&
sudo install -Dm644 "$k" /usr/share/keyrings/everbar.asc &&
printf 'Types: deb\nURIs: https://djshiye.github.io/Everbar/apt/\nSuites: ./\nSigned-By: /usr/share/keyrings/everbar.asc\n' | sudo tee /etc/apt/sources.list.d/everbar-setup.sources >/dev/null &&
sudo apt update && sudo apt install everbar
sudo rm -f /etc/apt/sources.list.d/everbar-setup.sources
```

**Arch Linux**

```sh
k=$(mktemp) && curl -fsSLo "$k" https://djshiye.github.io/Everbar/RPM-GPG-KEY-everbar &&
{ [ "$(gpg --show-keys --with-colons "$k" | awk -F: '$1 == "pub" { getline; print $10 }')" = D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 ] || { echo "Stopped: not the Everbar key."; false; }; } &&
sudo pacman-key --add "$k" &&
sudo pacman-key --lsign-key D49A308168257FDBF9D5AE14BD1AC1C6F56A7252 &&
{ grep -q '^\[everbar\]' /etc/pacman.conf || printf '\n[everbar]\nSigLevel = Required DatabaseRequired\nServer = https://djshiye.github.io/Everbar/arch\n' | sudo tee -a /etc/pacman.conf >/dev/null; } &&
sudo pacman -Syu everbar
```

**Then, on every Linux**, run this as yourself (not with `sudo`), then log out and back in:

```sh
everbar-enable
```

It also turns off Dash to Panel, App Icons Taskbar, Dash to Dock, Ubuntu Dock, Just Perfection, Deja Window,
Extension List and window tilers (Tiling Assistant, Tiling Shell, gTile) if they are on, because Everbar does their jobs, and it remembers which. More on updating, removing and installing by hand is in
[docs/INSTALL.md](docs/INSTALL.md).

To remove it, run `everbar-enable --remove` (it turns those extensions back on), then remove the `everbar`
package.

## Settings

Right-click an empty part of the bar and choose **Everbar Settings**, open the **Extensions** app, or run
`gnome-extensions prefs everbar@djshiye.github.io`.

<p align="center">
  <img src="docs/screenshots/settings.webp" alt="The settings window: a small picture of the screen, then screen edge, thickness and length" width="62%">
</p>

## Credits and licence

Written from scratch by Dino Klisura. It follows the behaviour of
[Dash to Panel](https://github.com/home-sweet-gnome/dash-to-panel),
[Just Perfection](https://gitlab.gnome.org/jrahmatzadeh/just-perfection),
[Deja Window](https://github.com/ihpled/deja-window) and
[Extension List](https://github.com/tuberry/extension-list); no code is copied from them, nor from any
extension that does what the newer parts do. How it is put together:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Licensed under the [GNU GPL, version 2 or later](LICENSE).
