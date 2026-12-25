# ActionBar — Bar (`bar/`)

This document explains what ActionBar's bar (`bar/`) does, how to test every part of it on GNOME Shell 51, and an honest list of confirmed bugs and testing gaps.

## What the bar does

`bar/` replaces Dash to Panel for GNOME Shell 51 under schema `org.gnome.shell.extensions.actionbar` (`/org/gnome/shell/extensions/actionbar/`). `extension.js` creates `new Bar(settings, extension)` and calls `enable()` / `disable()`, catching errors so a failure in `bar/` does not bring down the rest of the extension.

### Core architecture

| Area | Files | Responsibility |
|---|---|---|
| Lifecycle & coordination | `bar/index.js`, `bar/options.js`, `bar/screens.js`, `bar/compat.js` | Builds one `BarPanel` per enabled monitor, watches settings/monitors/session-mode, wraps `PopupMenu.prototype.open` for arrow orientation and intellihide awareness, and publishes `global.actionBar` and `global.dashToPanel` compatibility handles. |
| Panel & multi-monitor | `bar/panel.js`, `bar/layout.js`, `bar/mirror.js`, `bar/verticalClock.js`, `bar/tray.js` | Moves GNOME's `Main.panel` into the primary `BarPanel` (or creates an independent `SidePanel` when `stockgs-keep-top-panel` is on or for secondary monitors), places bars on `BOTTOM`/`TOP`/`LEFT`/`RIGHT` with struts, floating margins, and auto/custom lengths, clones `dateMenu`/`quickSettings`/`activities` on secondary monitors via `MirrorButton`, rotates the primary clock vertically on `LEFT`/`RIGHT`, and adjusts tray spacing/icon sizing. |
| Taskbar & window buttons | `bar/taskbar.js`, `bar/task.js`, `bar/items.js`, `bar/apps.js`, `bar/hoverAnimation.js`, `bar/hoverShape.js` | Renders pinned favorites and running apps (grouped per app or ungrouped per window with titles), manages monitor/workspace isolation, drag-to-reorder and drag-to-pin, running indicator dots/bars (`marksArea.js`, `marks.js`), `icon_geometry` minimize targets, scroll overflow, and dock-style hover magnification. |
| Window previews & peek | `bar/previews.js`, `bar/previewSize.js`, `bar/peek.js` | Shows live Clutter window thumbnails on hover/click with close/minimize/maximize buttons, drag-to-reorder windows within a group, scroll/middle-click actions, and live window peek (fading other windows out while hovering a preview). |
| Auto-hide / intellihide | `bar/hiding.js`, `bar/windows.js` | Slides the bar out on window overlap (`ALL_WINDOWS`, `FOCUSED_WINDOWS`, `MAXIMIZED_WINDOWS`) or unconditionally, reveals via edge hover, pressure barrier, keyboard toggle, overview, or open menus, and supports `intellihide-only-secondary` and `intellihide-use-dynamic-start-position`. |
| Clicks, scroll & menus | `bar/actions.js`, `bar/scroll.js`, `bar/menus.js`, `bar/desktopButton.js`, `bar/showApps.js` | Handles left/middle/shift/ctrl click actions (focus, cycle, minimize, launch, spread, quit, previews), scroll wheel on icons and empty bar space (window cycle, workspace switch, volume), right-click app and bar context menus (including custom `context-menu-entries`), Show Desktop button (click + hover peek), and Show Apps button (with Escape-to-desktop handling). |
| Keyboard shortcuts | `bar/hotkeys.js` | Replaces GNOME's `switch-to-application-1..9` bindings with taskbar-ordered `Super+1..0` (and Shift/Ctrl/keypad variants), adds a number overlay flash shortcut (`shortcut`) and intellihide toggle (`intellihide-key-toggle`), and restores GNOME's bindings on disable. |
| Overview & startup | `bar/overview.js` | Hides GNOME's built-in dash, adjusts overview search/workspace controls around the bar, provides click-empty-overview-to-exit (`overview-click-to-exit`) and single-app window spread, and attempts to skip the startup overview (`hide-overview-on-startup`). |
| Appearance & badges | `bar/style.js`, `bar/color.js`, `bar/iconColor.js`, `bar/badges.js`, `bar/launcherEntry.js` | Applies panel background color, fixed or dynamic transparency (opaque when a window approaches), dominant-color tinting, CSS classes per edge, and Unity `com.canonical.Unity.LauncherEntry` D-Bus badge counts and progress bars. |
| Dash to Panel import | `bar/importSettings.js`, `bar/oldSettings.js`, `schemas/org.gnome.shell.extensions.actionbar.old-dash-to-panel.gschema.xml` | One-time migration (`imported-old-settings` flag in `extension.js`) reading user-changed keys from `/org/gnome/shell/extensions/dash-to-panel/` via a bundled read-only schema mirror, merging legacy `panel-context-menu-titles`/`commands` into `context-menu-entries`, without requiring Dash to Panel to be installed and without modifying original keys. |

