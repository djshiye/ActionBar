# Everbar — Bar (`bar/`)

This document explains what Everbar's bar (`bar/`) does, how to test every part of it on GNOME Shell 51, and an honest list of confirmed bugs and testing gaps.

## What the bar does

`bar/` replaces Dash to Panel for GNOME Shell 51 under schema `org.gnome.shell.extensions.everbar` (`/org/gnome/shell/extensions/everbar/`). `extension.js` creates `new Bar(settings, host)` and calls `enable()` / `disable()`, catching errors so a failure in `bar/` does not bring down the rest of the extension.

### Core architecture

| Area | Files | Responsibility |
|---|---|---|
| Lifecycle & coordination | `bar/index.js`, `bar/options.js`, `shared/screens.js`, `bar/compat.js` | Builds one `BarPanel` per enabled monitor, watches settings/monitors/session-mode, wraps `PopupMenu.prototype.open` for arrow orientation and intellihide awareness, and publishes `global.everbar` and `global.dashToPanel` compatibility handles. |
| Panel & multi-monitor | `bar/panel.js`, `bar/layout.js`, `bar/mirror.js`, `bar/verticalClock.js`, `bar/tray.js` | Moves GNOME's `Main.panel` into the primary `BarPanel` (or creates an independent `SidePanel` when `stockgs-keep-top-panel` is on or for secondary monitors), places bars on `BOTTOM`/`TOP`/`LEFT`/`RIGHT` with struts, floating margins, and auto/custom lengths, shows `dateMenu`/`quickSettings`/`activities` on secondary monitors via `MirrorButton` (a live picture, or their texts and icons once more where one bar stands and the other lies), writes the clock in as few lines as fit on `LEFT`/`RIGHT` (`clockText.js`), lets a maximised window be pulled off the empty bar on every edge, and adjusts tray spacing/icon sizing. |
| Taskbar & window buttons | `bar/taskbar.js`, `bar/task.js`, `bar/items.js`, `bar/apps.js`, `bar/hoverAnimation.js`, `bar/hoverShape.js` | Renders pinned favorites and running apps (grouped per app or per window; names only with `show-window-titles`, off by default), manages monitor/workspace isolation (a click on an app whose windows are elsewhere opens a new one here), shrinks titles on a full bar and widens a bar at the side for them, drag-to-reorder, drag-to-pin and drag-to-unpin (past the pinned apps, or onto Show Apps), running indicator dots/bars (`marksArea.js`, `marks.js`), `icon_geometry` minimize targets, scroll overflow, and dock-style hover magnification. |
| Window previews & peek | `bar/previews.js`, `bar/previewSize.js`, `bar/peek.js` | Shows live Clutter window thumbnails on hover/click with a close button, the window's menu on right-click, workspace numbers when an app's windows are on several, middle-click to close, and live window peek (fading other windows out while hovering a preview). |
| Auto-hide / intellihide | `bar/hiding.js`, `bar/windows.js` | Slides the bar out on window overlap (`ALL_WINDOWS`, `FOCUSED_WINDOWS`, `MAXIMIZED_WINDOWS`) or unconditionally, reveals via edge hover, pressure barrier, keyboard toggle, overview, or open menus, tells desktop icon extensions which edge to keep clear (`desktopIcons.js`), moves notifications below a revealed top bar, and supports `intellihide-only-secondary` and `intellihide-use-dynamic-start-position`. |
| Clicks, scroll & menus | `bar/actions.js`, `bar/scroll.js`, `bar/menus.js`, `bar/desktopButton.js`, `bar/showApps.js` | Handles left/middle/shift/ctrl click actions (focus, cycle, minimize, launch, spread, quit, previews), scroll wheel on icons and empty bar space (window cycle, workspace switch, volume), right-click app and bar context menus (including custom `context-menu-entries`), Show Desktop button (click + hover peek), and Show Apps button (with Escape-to-desktop handling). |
| Keyboard shortcuts | `bar/hotkeys.js` | Replaces GNOME's `switch-to-application-1..9` bindings with taskbar-ordered `Super+1..0` (and Shift/Ctrl/keypad variants), lets `shortcut-previews` choose a window until Super is let go, adds a number overlay flash shortcut (`shortcut`) and intellihide toggle (`intellihide-key-toggle`), and restores GNOME's bindings on disable. |
| Overview & startup | `bar/overview.js` | Hides GNOME's built-in dash, adjusts overview search/workspace controls around the bar, opens on the screen whose Show Apps or Activities button was clicked, provides click-empty-overview-to-exit (`overview-click-to-exit`) and single-app window spread, and starts on the desktop after login (`hide-overview-on-startup`, `shared/login.js`). |
| Appearance & badges | `bar/style.js`, `bar/color.js`, `bar/iconColor.js`, `bar/badges.js`, `bar/launcherEntry.js` | Applies panel background color, fixed or dynamic transparency (opaque when a window approaches), dominant-color tinting, CSS classes per edge, and Unity `com.canonical.Unity.LauncherEntry` D-Bus badge counts and progress bars. Notification counts go once the app has been in front. |
| Dragging from apps | `bar/fileDrag.js` | A file dragged over the bar: resting on an app brings its window forward or shows its previews to choose from, the empty bar opens the overview. |
| Dash to Panel import | `bar/importSettings.js`, `bar/menuEntries.js`, `shared/oldSettings.js`, `schemas/org.gnome.shell.extensions.everbar.old-dash-to-panel.gschema.xml` | One-time migration (`imported` in `extension.js`) reading user-changed keys from `/org/gnome/shell/extensions/dash-to-panel/` via a bundled read-only schema mirror, merging legacy `panel-context-menu-titles`/`commands` into `context-menu-entries`, without requiring Dash to Panel to be installed and without modifying original keys. |

