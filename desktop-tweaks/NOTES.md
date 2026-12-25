# Desktop Tweaks

Replaces Just Perfection inside ActionBar.

- **Schema:** `org.gnome.shell.extensions.actionbar.desktop-tweaks`
- **Path:** `/org/gnome/shell/extensions/actionbar/desktop-tweaks/`
- **Class:** `DesktopTweaks` (exported from `index.js`)
- **Importer:** `importSettings(settings)` (exported from `importSettings.js`)
- **Target:** GNOME Shell 51

## Tweaks That Touch the Top Panel, Dash, or Overview

Because ActionBar's `bar/` part also modifies the top panel, dash, and overview, coordinate the following tweaks carefully when both parts are active.

### Top Panel (`Main.panel`, `Main.layoutManager.panelBox`, `statusArea`)

| Setting | GNOME Shell Target | Notes for `bar/` |
| --- | --- | --- |
| `panel` | `Main.layoutManager.panelBox`, `Main.uiGroup` (`.actionbar-dt-no-panel`), `_updateRegions()` | Hides `panelBox` on desktop. May conflict if `bar/` replaces or manages `panelBox` visibility directly. |
| `panel-in-overview` | `Main.layoutManager.panelBox`, `Main.overview` (`showing`/`hiding`) | Shows or hides `panelBox` while the overview is open. |
| `top-panel-position` | `Main.layoutManager._updateBoxes`, `panelBox` position, `Main.uiGroup` (`.actionbar-dt-bottom-panel`), `_updateRegions()` | Moves `panelBox` to the bottom edge. Overlap risk if `bar/` positions its own panel edge. |
| `panel-size` | `Main.panel` inline `style` (`height`), `Main.layoutManager._updateBoxes()`, `_updateRegions()` | Sets fixed pixel height on `Main.panel`. May clash with `bar/` panel sizing. |
| `panel-icon-size` | `Main.uiGroup` (`.actionbar-dt-panel-icon-size-N`) CSS targeting `#panel` | Styles icon size inside `#panel`. |
| `panel-button-padding-size` | `Main.uiGroup` (`.actionbar-dt-panel-btn-pad-N`) CSS targeting `#panel .panel-button` | Styles horizontal button padding inside `#panel`. |
| `panel-indicator-padding-size` | `Main.uiGroup` (`.actionbar-dt-panel-ind-pad-N`) CSS targeting `#panel` | Styles indicator icon padding inside `#panel`. |
| `activities-button` | `Main.panel.statusArea.activities?.container` | Hides the Activities button container via `ActorHider`. |
| `clock-menu` | `Main.panel.statusArea.dateMenu?.container` | Hides the clock/date menu container via `ActorHider`. |
| `clock-menu-position` | `Main.panel._leftBox` / `_centerBox` / `_rightBox`, `dateMenu.container` | Reparents `dateMenu.container` between panel boxes and restores original parent/index on reset. Overlap risk if `bar/` rearranges panel boxes. |
| `clock-menu-position-offset` | `dateMenu.container` child index inside its target panel box | Offsets `dateMenu.container` position in the target box. |
| `keyboard-layout` | `Main.panel.statusArea.keyboard?.container` | Hides the input source indicator container via `ActorHider`. |
| `accessibility-menu` | `Main.panel.statusArea.a11y?.container` | Hides the accessibility indicator container via `ActorHider`. |
| `quick-settings` | `Main.panel.statusArea.quickSettings?.container` | Hides the quick settings button container via `ActorHider`. |
| `power-icon` | `Main.panel.statusArea.quickSettings?._system` | Hides the top-bar power/battery indicator via `ActorHider` (leaves Shutdown/Lock menu items alone). |
| `panel-notification-icon` | `Main.panel.statusArea.dateMenu?._indicator` | Hides the unread notification indicator dot next to the clock. |
| `screen-sharing-indicator` | `Main.panel.statusArea.screenSharing?.container` | Hides the screen sharing indicator via `ActorHider`. |
| `screen-recording-indicator` | `Main.panel.statusArea.screenRecording?.container`, `quickSettings?._remoteAccess?._indicator` | Hides the screen recording indicator via `ActorHider`. |
| `world-clock` | `Main.panel.statusArea.dateMenu?._clocksItem` | Hides world clocks inside the clock popover. |
| `weather` | `Main.panel.statusArea.dateMenu?._weatherItem` | Hides weather inside the clock popover. |
| `calendar` | `Main.panel.statusArea.dateMenu?._calendar` | Hides the month calendar inside the clock popover. |
| `events-button` | `Main.panel.statusArea.dateMenu?._eventsItem` | Hides events inside the clock popover. |
| `invert-calendar-column-items` | Children of `dateMenu._calendar.get_parent()` (`.datemenu-calendar-column`) | Reverses column child order and restores exact original order on reset. |
| `quick-settings-dark-mode` | `quickSettings?._darkMode?.quickSettingsItems` | Hides Dark Style toggle inside quick settings. |
| `quick-settings-night-light` | `quickSettings?._nightLight?.quickSettingsItems` | Hides Night Light toggle inside quick settings. |
| `quick-settings-do-not-disturb` | `quickSettings?._doNotDisturb?.quickSettingsItems` | Hides Do Not Disturb toggle inside quick settings. |
| `quick-settings-backlight` | `quickSettings?._backlight?.quickSettingsItems` | Hides keyboard backlight toggle inside quick settings. |
| `quick-settings-airplane-mode` | `quickSettings?._rfkill?.quickSettingsItems` | Hides Airplane Mode toggle inside quick settings. |
| `ripple-box` | `Ripples.Ripples.prototype.playAnimation` | Suppresses hot-corner ripple animations (near the top-left panel corner / overview trigger). |
| `accent-color-icon` | `Main.uiGroup` (`.actionbar-dt-accent-color-icon`) | Applies `-st-accent-color` across symbolic icons including `#panelActivities`, `#dash`, and overview. |