---

## How to test each area

### Existing smoke suite (`tests/desktop/`)

`tests/desktop/desktop.sh` starts a headless GNOME 51 session and runs `tests/desktop/checks/`:

- `clicks.js`: launch, focus, cycle, middle-click new window, shift-click, right-click menu.
- `dragging.js`: drag favorites to reorder, drag running app to pin.
- `edges.js`: `BOTTOM`, `TOP`, `LEFT`, `RIGHT` single-screen placement, work area, menu arrow direction.
- `hiding.js`: intellihide hide on overlap, edge reveal, fullscreen hide, menu keep-open.
- `keys.js`: `Super+1..3` activation and overlay shortcut.
- `previews.js`: hover previews, preview click/close, peek opacity.
- `zz-cleanup.js`: single disable check (panel back at top, dash visible, work area restored, no leftover `actionbar-` actors).

### Independent test suite (`tests/bar/`)

`tests/bar/` adds deep restore verification, Dash to Panel import coverage (including Elite's `defaults.ini`), two-screen layouts, 125% fractional scaling, and on-screen checks for features not covered by `tests/desktop/checks/`. All tests run offline (`--network none`), touch no real user settings, and include mutation checks proving assertions fail when behaviour is broken.

#### Run everything

```bash
bash tests/bar/run_all.sh
```

Or run the desktop checks against an already-started `tests/desktop/desktop.sh` session:

```bash
bash tests/bar/run_all.sh --desktop-sh
```

#### Suite breakdown

1. **Pure Node unit + mutation tests (`tests/bar/import.test.mjs`)**
   ```bash
   node --test tests/bar/import.test.mjs
   ```
   - Verifies every key in Elite's `modules/dash-to-panel/defaults.ini` (`tests/bar/fixtures/elite-dash-to-panel.ini`, 76 keys) exists in both the old-settings mirror schema and ActionBar's schema.
   - Tests `mergeMenuEntries` (`bar/oldSettings.js`) on valid, empty, mismatched-length, Unicode, and damaged JSON inputs.
   - Tests per-screen JSON helpers (`bar/options.js`) on damaged JSON and boundary values.
   - Tests `placeBar` and `placePopup` (`bar/layout.js`) at 125% fractional scaling and on a secondary monitor (`x=1920`), including mutation assertions that fail when coordinates drift off-screen.

2. **GJS + real dconf Dash to Panel import tests (`tests/bar/import_gjs.js`)**
   Run inside an isolated `--network none` container via `tests/bar/run_all.sh` (without Dash to Panel installed):
   - Verifies Dash to Panel's schema is not installed on the system.
   - Imports Elite's full 76-key `defaults.ini` dump into a fresh dconf database and checks every imported key value.
   - Verifies original `/org/gnome/shell/extensions/dash-to-panel/` dconf dump is byte-for-byte identical before and after import.
   - Includes a mutation check that alters an imported key and proves the Elite verifier catches it.
   - Tests empty/missing Dash to Panel dconf, boundary/unusual values (min `panel-size=16`, `panel-lengths=-1`, opacities `0.0`/`1.0`, `showdesktop-button-width=0`, Unicode context menu entries), wrong GVariant types / out-of-range ints / invalid enums, damaged JSON strings (`context-menu-entries`, `panel-positions`, `panel-sizes`, `panel-element-positions`), invalid CSS color strings (`trans-bg-color`), and pre-existing user-customized ActionBar settings.

3. **Stock GNOME 51.2 startup check (`tests/bar/checks/00-stock-startup.js`)**
   - Runs on an unmodified Fedora 45 / GNOME Shell 51.2 schema environment (`mode=stock`).
   - Checks that enabling ActionBar starts `Bar` cleanly and puts a visible panel on screen.
   - Currently fails on **BUG-1** (`org.gnome.shell` has no `start-in-overview` key in stock GNOME 51.2). Sessions `01`–`04` apply an ephemeral container-only schema overlay adding `start-in-overview` solely so the rest of `bar/` can be tested.

4. **Deep restore, repeated toggle & lock/unlock (`tests/bar/checks/01-restore-deep.js`)**
   - Records complete pre-ActionBar GNOME Shell state on two screens (`1920x1080 + 1280x720`): `panelBox` geometry, `Main.panel` parent/position/style classes/statusArea children, `Main.overview.dash` visibility/height, `WorkspacesDisplay` / `ControlsManager` methods and geometry, `Main.wm._allowedKeybindings` active modes, `org.gnome.shell` / `org.gnome.desktop.wm.keybindings` / `org.gnome.mutter` user settings, `global.actionBar` / `global.dashToPanel`, and `St`/`Meta` actors.
   - Instruments `GLib.timeout_add` / `timeout_add_seconds` / `idle_add` / `Source.remove`, `Meta.Compositor.get_laters().add/remove`, and `PopupMenu.prototype.connect/disconnect` to detect leaked timers, laters, and signal handlers.
   - Runs **10 full enable → use (spawn windows, open clock/quickSettings menus, switch edges, trigger previews & intellihide) → disable cycles**, plus **3 lock/unlock (`Main.screenShield.lock` / `deactivate`) cycles**.
   - Verifies clean restore when disabling from tricky states: while auto-hidden, while peeking, while faded/transparent, with a pending bar-menu timer, and while on the `LEFT` vertical edge.
   - Verifies live `Super+1` still activates GNOME's first favorite after disable, user's own `start-in-overview=false` choice is preserved, window `icon_geometry` is checked after disable, and a mutation check confirms the state comparator catches a tampered `panelBox.y`.

5. **Two screens (`tests/bar/checks/02-two-screens.js`)**
   - Runs on `1920x1080` (Screen 0) + `1280x720` (Screen 1).
   - Verifies two visible bars, accurate work areas on both screens, `multi-monitors=false` removing Screen 1's bar and restoring Screen 1's work area, `isolate-monitors=true` + `show-favorites-all-monitors=false`, moving a live window from Screen 0 to Screen 1 (task button migrates on screen), hover preview opening cleanly on Screen 1, mirrored `dateMenu` and `quickSettings` popovers opening inside Screen 1's bounds and disabling cleanly while open, `intellihide-only-secondary`, switching `primary-monitor` to Screen 1 and restoring on disable, `stockgs-keep-top-panel=true` (exposing **BUG-2**), and mixed horizontal/vertical per-screen bars (exposing **BUG-8**).

6. **125% fractional scaling on two screens (`tests/bar/checks/03-scale-125.js`)**
   - Applies 125% scaling via `org.gnome.Mutter.DisplayConfig.ApplyMonitorsConfig` on two `1920x1080` virtual monitors (logical `1536x864` each).
   - Checks all four screen edges (`BOTTOM`, `TOP`, `LEFT`, `RIGHT`): bar geometry, work area, non-zero visible items inside bar bounds, clock and quick-settings popovers strictly inside the logical screen, hover preview inside screen bounds, floating margins, auto-length (`-1`), intellihide reveal at logical `H-1`, Screen 1 mirrored clock popover inside `[1536, 3072)`, and full restore on disable.

7. **Live Elite `defaults.ini` on screen + uncovered features (`tests/bar/checks/04-features-and-elite-import.js`)**
   - Preloads Elite's `defaults.ini` into `/org/gnome/shell/extensions/dash-to-panel/` before enabling ActionBar for the first time, then verifies **on screen**: 44px bar height, matching work area (`1036px`), hidden Show Apps and Activities buttons, 8px Show Desktop button, `#actionbar-background` translucent fill (`rgba(30, 32, 37, 0.121)`), `taskbar-locked=true` blocking drag reorder, `scroll-panel-action='NOTHING'`, Screen 1 44px bar with 0 favorites (`show-favorites-all-monitors=false` + `isolate-monitors=true`), and one-time import idempotency across disable/enable.
   - Exercises features not covered by `tests/desktop/checks/`: `group-apps=false` ungrouped window buttons with visible titles (also reproducing **BUG-9** in the shell log), `group-apps-use-launchers`, Show Desktop click (minimizes/restores windows) and hover peek, Show Apps toggle + Escape key override, `overview-click-to-exit`, Unity `LauncherEntry` D-Bus badge count (`5`) and progress bar (`0.5`), dynamic opacity (`trans-use-dynamic-opacity`), and `hotkey-prefix-text='SuperAlt'` (exposing **BUG-4**).

---

## Honest list of confirmed bugs & known gaps

### Confirmed bugs in `bar/` (reproduced on GNOME Shell 51.2)

| ID | Severity | Location | Summary |
|---|---|---|---|
| **BUG-1** | **Critical** | `bar/overview.js:77,80,84,99` | `Bar.enable()` crashes on stock Fedora 45 / GNOME Shell 51.2 because `org.gnome.shell` has no `start-in-overview` key (`Error: GSettings key start-in-overview not found in schema org.gnome.shell`). `global.actionBar` stays `undefined` and no bar appears. |
| **BUG-2** | **High** | `bar/index.js:132-137`, `bar/layout.js` | Toggling `stockgs-keep-top-panel=true` live leaves GNOME's `panelBox` stuck at `[0, 1032, 1920, 48]` overlapping ActionBar's bottom bar (missing `Main.layoutManager._updateBoxes()` / `_queueUpdateRegions()` in `_rebuild()`). Additionally, with `stockgs-keep-top-panel=true` and `panel-position='TOP'`, `placeBar` places ActionBar at `y=0`, overlapping GNOME's kept top panel (`[0, 0, 1920, 32]`). |
| **BUG-3** | **Medium** | `bar/index.js:195-198` | `PopupMenu.prototype.open` connects `this.connect('destroy', () => bar._sides?.delete(this))` without tracking or disconnecting the handler in `disable()`. Across 10 enable/disable cycles opening `dateMenu` and `quickSettings`, 10 stale `'destroy'` closures (each retaining a dead `Bar` reference) accumulate per menu. |
| **BUG-4** | **Medium** | `bar/hotkeys.js:24,58-74` | `hotkey-prefix-text='SuperAlt'` is watched in `Hotkeys` and exposed in `prefs/clicksPage.js`, but `_setUp()` never reads it. Pressing `Super+Alt+1` does nothing while `Super+1` still activates app 1. |
| **BUG-5** | **Medium** | `bar/taskbar.js:255` | `Taskbar` sets `w.set_icon_geometry(rect)` for open windows, but never resets `w.set_icon_geometry(null)` on `disable()`. Minimizing a window after disabling ActionBar still animates toward the vanished bottom bar. |
| **BUG-6** | **Medium** | `bar/importSettings.js:25-27` | `importSettings()` only checks `target.range_check(value)`, which always passes for plain `type="s"` keys. Damaged JSON (`context-menu-entries='[{broken'`, `panel-positions`, `panel-sizes`, `panel-element-positions`) and invalid CSS colors (`trans-bg-color='not-a-color; background:red'`) are copied verbatim; damaged `context-menu-entries` wipes ActionBar's 4 default bar-menu entries on screen. |
| **BUG-7** | **Low-Medium** | `bar/importSettings.js:21-28` | `importSettings()` does not check `settings.get_user_value(key) !== null` before copying, so any ActionBar setting the user already customized before import is silently overwritten. |
| **BUG-8** | **Low-Medium** | `bar/panel.js:310-316`, `bar/mirror.js:19` | `VerticalClock` is only enabled when `this.main && this.vertical`, and secondary monitors render a raw `Clutter.Clone` of the primary clock. Mixing orientations across screens (e.g. horizontal Screen 0 + vertical Screen 1, or vice versa) squeezes a ~110px horizontal clock into a 44px-wide vertical bar (or a 4-line vertical clock into a 48px-tall horizontal bar). |
| **BUG-9** | **Medium** | `bar/task.js:49,134` | `TaskButton._init` calls `this.configure()` → `this._title.get_preferred_width(-1)` before `Taskbar._reconcile` adds the button to the stage, emitting 4 `St-CRITICAL: st_widget_get_theme_node called on the widget ... which is not in the stage` errors per ungrouped window button (`group-apps=false`). |

### Known architectural & testing gaps

1. **`panel-element-positions-monitors-sync` is prefs-only:** The schema key exists and `prefs/elements.js` reads it, but `bar/` itself never watches or enforces it when `panel-element-positions` is edited outside the prefs UI.
2. **Audio volume scroll (`scroll-panel-action='CHANGE_VOLUME'`):** Headless test containers have no running PipeWire/PulseAudio daemon, so actual mixer volume changes via bar scroll could not be verified end-to-end.
3. **Physical pointer velocity / Wayland pressure barrier (`intellihide-use-pressure`):** Synthetic Clutter pointer warps test edge reveal, but real Wayland `Meta.Barrier` velocity/pressure thresholds require physical pointer motion.
4. **Mixed per-monitor DPI scaling (e.g. 125% + 100%) and physical monitor hotplug/unplug:** `03-scale-125.js` tests uniform 125% scaling across two screens; heterogeneous per-monitor scale factors and runtime output hotplug/unplug (`monitors-changed` with monitor count dropping from 2 to 1 and back) are not yet automated.
5. **Cold login timing (`Main.layoutManager._startingUp === true`):** Headless container checks enable ActionBar after shell startup completes; real login-time startup-overview suppression (once BUG-1 is fixed) has not been tested during an active boot sequence.
6. **Third-party `global.dashToPanel` compatibility consumers:** `bar/compat.js` exposes `global.dashToPanel` for extensions such as Everglass/Spawn, which are not installed in the test image, so only property presence and teardown are verified.
7. **`tests/desktop/desktop.sh` wrapper:** The host environment does not include the sibling `../fedora-glass/qa/desktop` directory or `lgqa-desktop-51` image required by `tests/desktop/desktop.sh`, so all desktop checks were run via `tests/bar/run_all.sh` against the local Fedora 45 / GNOME Shell 51.2 image (`actionbar-gnome51-test`) using the same `tests/desktop/helpers.js` harness.
