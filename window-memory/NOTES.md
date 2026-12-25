# Window Memory

Replaces Deja Window inside ActionBar.

- **Schema:** `org.gnome.shell.extensions.actionbar.window-memory`
- **Path:** `/org/gnome/shell/extensions/actionbar/window-memory/`
- **Class:** `WindowMemory` (exported from `index.js`)
- **Importer:** `importSettings(settings)` (exported from `importSettings.js`)
- **Target:** GNOME Shell 51

## Settings

Defaults match Elite's `modules/deja-window/defaults.ini`.

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `b` | `true` | Master on/off switch for tracking, saving, and restoring windows. |
| `restore-size` | `b` | `true` | Restore saved width and height, shrunk if needed to fit the monitor work area. |
| `restore-position` | `b` | `true` | Restore saved work-area-relative position and monitor, clamped inside the work area. |
| `restore-maximized` | `b` | `false` | Restore maximized state (`maximize()` / `unmaximize()`). |
| `restore-workspace` | `b` | `false` | Move windows back to their last saved workspace index. |
| `switch-to-workspace` | `b` | `false` | Switch the active workspace when restoring a window to another workspace (requires `restore-workspace`). |
| `restore-minimized` | `b` | `false` | Restore minimized state on open. |
| `restore-above` | `b` | `false` | Restore always-on-top (`make_above()`) state. |
| `restore-sticky` | `b` | `false` | Restore on-all-workspaces (`stick()`) state. |
| `avoid-overlap` | `b` | `true` | Cascade newly restored windows diagonally when another window occupies the same top-left area. |
| `locked` | `b` | `false` | Freeze all saved layouts so moves, resizes, and closes do not update `saved-states`. |
| `excluded-wm-classes` | `as` | `[]` | Exact `WM_CLASS` names ignored by Window Memory. |
| `per-app-rules` | `s` | `'{}'` | JSON map `{ [wmClass]: { enabled?, restoreSize?, restorePosition?, restoreMaximized?, restoreWorkspace?, switchToWorkspace?, restoreMinimized?, restoreAbove?, restoreSticky?, avoidOverlap?, locked? } }`. |
| `saved-states` | `s` | `'{}'` | Compact JSON map `{ [wmClass]: [{ x, y, w, h, m?, mi?, sc?, abs?, mx?, ws?, mn?, ab?, st? }, ...] }`. |
| `imported-from` | `s` | `''` | Internal one-time marker (`'deja-window'` or `'none'`) preventing repeated legacy imports; string type so `prefs/partPage.js` omits it from the UI. |

### Slot Data & Privacy

- Window titles are never read (`get_title()` is never called), never logged, and never stored.
- At most 4 slots are kept per `WM_CLASS` and at most 100 apps are kept (LRU eviction).
- Coordinates are stored relative to the target monitor's work area (`x`, `y`), with monitor connector name (`m`) when available from `org.gnome.Mutter.DisplayConfig`, and monitor index (`mi`) only as a fallback when connector lookup is unavailable.
- False/default flags (`mx`, `mn`, `ab`, `st`) are omitted from JSON to keep the stored value compact.
- `abs: 1` is only present on states imported from legacy Deja Window (which stored global coordinates) and is replaced with work-area-relative coordinates on the next save.

## Multi-Monitor, Scaling & Multi-Window Handling

- **Several monitors:** Monitor identity uses connector name (e.g., `DP-1`, `HDMI-1`) fetched asynchronously via `org.gnome.Mutter.DisplayConfig.GetCurrentState` (with a `Gio.Cancellable` cancelled in `disable()`).
- **Unplugged monitor:** If the saved connector is missing, the window restores onto the primary monitor inside its work area. Saving is suppressed for that fallback window until the user explicitly moves/resizes it (`grab-op-end`), so unplugging a monitor does not overwrite its saved layout.
- **Scaling & smaller screens:** Saved sizes are shrunk to fit the current monitor's work area before positioning, and positions are clamped so all four frame edges stay inside the work area.
- **Monitor hotplug:** On `monitors-changed`, a 1500 ms cooldown suppresses spurious saves while GNOME relayouts windows, and any open non-maximized, non-minimized, non-fullscreen window extending outside its work area is clamped back inside without overwriting saved state.
- **Several windows per app:** Each open window receives the lowest unused slot index (`0..3`). Additional windows without their own slot inherit slot `0`'s size/monitor and then cascade diagonally via `avoid-overlap`.

## Legacy Import (`importSettings.js`)

- Reads `/org/gnome/shell/extensions/deja-window/` strictly read-only (`get_user_value` only).
- Prefers the installed `org.gnome.shell.extensions.deja-window` schema if present, and falls back to the relocatable schema `org.gnome.shell.extensions.actionbar.window-memory.legacy-deja-window` bundled in `org.gnome.shell.extensions.actionbar.window-memory.gschema.xml` when Deja Window and its schema are not installed.
- Maps `functionality-enabled`, `window-global-defaults` (including both `excluded_wm_classes` and exact `excluded_apps`), exact `wm_class` entries in `window-app-configs`, and `wm_class`-keyed entries in `window-app-states`.
- Deliberately ignores `show-indicator`, `known-window-titles`, title-matching rules/exclusions (`match_mode === "title"`), regex rules (`is_regex: true`), and any `title:` state keys or `title` properties.
- Never overwrites ActionBar keys that the user has already customized, and never alters or deletes legacy Deja Window keys.

## How to Test

### Pure Logic Unit Tests (Node.js)

```sh
node --test window-memory/tests/test_placement.mjs window-memory/tests/test_storage_migrate.mjs
```

### Legacy Import Test (GJS + Memory GSettings Backend)

```sh
glib-compile-schemas --strict window-memory/
gjs -m window-memory/tests/test_import_gjs.js
```

### Headless GNOME Shell 51 Session Test (Container)

```sh
window-memory/tests/test_gnome51_session.sh
```

Tests ActionBar loading in headless GNOME Shell 51 with virtual monitors, legacy import without Deja Window installed, real GTK4 window geometry save/restore, two-window overlap avoidance, `locked`/`excluded`/`enabled` toggles, repeated enable/disable cycles, lock/unlock session transitions, monitor change handling, JS error checks, and verifying no window titles appear in `saved-states` or logs.

## Known Gaps

- Wayland clients that enforce a fixed minimum size larger than the monitor work area or reject compositor resize requests can still override the restored geometry.
- Wayland clients that reposition themselves after the 600 ms restore guard window (or resize themselves late after the 80 ms settle pass) are not repeatedly forced back.
- Applications that reuse one `WM_CLASS` across unrelated window types (without setting transient-for or skip-taskbar) share the 4 slots in creation order.
- Regex matching and window-title matching from Deja Window are intentionally not supported because ActionBar never reads or stores window titles.
- Top-bar indicator (`show-indicator`) from Deja Window is intentionally omitted; toggling Window Memory belongs in ActionBar's settings window.