### Dash (`Main.overview.dash`, `Dash.Dash.prototype`)

| Setting | GNOME Shell Target | Notes for `bar/` |
| --- | --- | --- |
| `dash` | `Main.overview.dash`, `controls.layout_manager.layout_changed()` | Hides the overview dash via `ActorHider`. |
| `dash-icon-size` | `Dash.Dash.prototype._adjustIconSize`, `Main.uiGroup` (`.actionbar-dt-dash-icon-size-N`) | Overrides icon size inside the overview dash. May be moot if `bar/` hides the overview dash. |
| `dash-separator` | `Dash.Dash.prototype._redisplay`, `dash._separator` | Hides the pinned/running separator in the overview dash. |
| `dash-app-running` | `Main.uiGroup` (`.actionbar-dt-no-dash-app-running`) | Hides `.app-grid-running-dot` inside `#dash`. |
| `show-apps-button` | `Main.overview.dash._showAppsIcon` | Hides the Show Apps button at the end of the overview dash via `ActorHider`. |

### Overview (`Main.overview`, `ControlsManagerLayout`, `ThumbnailsBox`, `WorkspacesView`, `WindowPreview`, `Search`)

| Setting | GNOME Shell Target | Notes for `bar/` |
| --- | --- | --- |
| `search` | `Main.overview._overview.controls._searchEntryBin`, `.actionbar-dt-no-search` | Hides the overview search entry. |
| `type-to-search` | `controls.searchController._text.set_input_interceptor(null)`, `Main.overview` (`showing`) | Disables typing directly into overview search while keeping Escape working. |
| `max-displayed-search-results` | `Search.ListSearchResults.prototype._getMaxDisplayedResults` | Caps list search results per provider. |
| `workspace` | `WorkspaceThumbnail.ThumbnailsBox.prototype._updateShouldShow`, `_thumbnailsBox`, secondary displays | Hides overview workspace thumbnails. |
| `workspace-switcher-should-show` | `WorkspaceThumbnail.ThumbnailsBox.prototype._updateShouldShow` | Keeps workspace thumbnails visible even with a single workspace (coordinated with `workspace`). |
| `workspace-switcher-size` | `WorkspaceThumbnail.ThumbnailsBox.prototype._init` and `maxThumbnailScale` | Overrides thumbnail strip max height ratio. |
| `workspaces-in-app-grid` | `ControlsManagerLayout.prototype._computeWorkspacesBoxForState`, `_getAppDisplayBoxForState` | Collapses workspace strip height in app grid (coordinated with `controls-manager-spacing-size`). |
| `controls-manager-spacing-size` | `ControlsManagerLayout.prototype.vfunc_allocate` | Replaces vertical spacing ratio between overview sections (coordinated with `workspaces-in-app-grid`). |
| `workspace-background-corner-size` | `Workspace.WorkspaceBackground.prototype._updateBorderRadius` | Overrides overview workspace background corner radius. |
| `workspace-peek` | `WorkspacesView.WorkspacesView.prototype._getSpacing` | Increases inter-workspace spacing in overview so neighbors stay off-screen. |
| `workspace-thumbnail-to-main-view` | `WorkspaceThumbnail.WorkspaceThumbnail.prototype.activate` | Clicking a thumbnail leaves the app grid / enters workspace picker cleanly. |
| `window-picker-icon` | `Main.uiGroup` (`.actionbar-dt-no-window-picker-icon`) | Hides `.window-picker .window-icon` in the overview. |
| `window-preview-caption` | `WindowPreview.WindowPreview.prototype.showOverlay` | Suppresses overview window thumbnail titles. |
| `window-preview-close-button` | `WindowPreview.WindowPreview.prototype._windowCanClose` | Hides close buttons on overview window thumbnails. |
| `startup-status` | `Main.overview.runStartupAnimation` (only while `Main.layoutManager._startingUp`) | Starts session on desktop instead of overview when `0`. |
| `overlay-key` | `global.display` `overlay-key` signal handler (`GObject.signal_handler_block`) | Disables Super opening the overview when `false`. |
| `double-super-to-appgrid` | `global.display` `overlay-key` signal handler | Replaces double-Super-to-appgrid with single toggle when `false` (coordinated with `overlay-key`). |

