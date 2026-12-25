# How ActionBar is put together

ActionBar is one GNOME Shell extension (`actionbar@djshiye.github.io`, GNOME 51) made of three parts that don't
know each other. `extension.js` loads each part, turns it on and off, and catches its errors, so a fault in one
part never takes another one down.

| Part | Folder | Class | Settings schema | Stands in for |
|---|---|---|---|---|
| The bar | `bar/` | `Bar` | `org.gnome.shell.extensions.actionbar` | Dash to Panel |
| Desktop tweaks | `desktop-tweaks/` | `DesktopTweaks` | `org.gnome.shell.extensions.actionbar.desktop-tweaks` | Just Perfection |
| Window memory | `window-memory/` | `WindowMemory` | `org.gnome.shell.extensions.actionbar.window-memory` | Deja Window |

All settings are under `/org/gnome/shell/extensions/actionbar/`.

## What a part looks like

The part's folder is in the root of this repository and has:

- `index.js`, which exports the class. `new Part(settings, extension)`, then `enable()` and `disable()`.
  `disable()` leaves GNOME exactly as it was before `enable()`. Both are called many times in one session, because
  GNOME turns extensions off for the lock screen.
- `importSettings.js`, which exports `importSettings(settings)`: brings over the settings of the extension the part
  stands in for. ActionBar calls it once per person, ever. It only reads the other extension's settings, and it
  can't count on that extension being installed (so not on its schema either).
- its own `.gschema.xml`, with a path under `/org/gnome/shell/extensions/actionbar/<folder>/`.
- `tests/`, which are not shipped.

Code for GNOME Shell (`index.js`) and code without any GNOME imports (which the tests run on their own) are in
separate files.

A part never looks at another part's settings or objects. While the extension it stands in for is on, a part waits
(`shared/conflicts.js`), and the settings window says so.

## Rules

- Everything here is written for ActionBar. No code is copied from the extensions it stands in for. Just Perfection
  and Deja Window are GPL-3.0-only, which doesn't fit ActionBar's GPL-2.0-or-later, so their code can't be used at all.
- No network, no telemetry, no programs started except the ones a person puts in a menu or an app they open.
- Nothing about a person is written down that isn't needed: no window titles, no document names.
- Every signal, timer and actor is let go of in `disable()`.

## Building

`tools/build.sh` puts the extension together in `dist/`. It needs `glib-compile-schemas` and downloads nothing.
