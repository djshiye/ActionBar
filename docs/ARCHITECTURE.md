# How Everbar is put together

Everbar is one GNOME Shell extension (`everbar@djshiye.github.io`, GNOME 51) made of eight parts that don't
know each other's insides. `extension.js` loads each part, turns it on and off, and catches its errors, so a fault in one
part never takes another one down. A part that is switched off isn't loaded until somebody switches it on.

| Part | Folder | Class | Settings schema | Stands in for |
|---|---|---|---|---|
| The bar | `bar/` | `Bar` | `org.gnome.shell.extensions.everbar` | Dash to Panel |
| Desktop tweaks | `desktop-tweaks/` | `DesktopTweaks` | `org.gnome.shell.extensions.everbar.desktop-tweaks` | Just Perfection |
| Window memory | `window-memory/` | `WindowMemory` | `org.gnome.shell.extensions.everbar.window-memory` | Deja Window |
| Extension menu | `extension-menu/` | `ExtensionMenu` | `org.gnome.shell.extensions.everbar.extension-menu` | Extension List |
| Window snapping | `window-snap/` | `WindowSnap` | `org.gnome.shell.extensions.everbar.window-snap` | Tiling Assistant and the like |
| Keep awake | `keep-awake/` | `KeepAwake` | `org.gnome.shell.extensions.everbar.keep-awake` | Caffeine |
| System monitor | `system-monitor/` | `SystemMonitor` | `org.gnome.shell.extensions.everbar.system-monitor` | Vitals |
| Desktop icons | `desktop-icons/` | `DesktopIcons` | `org.gnome.shell.extensions.everbar.desktop-icons` | Desktop Icons NG |

All settings are under `/org/gnome/shell/extensions/everbar/`.

## What a part looks like

The part's folder is in the root of this repository and has:

- `index.js`, which exports the class. `new Part(settings, host)`, then `enable()` and `disable()`. `host` has
  `runs(id)`, whether another part is on, and `openPreferences()`.
  `disable()` leaves GNOME exactly as it was before `enable()`. Both are called many times in one session, because
  GNOME turns extensions off for the lock screen.
- `importSettings.js`, which exports `importSettings(settings)`: brings over the settings of the extension the part
  stands in for. Everbar calls it once per person; if it fails, again next time. It only reads the other extension's
  settings, through a schema of ours (`schemas/….old-<name>`), because that extension may be gone. What a person has
  already set here stays. It returns `false` if they had switched that extension's job off: the part starts off too.
  The last four parts bring nothing over, so they have no such file (`isNew` in `extension.js`).

The desktop icons are a program of their own (`desktop-icons/app/`, GTK 4), as GNOME Shell can't draw a folder's files
well or safely. `desktop-icons/index.js` starts it, keeps its window under all others and stops it again. If the program
fails, only the icons are gone. It never replaces a file, deletes only to the trash, and starts a `.desktop` file only
after the person has allowed that file.

Beside the parts:

- `icons/`: our own symbolic icons, for what GNOME has none for.
- `shared/`: what more than one part uses. `scope.js` keeps everything that has to be let go of again.
- `schemas/`: all settings, with a path under `/org/gnome/shell/extensions/everbar/`.
- `prefs/`: the settings window. Every setting has a row there, and `tests/prefs/keys.test.js` checks that.
- `tests/`: `tests/<part>/` for what runs without GNOME, `tests/desktop/` for a real desktop. See `docs/BAR.md`.

Code for GNOME Shell (`index.js`) and code without any GNOME imports (which the tests run on their own) are in
separate files.

A part never looks at another part's settings or objects. Desktop tweaks that the bar takes care of itself (GNOME's
top bar and the clock's place on it) are left alone while the bar is on. While the extension it stands in for is on, a part waits
(`shared/conflicts.js`), and the settings window says so.

## Rules

- Everything here is written for Everbar. No code is copied from the extensions it stands in for. Just Perfection
  and Deja Window are GPL-3.0-only, which doesn't fit Everbar's GPL-2.0-or-later, so their code can't be used at all.
  Extension List is GPL-3.0-or-later, which doesn't fit either.
- No network, no telemetry, no programs started except our own desktop icons (while that part is on), the ones a
  person puts in a menu and the apps they open.
- Nothing about a person is written down that isn't needed: no window titles, no document names. The one exception is a
  title a person makes a window memory rule for; the rule, and the place that goes with it, are kept until they remove it.
- Search patterns (window memory's rules) run with GLib's regular expressions, never JavaScript's: a web page can choose
  a window's title, and GLib gives up on a pattern that takes too long where JavaScript would freeze the desktop.
- The icons that say your screen is being recorded or shared can't be hidden, though Just Perfection offers it. They
  are there to protect people.
- Every signal, timer and actor is let go of in `disable()`.
- GNOME as Fedora ships it is what counts. Other systems patch theirs (Ubuntu has settings and functions of its own):
  ask whether something is there before using it, and test with `tests/desktop/Dockerfile.fedora`.

## Building

`tools/build.sh` puts the extension together in `dist/`. It needs `glib-compile-schemas` and downloads nothing.