## All Settings (70 Active GNOME 51 Keys)

Defaults match Elite's `modules/just-perfection/defaults.ini`. Three keys differ from Just Perfection's upstream defaults: `panel-in-overview` (`true`), `startup-status` (`0`), and `theme` (`true`).

| Key | Type | Range | Default | JP Default | Description |
| --- | --- | --- | --- | --- | --- |
| `panel` | `b` | — | `true` | `true` | Show top panel on desktop. |
| `panel-in-overview` | `b` | — | `true` | `false` | Show top panel in overview. |
| `top-panel-position` | `i` | `0..1` | `0` | `0` | 0 = top, 1 = bottom. |
| `panel-size` | `i` | `0..64` | `0` | `0` | 0 = theme default, 1–64 = height in px. |
| `panel-icon-size` | `i` | `0..60` | `0` | `0` | 0 = theme default, 1–60 = icon size in px. |
| `panel-button-padding-size` | `i` | `0..61` | `0` | `0` | 0 = theme default, 1 = 0px, 2–61 = 1–60px. |
| `panel-indicator-padding-size` | `i` | `0..61` | `0` | `0` | 0 = theme default, 1 = 0px, 2–61 = 1–60px. |
| `activities-button` | `b` | — | `true` | `true` | Activities button visibility. |
| `clock-menu` | `b` | — | `true` | `true` | Clock button visibility. |
| `clock-menu-position` | `i` | `0..2` | `0` | `0` | 0 = center, 1 = right, 2 = left. |
| `clock-menu-position-offset` | `i` | `0..20` | `0` | `0` | Offset index within the target panel box. |
| `keyboard-layout` | `b` | — | `true` | `true` | Keyboard layout indicator visibility. |
| `accessibility-menu` | `b` | — | `true` | `true` | Accessibility menu indicator visibility. |
| `quick-settings` | `b` | — | `true` | `true` | Quick settings button visibility. |
| `power-icon` | `b` | — | `true` | `true` | Power/battery icon visibility in top bar. |
| `panel-notification-icon` | `b` | — | `true` | `true` | Notification indicator dot next to clock. |
| `screen-sharing-indicator` | `b` | — | `true` | `true` | Screen sharing indicator visibility. |
| `screen-recording-indicator` | `b` | — | `true` | `true` | Screen recording indicator visibility. |
| `world-clock` | `b` | — | `true` | `true` | World clocks inside clock menu. |
| `weather` | `b` | — | `true` | `true` | Weather inside clock menu. |
| `calendar` | `b` | — | `true` | `true` | Calendar inside clock menu. |
| `events-button` | `b` | — | `true` | `true` | Events inside clock menu. |
| `invert-calendar-column-items` | `b` | — | `false` | `false` | Reverse vertical order of calendar column. |
| `quick-settings-dark-mode` | `b` | — | `true` | `true` | Dark Style toggle in quick settings. |
| `quick-settings-night-light` | `b` | — | `true` | `true` | Night Light toggle in quick settings. |
| `quick-settings-do-not-disturb` | `b` | — | `true` | `true` | Do Not Disturb toggle in quick settings. |
| `quick-settings-backlight` | `b` | — | `true` | `true` | Keyboard backlight toggle in quick settings. |
| `quick-settings-airplane-mode` | `b` | — | `true` | `true` | Airplane Mode toggle in quick settings. |
| `dash` | `b` | — | `true` | `true` | Dash visibility in overview. |
| `dash-icon-size` | `i` | `0..64` | `0` | `0` | 0 = auto, or 16, 22, 24, 32, 40, 48, 56, 64. |
| `dash-separator` | `b` | — | `true` | `true` | Dash separator visibility. |
| `dash-app-running` | `b` | — | `true` | `true` | Dash running indicator dots. |
| `show-apps-button` | `b` | — | `true` | `true` | Show Apps button in dash. |
| `search` | `b` | — | `true` | `true` | Search entry in overview. |
| `type-to-search` | `b` | — | `true` | `true` | Start search on key press in overview. |
| `max-displayed-search-results` | `i` | `0..40` | `0` | `0` | 0 = default, 1–40 = max list results per provider. |
| `workspace` | `b` | — | `true` | `true` | Workspace thumbnails in overview. |
| `workspace-switcher-should-show` | `b` | — | `false` | `false` | Show thumbnails even with one workspace. |
| `workspace-switcher-size` | `i` | `0..30` | `0` | `0` | 0 = default, 1–30 = height percentage. |
| `workspaces-in-app-grid` | `b` | — | `true` | `true` | Workspaces strip above app grid. |
| `workspace-background-corner-size` | `i` | `0..61` | `0` | `0` | 0 = default, 1 = 0px, 2–61 = 1–60px radius. |
| `workspace-peek` | `b` | — | `true` | `true` | Show neighboring workspaces in overview. |
| `workspace-thumbnail-to-main-view` | `b` | — | `false` | `false` | Thumbnail click switches out of app grid. |
| `controls-manager-spacing-size` | `i` | `0..150` | `0` | `0` | 0 = default, 1–150 = spacing in px. |
| `window-picker-icon` | `b` | — | `true` | `true` | App icon on window previews in overview. |
| `window-preview-caption` | `b` | — | `true` | `true` | Caption below window previews in overview. |
| `window-preview-close-button` | `b` | — | `true` | `true` | Close button on window previews in overview. |
| `startup-status` | `i` | `0..1` | `0` | `1` | 0 = desktop, 1 = overview on login. |
| `animation` | `i` | `0..8` | `1` | `1` | 0 = off (via `inhibit_animations()`), 1 = default, 2–8 = custom speed factor. |
| `overlay-key` | `b` | — | `true` | `true` | Super opens overview. |
| `double-super-to-appgrid` | `b` | — | `true` | `true` | Double Super opens app grid. |
| `window-demands-attention-focus` | `b` | — | `false` | `false` | Focus urgent windows instead of notifying. |
| `window-maximized-on-create` | `b` | — | `false` | `false` | Maximize new normal windows on open. |
| `workspace-wrap-around` | `b` | — | `false` | `false` | Wrap workspace switching across ends. |
| `workspace-popup` | `b` | — | `true` | `true` | Workspace switcher OSD popup. |
| `osd` | `b` | — | `true` | `true` | Volume/brightness OSD visibility. |
| `osd-position` | `i` | `0..9` | `0` | `0` | 0 = default; 1–9 grid positions. |
| `notification-banner-position` | `i` | `0..5` | `1` | `1` | 0–2 top start/center/end; 3–5 bottom start/center/end. |
| `switcher-popup-delay` | `b` | — | `true` | `true` | Brief delay before switchers show. |
| `alt-tab-window-preview-size` | `i` | `0..512` | `0` | `0` | 0 = default, or 32, 64, 128, 256, 512. |
| `alt-tab-small-icon-size` | `i` | `0..512` | `0` | `0` | 0 = default, or 32, 64, 128, 256, 512. |
| `alt-tab-icon-size` | `i` | `0..512` | `0` | `0` | 0 = default, or 32, 64, 128, 256, 512. |
| `background-menu` | `b` | — | `true` | `true` | Desktop right-click menu. |
| `ripple-box` | `b` | — | `true` | `true` | Hot corner ripple animation. |
| `window-menu` | `b` | — | `true` | `true` | Title bar right-click window menu. |
| `window-menu-take-screenshot-button` | `b` | — | `true` | `true` | Take Screenshot item in window menu. |
| `looking-glass-width` | `i` | `0..9` | `0` | `0` | 0 = default, 1–9 = 10%–90% monitor width. |
| `looking-glass-height` | `i` | `0..9` | `0` | `0` | 0 = default, 1–9 = 10%–90% monitor height. |
| `accent-color-icon` | `b` | — | `false` | `false` | Tint symbolic icons with accent color. |
| `theme` | `b` | — | `true` | `false` | Minimal shell styling refinements. |
| `imported-from` | `s` | — | `''` | — | Internal import marker (`'just-perfection'` or `'none'`), hidden from `prefs/partPage.js`. |