---

## How to test it

```bash
node --test tests/*/*.test.js                       # rules and numbers, no GNOME needed
docker build -t everbar-fedora -f tests/desktop/Dockerfile.fedora tests/desktop
tests/desktop/desktop.sh start                      # GNOME 51 as Fedora ships it, in a container
tests/desktop/desktop.sh check                      # everything in tests/desktop/checks
tests/desktop/desktop.sh check restore-deep         # one of those in tests/bar/checks
tests/desktop/desktop.sh import                     # taking over Dash to Panel's settings
tests/desktop/desktop.sh sh "gjs -m /src/tests/prefs/slider.gjs.js"   # a slider in Settings shows what is saved
AB_RUN_ARGS="--tmpfs /mnt/other:mode=1777 --tmpfs /mnt/tiny:mode=1777,size=64k" tests/desktop/desktop.sh start
tests/desktop/desktop.sh sh "gjs -m /src/tests/desktop-icons/files.gjs.js"   # no file gets lost, between drives and when one is full
tests/desktop/desktop.sh stop
```

To try the built Fedora package instead of the source, put it into the image. `everbar-enable` turns it on there:

```bash
printf 'FROM everbar-fedora\nCOPY *.rpm /tmp/\nRUN dnf install -y --disablerepo="*" /tmp/*.rpm\n' | docker build -t everbar-packaged -f - FOLDER_WITH_THE_RPM
AB_IMAGE=everbar-packaged tests/desktop/desktop.sh start
```

The desktop has no network and settings of its own. **Test on Fedora's GNOME.** Ubuntu's, which fedora-glass uses for
its own tests, has extra settings and functions; code that relies on one of them works there and nowhere else.

| Check | Screens | What it is about |
|---|---|---|
| `clicks`, `keys`, `numbers`, `dragging`, `pinning`, `titles`, `previews`, `previews-more`, `hiding`, `hiding-more`, `edges`, `looks`, `guests`, `reported` | any | what a person does with the bar, and how it looks |
| `screens`, `other-screen`, `memory-screens`, `two-screens`, `reported` | `AB_SCREENS="1920x1080 1280x720"` | a bar on each screen, windows and menus on the right one, the main bar moved, GNOME's own bar kept, bars on different edges |
| `scale-125` | two, `AB_SCALE=1.25` | every edge, menus, previews, hiding and switching off at 125 % |
| `neighbours` | any | settings that stay for the session, and word to other extensions when the bar comes or goes |
| `memory`, `memory-states`, `memory-rules`, `extension-menu`, `tweaks-*` | any | the first parts beside the bar |
| `window-snap`, `window-snap-sizes`, `keep-awake`, `system-monitor`, `desktop-icons`, `desktop-icons-more` | any | the four newer parts, each with real drags, keys, clicks and a finger |
| `features` | two for all of it | Elite's Dash to Panel settings taken over and looked at on the screen, then ungrouped windows, the last button, badges, opacity, Super+Alt |
| `restore-deep`, `zz-cleanup` | any | ten times on and off, locking, switching off in the middle of things: GNOME is as before, and no timer, handler or window is left changed |

A check is worth having if it fails when the thing it is about is broken. Try that before relying on a new one: copy the
repository, break the line in the copy, and run the check from there.

`tests/desktop/stack.sh start` makes a desktop with Everglass, Spawn and Tray Icons beside Everbar, for looking at.

## Not tested

- How a push at the edge (`intellihide-use-pressure`) feels with a real mouse; `reported` checks that it works.
- The volume with a real sound card: `reported` uses a stand-in. With `pipewire`, `wireplumber` and `pipewire-pulse`
  started in the container and a `module-null-sink`, scrolling works there too.
- Screens with different scaling side by side.