### Intentionally Omitted Legacy Keys

- `panel-corner-size`: GNOME Shell 3.36–41 only (removed in modern GNOME Shell).
- `support-notifier-type`, `support-notifier-showed-version`: upstream donation prompt state.

## Legacy Import (`importSettings.js`)

- Reads `/org/gnome/shell/extensions/just-perfection/` strictly read-only (`get_user_value` only).
- Prefers `org.gnome.shell.extensions.just-perfection` if installed, and falls back to the relocatable schema `org.gnome.shell.extensions.actionbar.desktop-tweaks.legacy-just-perfection` bundled in `org.gnome.shell.extensions.actionbar.desktop-tweaks.gschema.xml` when Just Perfection and its schema are not installed.
- Clamps integer values to valid schema ranges, ignores obsolete/unknown keys, never overwrites already-customized ActionBar keys, and never modifies or deletes original Just Perfection keys.

## How to Test

### Pure Logic Unit Tests (Node.js)

```sh
node --test desktop-tweaks/tests/test_config_migrate.mjs
```

### Legacy Import Test (GJS + Memory GSettings Backend)

```sh
glib-compile-schemas --strict desktop-tweaks/
gjs -m desktop-tweaks/tests/test_import_gjs.js
```

### Headless GNOME Shell 51 Session Test (Container)

```sh
desktop-tweaks/tests/test_gnome51_session.sh
```

Snapshots GNOME Shell 51.2 baseline state before enabling `DesktopTweaks`, tests legacy import without Just Perfection installed, exercises tweaks across all categories, tests turning each back off, runs 5x enable/disable cycles, lock/unlock transitions, and `monitors-changed`, and asserts post-disable state matches the baseline snapshot with zero `DesktopTweaks` errors.

## Known Gaps

- `startup-status=0` only takes effect if `DesktopTweaks.enable()` runs while `Main.layoutManager._startingUp` is still `true` (normal login); toggling it after startup completes is a no-op until the next login.
- `window-maximized-on-create` respects `window.can_maximize()` and leaves fullscreen/transient/skip-taskbar windows alone.
- Tweaks targeting `Main.panel`, `panelBox`, or `Main.overview.dash` can interact with ActionBar's `bar/` part when `bar/` replaces or hides GNOME's stock panel/dash. See the table above for exact targets.
- `desktop-tweaks/stylesheet.css` provides clean-room minimal styling for `theme=true`; it does not replicate Just Perfection's GPL-3.0 stylesheet rules verbatim.
- `prefs/partPage.js` renders numeric keys as `GtkSpinButton` rows rather than labeled dropdowns (e.g., `osd-position`, `animation`, `notification-banner-position`). Schema descriptions explain every integer value.
