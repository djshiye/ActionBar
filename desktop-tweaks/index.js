// SPDX-License-Identifier: GPL-2.0-or-later
// ActionBar Desktop Tweaks: replaces Just Perfection for GNOME Shell 51.
// Every tweak is individually reversible and disable() restores GNOME Shell
// exactly as it was before enable().

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as AltTab from 'resource:///org/gnome/shell/ui/altTab.js';
import * as BackgroundMenu from 'resource:///org/gnome/shell/ui/backgroundMenu.js';
import * as Dash from 'resource:///org/gnome/shell/ui/dash.js';
import * as LookingGlass from 'resource:///org/gnome/shell/ui/lookingGlass.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as OverviewControls from 'resource:///org/gnome/shell/ui/overviewControls.js';
import * as Ripples from 'resource:///org/gnome/shell/ui/ripples.js';
import * as Search from 'resource:///org/gnome/shell/ui/search.js';
import * as SwitcherPopup from 'resource:///org/gnome/shell/ui/switcherPopup.js';
import * as WindowMenu from 'resource:///org/gnome/shell/ui/windowMenu.js';
import * as WindowPreview from 'resource:///org/gnome/shell/ui/windowPreview.js';
import * as Workspace from 'resource:///org/gnome/shell/ui/workspace.js';
import * as WorkspacesView from 'resource:///org/gnome/shell/ui/workspacesView.js';
import * as WorkspaceSwitcherPopup from 'resource:///org/gnome/shell/ui/workspaceSwitcherPopup.js';
import * as WorkspaceThumbnail from 'resource:///org/gnome/shell/ui/workspaceThumbnail.js';

import {
    TWEAK_KEY_NAMES,
    animationFactorFor,
    clockBoxNameFor,
    cornerRadiusPixelsFor,
    lookingGlassRatioFor,
    normalizeAltTabSize,
    normalizeDashIconSize,
    notificationAlignmentFor,
    osdAlignmentFor,
    paddingPixelsFor,
    workspaceSwitcherScaleFor,
} from './config.js';
import {
    ActorHider,
    InlineStyleManager,
    PatchTracker,
    SignalTracker,
    StyleClassTracker,
} from './reversibles.js';

const DASH_MAX_HEIGHT_RATIO = 0.16;
const VERTICAL_SPACING_RATIO = 0.02;
const THUMBNAILS_SPACING_ADJUSTMENT_TOP = 0.6;
const THUMBNAILS_SPACING_ADJUSTMENT_BOTTOM = 0.4;

function clutterAlign(name) {
    if (name === 'START')
        return Clutter.ActorAlign.START;
    if (name === 'END')
        return Clutter.ActorAlign.END;
    return Clutter.ActorAlign.CENTER;
}

function getControls() {
    return Main.overview?._overview?.controls ?? null;
}

function getControlsLayoutProto() {
    const lm = getControls()?.layout_manager;
    return lm ? Object.getPrototypeOf(lm) : null;
}

export class DesktopTweaks {
    constructor(settings, extension = null) {
        this._settings = settings;
        this._extension = extension;

        this._enabled = false;
        this._stylesheetFile = null;
        this._stylesheetLoaded = false;
        this._reloadingTheme = false;

        this._hider = new ActorHider();
        this._classes = new StyleClassTracker();
        this._styles = new InlineStyleManager();
        this._signals = new SignalTracker();
        this._patches = new PatchTracker();
        this._timers = new Set();

        this._settingsSignalId = 0;

        // Saved baselines for exact restoration
        this._origClockSlot = null;
        this._origCalendarOrder = null;
        this._origSlowDownFactor = null;
        this._animationsInhibited = false;
        this._blockedOverlayHandlerId = 0;
        this._customOverlayHandlerId = 0;
        this._origDashIconSize = null;
        this._origThumbScale = null;
        this._origBannerAlignment = null;
        this._origBannerYAlign = null;
        this._origOsdAligns = new Map();
        this._panelLayoutDirty = false;
        this._panelSizeDirty = false;
        this._overviewLayoutDirty = false;
        this._lookingGlassDirty = false;
        this._maximizedPending = new Map();
    }

    enable() {
        this._safe('enable', () => {
            if (this._enabled)
                return;
            this._enabled = true;

            this._loadStylesheet();
            const themeContext = St.ThemeContext.get_for_stage(global.stage);
            this._signals.connect('theme-context', themeContext, 'changed', () => {
                if (this._reloadingTheme || !this._enabled)
                    return;
                this._safe('theme-reload', () => {
                    this._reloadingTheme = true;
                    try {
                        this._stylesheetLoaded = false;
                        this._loadStylesheet();
                    } finally {
                        this._reloadingTheme = false;
                    }
                });
            });

            if (this._settings) {
                this._settingsSignalId = this._settings.connect('changed', (_s, key) => {
                    this._safe(`changed:${key}`, () => this._applyKey(key));
                });
            }

            this._applyAll();
        });
    }

    disable() {
        this._safe('disable', () => {
            if (!this._enabled)
                return;
            this._enabled = false;

            if (this._settings && this._settingsSignalId) {
                try {
                    this._settings.disconnect(this._settingsSignalId);
                } catch {
                    // Ignore disposed settings.
                }
                this._settingsSignalId = 0;
            }

            this._revertAll();
            this._unloadStylesheet();
        });
    }

    _safe(label, fn) {
        try {
            return fn();
        } catch (e) {
            console.error(`[ActionBar/desktop-tweaks] ${label}: ${e?.message ?? e}`);
            return undefined;
        }
    }

    _bool(key) {
        return this._settings.get_boolean(key);
    }

    _int(key) {
        return this._settings.get_int(key);
    }

    _addTimeout(ms, fn) {
        let id = 0;
        id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._timers.delete(id);
            this._safe('timer', fn);
            return GLib.SOURCE_REMOVE;
        });
        this._timers.add(id);
        return id;
    }

    _clearTimers() {
        for (const id of this._timers)
            GLib.source_remove(id);
        this._timers.clear();
    }

    _loadStylesheet() {
        if (this._stylesheetLoaded)
            return;
        try {
            if (!this._stylesheetFile) {
                const modDir = Gio.File.new_for_uri(import.meta.url).get_parent();
                this._stylesheetFile = modDir.get_child('stylesheet.css');
            }
            if (!this._stylesheetFile.query_exists(null))
                return;
            const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
            theme.load_stylesheet(this._stylesheetFile);
            this._stylesheetLoaded = true;
        } catch (e) {
            console.error(`[ActionBar/desktop-tweaks] stylesheet load: ${e?.message ?? e}`);
        }
    }

    _unloadStylesheet() {
        if (!this._stylesheetLoaded || !this._stylesheetFile)
            return;
        try {
            const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
            theme.unload_stylesheet(this._stylesheetFile);
        } catch {
            // Theme may already have dropped the stylesheet on shutdown.
        }
        this._stylesheetLoaded = false;
    }

    _applyAll() {
        // Grouped handlers avoid redundant work and handle interacting pairs cleanly.
        const groups = [
            () => this._applyPanelVisibility(),
            () => this._applyPanelPosition(),
            () => this._applyPanelSize(),
            () => this._applyPanelIconSize(),
            () => this._applyPanelButtonPadding(),
            () => this._applyPanelIndicatorPadding(),
            () => this._applyStatusActor('activities-button', Main.panel.statusArea.activities?.container),
            () => this._applyStatusActor('clock-menu', Main.panel.statusArea.dateMenu?.container),
            () => this._applyClockPosition(),
            () => this._applyStatusActor('keyboard-layout', Main.panel.statusArea.keyboard?.container),
            () => this._applyStatusActor('accessibility-menu', Main.panel.statusArea.a11y?.container),
            () => this._applyStatusActor('quick-settings', Main.panel.statusArea.quickSettings?.container),
            () => this._applyPowerIcon(),
            () => this._applyStatusActor('panel-notification-icon', Main.panel.statusArea.dateMenu?._indicator),
            () => this._applyScreenSharingIndicator(),
            () => this._applyScreenRecordingIndicator(),
            () => this._applyStatusActor('world-clock', Main.panel.statusArea.dateMenu?._clocksItem),
            () => this._applyStatusActor('weather', Main.panel.statusArea.dateMenu?._weatherItem),
            () => this._applyStatusActor('calendar', Main.panel.statusArea.dateMenu?._calendar),
            () => this._applyStatusActor('events-button', Main.panel.statusArea.dateMenu?._eventsItem),
            () => this._applyInvertCalendarColumn(),
            () => this._applyQuickSettingsToggle('quick-settings-dark-mode', '_darkMode'),
            () => this._applyQuickSettingsToggle('quick-settings-night-light', '_nightLight'),
            () => this._applyQuickSettingsToggle('quick-settings-do-not-disturb', '_doNotDisturb'),
            () => this._applyQuickSettingsToggle('quick-settings-backlight', '_backlight'),
            () => this._applyQuickSettingsToggle('quick-settings-airplane-mode', '_rfkill'),
            () => this._applyDash(),
            () => this._applyDashIconSize(),
            () => this._applyDashSeparator(),
            () => this._classes.set(Main.uiGroup, 'actionbar-dt-no-dash-app-running', !this._bool('dash-app-running')),
            () => this._applyShowAppsButton(),
            () => this._applySearch(),
            () => this._applyTypeToSearch(),
            () => this._applyMaxSearchResults(),
            () => this._applyWorkspaceThumbnails(),
            () => this._applyWorkspaceSwitcherSize(),
            () => this._applyControlsLayout(),
            () => this._applyWorkspaceCornerSize(),
            () => this._applyWorkspacePeek(),
            () => this._applyWorkspaceThumbnailToMainView(),
            () => this._classes.set(Main.uiGroup, 'actionbar-dt-no-window-picker-icon', !this._bool('window-picker-icon')),
            () => this._applyWindowPreviewCaption(),
            () => this._applyWindowPreviewCloseButton(),
            () => this._applyStartupStatus(),
            () => this._applyAnimation(),
            () => this._applyOverlayKey(),
            () => this._applyWindowDemandsAttentionFocus(),
            () => this._applyWindowMaximizedOnCreate(),
            () => this._applyWorkspaceWrapAround(),
            () => this._applyWorkspacePopup(),
            () => this._applyOsd(),
            () => this._applyOsdPosition(),
            () => this._applyNotificationBannerPosition(),
            () => this._applySwitcherPopupDelay(),
            () => this._applyAltTabSizes(),
            () => this._applyBackgroundMenu(),
            () => this._applyRippleBox(),
            () => this._applyWindowMenu(),
            () => this._applyWindowMenuScreenshot(),
            () => this._applyLookingGlassSize(),
            () => this._classes.set(Main.uiGroup, 'actionbar-dt-accent-color-icon', this._bool('accent-color-icon')),
            () => this._classes.set(Main.uiGroup, 'actionbar-dt-theme', this._bool('theme')),
        ];
        for (const fn of groups)
            this._safe('apply', fn);
    }

    _applyKey(key) {
        if (!TWEAK_KEY_NAMES.includes(key))
            return;

        switch (key) {
        case 'panel':
        case 'panel-in-overview':
            this._applyPanelVisibility();
            break;
        case 'top-panel-position':
            this._applyPanelPosition();
            break;
        case 'panel-size':
            this._applyPanelSize();
            break;
        case 'panel-icon-size':
            this._applyPanelIconSize();
            break;
        case 'panel-button-padding-size':
            this._applyPanelButtonPadding();
            break;
        case 'panel-indicator-padding-size':
            this._applyPanelIndicatorPadding();
            break;
        case 'activities-button':
            this._applyStatusActor(key, Main.panel.statusArea.activities?.container);
            break;
        case 'clock-menu':
            this._applyStatusActor(key, Main.panel.statusArea.dateMenu?.container);
            break;
        case 'clock-menu-position':
        case 'clock-menu-position-offset':
            this._applyClockPosition();
            break;
        case 'keyboard-layout':
            this._applyStatusActor(key, Main.panel.statusArea.keyboard?.container);
            break;
        case 'accessibility-menu':
            this._applyStatusActor(key, Main.panel.statusArea.a11y?.container);
            break;
        case 'quick-settings':
            this._applyStatusActor(key, Main.panel.statusArea.quickSettings?.container);
            break;
        case 'power-icon':
            this._applyPowerIcon();
            break;
        case 'panel-notification-icon':
            this._applyStatusActor(key, Main.panel.statusArea.dateMenu?._indicator);
            break;
        case 'screen-sharing-indicator':
            this._applyScreenSharingIndicator();
            break;
        case 'screen-recording-indicator':
            this._applyScreenRecordingIndicator();
            break;
        case 'world-clock':
            this._applyStatusActor(key, Main.panel.statusArea.dateMenu?._clocksItem);
            break;
        case 'weather':
            this._applyStatusActor(key, Main.panel.statusArea.dateMenu?._weatherItem);
            break;
        case 'calendar':
            this._applyStatusActor(key, Main.panel.statusArea.dateMenu?._calendar);
            break;
        case 'events-button':
            this._applyStatusActor(key, Main.panel.statusArea.dateMenu?._eventsItem);
            break;
        case 'invert-calendar-column-items':
            this._applyInvertCalendarColumn();
            break;
        case 'quick-settings-dark-mode':
            this._applyQuickSettingsToggle(key, '_darkMode');
            break;
        case 'quick-settings-night-light':
            this._applyQuickSettingsToggle(key, '_nightLight');
            break;
        case 'quick-settings-do-not-disturb':
            this._applyQuickSettingsToggle(key, '_doNotDisturb');
            break;
        case 'quick-settings-backlight':
            this._applyQuickSettingsToggle(key, '_backlight');
            break;
        case 'quick-settings-airplane-mode':
            this._applyQuickSettingsToggle(key, '_rfkill');
            break;
        case 'dash':
            this._applyDash();
            break;
        case 'dash-icon-size':
            this._applyDashIconSize();
            break;
        case 'dash-separator':
            this._applyDashSeparator();
            break;
        case 'dash-app-running':
            this._classes.set(Main.uiGroup, 'actionbar-dt-no-dash-app-running', !this._bool(key));
            break;
        case 'show-apps-button':
            this._applyShowAppsButton();
            break;
        case 'search':
            this._applySearch();
            break;
        case 'type-to-search':
            this._applyTypeToSearch();
            break;
        case 'max-displayed-search-results':
            this._applyMaxSearchResults();
            break;
        case 'workspace':
        case 'workspace-switcher-should-show':
            this._applyWorkspaceThumbnails();
            break;
        case 'workspace-switcher-size':
            this._applyWorkspaceSwitcherSize();
            break;
        case 'workspaces-in-app-grid':
        case 'controls-manager-spacing-size':
            this._applyControlsLayout();
            break;
        case 'workspace-background-corner-size':
            this._applyWorkspaceCornerSize();
            break;
        case 'workspace-peek':
            this._applyWorkspacePeek();
            break;
        case 'workspace-thumbnail-to-main-view':
            this._applyWorkspaceThumbnailToMainView();
            break;
        case 'window-picker-icon':
            this._classes.set(Main.uiGroup, 'actionbar-dt-no-window-picker-icon', !this._bool(key));
            break;
        case 'window-preview-caption':
            this._applyWindowPreviewCaption();
            break;
        case 'window-preview-close-button':
            this._applyWindowPreviewCloseButton();
            break;
        case 'startup-status':
            this._applyStartupStatus();
            break;
        case 'animation':
            this._applyAnimation();
            break;
        case 'overlay-key':
        case 'double-super-to-appgrid':
            this._applyOverlayKey();
            break;
        case 'window-demands-attention-focus':
            this._applyWindowDemandsAttentionFocus();
            break;
        case 'window-maximized-on-create':
            this._applyWindowMaximizedOnCreate();
            break;
        case 'workspace-wrap-around':
            this._applyWorkspaceWrapAround();
            break;
        case 'workspace-popup':
            this._applyWorkspacePopup();
            break;
        case 'osd':
            this._applyOsd();
            break;
        case 'osd-position':
            this._applyOsdPosition();
            break;
        case 'notification-banner-position':
            this._applyNotificationBannerPosition();
            break;
        case 'switcher-popup-delay':
            this._applySwitcherPopupDelay();
            break;
        case 'alt-tab-window-preview-size':
        case 'alt-tab-small-icon-size':
        case 'alt-tab-icon-size':
            this._applyAltTabSizes();
            break;
        case 'background-menu':
            this._applyBackgroundMenu();
            break;
        case 'ripple-box':
            this._applyRippleBox();
            break;
        case 'window-menu':
            this._applyWindowMenu();
            break;
        case 'window-menu-take-screenshot-button':
            this._applyWindowMenuScreenshot();
            break;
        case 'looking-glass-width':
        case 'looking-glass-height':
            this._applyLookingGlassSize();
            break;
        case 'accent-color-icon':
            this._classes.set(Main.uiGroup, 'actionbar-dt-accent-color-icon', this._bool(key));
            break;
        case 'theme':
            this._classes.set(Main.uiGroup, 'actionbar-dt-theme', this._bool(key));
            break;
        }
    }

    _revertAll() {
        this._clearTimers();

        // Clear pending maximized-on-create listeners
        for (const [win, id] of this._maximizedPending) {
            try {
                win.disconnect(id);
            } catch {
                // Window may be finalized.
            }
        }
        this._maximizedPending.clear();

        this._restoreOverlayKey();
        this._restoreAnimation();
        this._restoreClockPosition();
        this._restoreInvertCalendarColumn();
        this._restoreTypeToSearch();
        this._restoreOsdPosition();
        this._restoreNotificationBannerPosition();
        this._restoreWorkspaceSwitcherSize();
        this._restoreDashIconSize();

        this._signals.disconnectAll();
        this._patches.restoreAll();
        this._hider.restoreAll();
        this._styles.restoreAll();
        this._classes.restoreAll();

        if (this._panelLayoutDirty || this._panelSizeDirty) {
            this._panelLayoutDirty = false;
            this._panelSizeDirty = false;
            Main.layoutManager._updateBoxes();
            Main.layoutManager._updateRegions();
        }

        if (this._overviewLayoutDirty) {
            this._overviewLayoutDirty = false;
            getControls()?.layout_manager?.layout_changed();
        }

        const thumbs = getControls()?._thumbnailsBox;
        if (thumbs)
            thumbs._updateShouldShow?.();

        if (this._lookingGlassDirty) {
            this._lookingGlassDirty = false;
            Main.lookingGlass?._resize?.();
        }
    }

    // ------------------------------------------------------------------ panel
    _applyStatusActor(_key, actor) {
        if (!actor)
            return;
        if (this._bool(_key))
            this._hider.restore(actor);
        else
            this._hider.hide(actor);
    }

    _applyPanelVisibility() {
        const showPanel = this._bool('panel');
        const showInOverview = this._bool('panel-in-overview');
        const panelBox = Main.layoutManager.panelBox;
        this._signals.disconnectGroup('panel-vis');

        if (showPanel && showInOverview) {
            this._hider.restore(panelBox);
            this._classes.set(Main.uiGroup, 'actionbar-dt-no-panel', false);
            if (this._panelLayoutDirty)
                Main.layoutManager._updateRegions();
            return;
        }

        this._panelLayoutDirty = true;
        const sync = inOverview => {
            const visible = inOverview ? showInOverview : showPanel;
            if (visible) {
                this._hider.restore(panelBox);
                this._classes.set(Main.uiGroup, 'actionbar-dt-no-panel', false);
            } else {
                this._hider.hide(panelBox);
                this._classes.set(Main.uiGroup, 'actionbar-dt-no-panel', true);
            }
            Main.layoutManager._updateRegions();
        };

        this._signals.connect('panel-vis', Main.overview, 'showing', () => sync(true));
        this._signals.connect('panel-vis', Main.overview, 'hiding', () => sync(false));
        sync(Boolean(Main.overview.visible));
    }

    _applyPanelPosition() {
        const pos = this._int('top-panel-position');
        const layoutProto = Object.getPrototypeOf(Main.layoutManager);
        this._signals.disconnectGroup('panel-pos');

        if (pos === 0) {
            this._patches.restoreGroup('panel-pos');
            this._classes.set(Main.uiGroup, 'actionbar-dt-bottom-panel', false);
            if (this._panelLayoutDirty) {
                Main.layoutManager._updateBoxes();
                Main.layoutManager._updateRegions();
            }
            return;
        }

        this._panelLayoutDirty = true;
        this._classes.set(Main.uiGroup, 'actionbar-dt-bottom-panel', true);

        const placeBottom = () => {
            const pm = Main.layoutManager.primaryMonitor;
            if (!pm)
                return;
            const targetY = pm.y + pm.height - Main.layoutManager.panelBox.height;
            if (Main.layoutManager.panelBox.x !== pm.x || Main.layoutManager.panelBox.y !== targetY)
                Main.layoutManager.panelBox.set_position(pm.x, targetY);
        };

        this._patches.override('panel-pos', layoutProto, '_updateBoxes', original => function () {
            original.call(this);
            placeBottom();
        });

        this._signals.connect('panel-pos', Main.layoutManager.panelBox, 'notify::height', () => {
            placeBottom();
            Main.layoutManager._queueUpdateRegions();
        });
        this._signals.connect('panel-pos', Main.layoutManager, 'monitors-changed', () => {
            placeBottom();
            Main.layoutManager._queueUpdateRegions();
        });
        placeBottom();
        Main.layoutManager._updateRegions();
    }

    _applyPanelSize() {
        const size = this._int('panel-size');
        if (size <= 0) {
            this._styles.restore(Main.panel);
            if (this._panelSizeDirty) {
                this._panelSizeDirty = false;
                Main.layoutManager._updateBoxes();
                Main.layoutManager._updateRegions();
            }
            return;
        }

        this._panelSizeDirty = true;
        this._styles.set(Main.panel, `height: ${size}px;`);
        Main.layoutManager._updateBoxes();
        Main.layoutManager._updateRegions();
    }

    _applyPanelIconSize() {
        const size = this._int('panel-icon-size');
        this._classes.replaceGroup(
            Main.uiGroup,
            'panel-icon-size',
            size > 0 ? `actionbar-dt-panel-icon-size-${size}` : null
        );
    }

    _applyPanelButtonPadding() {
        const px = paddingPixelsFor(this._int('panel-button-padding-size'));
        this._classes.replaceGroup(
            Main.uiGroup,
            'panel-btn-pad',
            px !== null ? `actionbar-dt-panel-btn-pad-${px}` : null
        );
    }

    _applyPanelIndicatorPadding() {
        const px = paddingPixelsFor(this._int('panel-indicator-padding-size'));
        this._classes.replaceGroup(
            Main.uiGroup,
            'panel-ind-pad',
            px !== null ? `actionbar-dt-panel-ind-pad-${px}` : null
        );
    }

    _applyClockPosition() {
        const dateMenu = Main.panel.statusArea.dateMenu;
        const container = dateMenu?.container;
        if (!container)
            return;

        const pos = this._int('clock-menu-position');
        const offset = this._int('clock-menu-position-offset');
        if (pos === 0 && offset === 0) {
            this._restoreClockPosition();
            return;
        }

        if (!this._origClockSlot) {
            const parent = container.get_parent();
            if (!parent)
                return;
            const index = parent.get_children().indexOf(container);
            this._origClockSlot = {container, parent, index: Math.max(0, index)};
        }

        const boxName = clockBoxNameFor(pos);
        const targetBox = boxName === 'left'
            ? Main.panel._leftBox
            : (boxName === 'right' ? Main.panel._rightBox : Main.panel._centerBox);
        if (!targetBox)
            return;

        const curParent = container.get_parent();
        if (curParent)
            curParent.remove_child(container);
        const targetIndex = Math.max(0, Math.min(offset, targetBox.get_n_children()));
        targetBox.insert_child_at_index(container, targetIndex);
    }

    _restoreClockPosition() {
        if (!this._origClockSlot)
            return;
        const {container, parent, index} = this._origClockSlot;
        this._origClockSlot = null;
        try {
            const curParent = container.get_parent();
            if (curParent)
                curParent.remove_child(container);
            const safeIdx = Math.max(0, Math.min(index, parent.get_n_children()));
            parent.insert_child_at_index(container, safeIdx);
        } catch {
            // Ignore if panel box was disposed during shell teardown.
        }
    }

    _applyPowerIcon() {
        const powerActor = Main.panel.statusArea.quickSettings?._system ?? null;
        this._applyStatusActor('power-icon', powerActor);
    }

    _applyScreenSharingIndicator() {
        const actor = Main.panel.statusArea.screenSharing?.container ?? null;
        this._applyStatusActor('screen-sharing-indicator', actor);
    }

    _applyScreenRecordingIndicator() {
        const actor = Main.panel.statusArea.screenRecording?.container ?? null;
        const remote = Main.panel.statusArea.quickSettings?._remoteAccess?._indicator ?? null;
        if (this._bool('screen-recording-indicator')) {
            if (actor)
                this._hider.restore(actor);
            if (remote)
                this._hider.restore(remote);
        } else {
            if (actor)
                this._hider.hide(actor);
            if (remote)
                this._hider.hide(remote);
        }
    }

    _applyInvertCalendarColumn() {
        const calendar = Main.panel.statusArea.dateMenu?._calendar;
        const column = calendar?.get_parent();
        if (!column)
            return;

        if (!this._bool('invert-calendar-column-items')) {
            this._restoreInvertCalendarColumn();
            return;
        }

        if (!this._origCalendarOrder) {
            this._origCalendarOrder = {
                column,
                children: column.get_children(),
            };
        }

        const reversed = [...this._origCalendarOrder.children].reverse();
        for (let i = 0; i < reversed.length; i++)
            column.set_child_at_index(reversed[i], i);
    }

    _restoreInvertCalendarColumn() {
        if (!this._origCalendarOrder)
            return;
        const {column, children} = this._origCalendarOrder;
        this._origCalendarOrder = null;
        try {
            const existing = new Set(column.get_children());
            let idx = 0;
            for (const child of children) {
                if (existing.has(child))
                    column.set_child_at_index(child, idx++);
            }
        } catch {
            // Ignore disposed calendar column.
        }
    }

    _applyQuickSettingsToggle(key, propName) {
        const indicator = Main.panel.statusArea.quickSettings?.[propName];
        const items = indicator?.quickSettingsItems ?? [];
        const show = this._bool(key);
        for (const item of items) {
            if (show)
                this._hider.restore(item);
            else
                this._hider.hide(item);
        }
    }

    // ------------------------------------------------------------------- dash
    _applyDash() {
        const dash = Main.overview.dash;
        if (!dash)
            return;
        if (this._bool('dash')) {
            this._hider.restore(dash);
        } else {
            this._overviewLayoutDirty = true;
            this._hider.hide(dash);
        }
        getControls()?.layout_manager?.layout_changed();
    }

    _applyDashIconSize() {
        const dash = Main.overview.dash;
        const size = normalizeDashIconSize(this._int('dash-icon-size'));
        if (!dash)
            return;

        if (size === 0) {
            this._restoreDashIconSize();
            return;
        }

        if (this._origDashIconSize === null)
            this._origDashIconSize = dash.iconSize;

        this._classes.replaceGroup(Main.uiGroup, 'dash-icon-size', `actionbar-dt-dash-icon-size-${size}`);
        this._patches.override('dash-icon-size', Dash.Dash.prototype, '_adjustIconSize', () => function () {
            const iconChildren = this._box.get_children().filter(actor =>
                actor.child?._delegate?.icon && !actor.animatingOut);
            iconChildren.push(this._showAppsIcon);
            if (this.iconSize !== size) {
                this.iconSize = size;
                this.emit('icon-size-changed');
            }
            for (const item of iconChildren)
                item.child._delegate.icon.setIconSize(size);
        });
        dash._adjustIconSize();
    }

    _restoreDashIconSize() {
        this._patches.restoreGroup('dash-icon-size');
        this._classes.replaceGroup(Main.uiGroup, 'dash-icon-size', null);
        if (this._origDashIconSize !== null) {
            const dash = Main.overview.dash;
            const prev = this._origDashIconSize;
            this._origDashIconSize = null;
            if (dash) {
                dash.iconSize = prev;
                dash._adjustIconSize?.();
            }
        }
    }

    _applyDashSeparator() {
        const dash = Main.overview.dash;
        const show = this._bool('dash-separator');
        if (show) {
            this._patches.restoreGroup('dash-separator');
            if (dash?._separator)
                this._hider.restore(dash._separator);
            return;
        }

        const hider = this._hider;
        this._patches.override('dash-separator', Dash.Dash.prototype, '_redisplay', original => function (...args) {
            const ret = original.call(this, ...args);
            if (this._separator)
                hider.hide(this._separator);
            return ret;
        });
        if (dash?._separator)
            this._hider.hide(dash._separator);
    }

    _applyShowAppsButton() {
        const showApps = Main.overview.dash?._showAppsIcon;
        if (!showApps)
            return;
        if (this._bool('show-apps-button'))
            this._hider.restore(showApps);
        else
            this._hider.hide(showApps);
    }

    // --------------------------------------------------------------- overview
    _applySearch() {
        const bin = getControls()?._searchEntryBin;
        const show = this._bool('search');
        this._classes.set(Main.uiGroup, 'actionbar-dt-no-search', !show);
        if (!bin)
            return;
        if (show) {
            this._hider.restore(bin);
        } else {
            this._overviewLayoutDirty = true;
            this._hider.hide(bin);
        }
        getControls()?.layout_manager?.layout_changed();
    }

    _applyTypeToSearch() {
        const sc = getControls()?.searchController;
        this._signals.disconnectGroup('type-to-search');

        if (this._bool('type-to-search')) {
            this._restoreTypeToSearch();
            return;
        }

        const clearInterceptor = () => {
            sc?._text?.set_input_interceptor(null);
        };
        this._signals.connect('type-to-search', Main.overview, 'showing', () => {
            this._addTimeout(0, clearInterceptor);
        });
        if (Main.overview.visible)
            clearInterceptor();
    }

    _restoreTypeToSearch() {
        const sc = getControls()?.searchController;
        if (Main.overview.visible && sc?._text)
            sc._text.set_input_interceptor(global.stage);
    }

    _applyMaxSearchResults() {
        const max = this._int('max-displayed-search-results');
        if (max <= 0) {
            this._patches.restoreGroup('max-search');
            return;
        }
        this._patches.override(
            'max-search',
            Search.ListSearchResults.prototype,
            '_getMaxDisplayedResults',
            () => () => max
        );
    }

    _applyWorkspaceThumbnails() {
        const showWorkspace = this._bool('workspace');
        const alwaysShow = this._bool('workspace-switcher-should-show');
        const thumbs = getControls()?._thumbnailsBox;

        if (showWorkspace && !alwaysShow) {
            this._patches.restoreGroup('ws-thumbs');
            if (thumbs) {
                this._hider.restore(thumbs);
                thumbs._updateShouldShow?.();
            }
            return;
        }

        this._overviewLayoutDirty = true;
        this._patches.override(
            'ws-thumbs',
            WorkspaceThumbnail.ThumbnailsBox.prototype,
            '_updateShouldShow',
            () => function () {
                const shouldShow = showWorkspace ? (alwaysShow ? true : this._shouldShow) : false;
                if (this._shouldShow === shouldShow)
                    return;
                this._shouldShow = shouldShow;
                this.notify('should-show');
            }
        );

        if (thumbs) {
            if (!showWorkspace) {
                this._hider.hide(thumbs);
            } else {
                this._hider.restore(thumbs);
                thumbs._shouldShow = true;
                thumbs.notify('should-show');
            }
            thumbs.queue_relayout();
        }
    }

    _applyWorkspaceSwitcherSize() {
        const scale = workspaceSwitcherScaleFor(this._int('workspace-switcher-size'));
        const thumbs = getControls()?._thumbnailsBox;
        if (scale === null) {
            this._restoreWorkspaceSwitcherSize();
            return;
        }

        if (this._origThumbScale === null && thumbs)
            this._origThumbScale = thumbs._maxThumbnailScale;

        this._patches.override(
            'ws-thumb-size',
            WorkspaceThumbnail.ThumbnailsBox.prototype,
            '_init',
            original => function (...args) {
                original.call(this, ...args);
                this._maxThumbnailScale = scale;
            }
        );

        if (thumbs) {
            thumbs._maxThumbnailScale = scale;
            thumbs.queue_relayout();
        }
    }

    _restoreWorkspaceSwitcherSize() {
        this._patches.restoreGroup('ws-thumb-size');
        const thumbs = getControls()?._thumbnailsBox;
        if (this._origThumbScale !== null) {
            const orig = this._origThumbScale;
            this._origThumbScale = null;
            if (thumbs) {
                thumbs._maxThumbnailScale = orig;
                thumbs.queue_relayout();
            }
        }
    }

    _applyControlsLayout() {
        const showWsInAppGrid = this._bool('workspaces-in-app-grid');
        const customSpacing = this._int('controls-manager-spacing-size');
        const proto = getControlsLayoutProto();
        if (!proto)
            return;

        if (showWsInAppGrid && customSpacing <= 0) {
            this._patches.restoreGroup('controls-layout');
            if (this._overviewLayoutDirty)
                getControls()?.layout_manager?.layout_changed();
            return;
        }

        this._overviewLayoutDirty = true;
        const {ControlsState} = OverviewControls;

        if (!showWsInAppGrid) {
            this._patches.override('controls-layout', proto, '_computeWorkspacesBoxForState',
                original => function (state, box, searchHeight, dashHeight, thumbnailsHeight, spacing) {
                    const out = original.call(this, state, box, searchHeight, dashHeight, thumbnailsHeight, spacing);
                    if (state === ControlsState.APP_GRID) {
                        out.set_origin(0, this._workAreaBox.y1 + searchHeight + spacing);
                        out.set_size(box.get_width(), 0);
                    }
                    return out;
                });
            this._patches.override('controls-layout', proto, '_getAppDisplayBoxForState',
                original => function (state, box, searchHeight, dashHeight, workspacesBox, spacing) {
                    if (state !== ControlsState.APP_GRID)
                        return original.call(this, state, box, searchHeight, dashHeight, workspacesBox, spacing);
                    const [width, height] = box.get_size();
                    const appBox = new Clutter.ActorBox();
                    appBox.set_origin(0, this._workAreaBox.y1 + searchHeight + spacing);
                    appBox.set_size(width, Math.max(0, height - searchHeight - spacing - dashHeight - spacing));
                    return appBox;
                });
        } else {
            this._patches.restoreMethod('controls-layout', proto, '_computeWorkspacesBoxForState');
            this._patches.restoreMethod('controls-layout', proto, '_getAppDisplayBoxForState');
        }

        if (customSpacing > 0) {
            this._patches.override('controls-layout', proto, 'vfunc_allocate', () => function (_container, box) {
                const childBox = new Clutter.ActorBox();
                const startY = this._workAreaBox.y1;
                box.y1 += startY;
                const [width, height] = box.get_size();
                const spacing = customSpacing > 0 ? customSpacing : Math.round(height * VERTICAL_SPACING_RATIO);
                let availableHeight = height;

                const [searchHeight] = this._searchEntry.get_preferred_height(width);
                childBox.set_origin(0, startY);
                childBox.set_size(width, searchHeight);
                this._searchEntry.allocate(childBox);
                availableHeight -= searchHeight + spacing;

                const maxDashHeight = Math.round(box.get_height() * DASH_MAX_HEIGHT_RATIO);
                this._dash.setMaxSize(width, maxDashHeight);
                let [, dashHeight] = this._dash.get_preferred_height(width);
                dashHeight = Math.min(dashHeight, maxDashHeight);
                childBox.set_origin(0, startY + height - dashHeight);
                childBox.set_size(width, dashHeight);
                this._dash.allocate(childBox);
                availableHeight -= dashHeight + spacing;

                let thumbnailsHeight = 0;
                if (this._workspacesThumbnails.visible) {
                    const {expandFraction} = this._workspacesThumbnails;
                    [thumbnailsHeight] = this._workspacesThumbnails.get_preferred_height(width);
                    thumbnailsHeight = Math.min(
                        thumbnailsHeight * expandFraction,
                        height * this._workspacesThumbnails.maxThumbnailScale);
                    childBox.set_origin(0, startY + searchHeight + Math.round(spacing * THUMBNAILS_SPACING_ADJUSTMENT_TOP));
                    childBox.set_size(width, thumbnailsHeight);
                    this._workspacesThumbnails.allocate(childBox);
                }

                let params = [box, searchHeight, dashHeight, thumbnailsHeight, spacing];
                const transitionParams = this._stateAdjustment.getStateTransitionParams();
                for (const state of Object.values(ControlsState)) {
                    this._cachedWorkspaceBoxes.set(
                        state, this._computeWorkspacesBoxForState(state, ...params));
                }

                const workspacesBox = !transitionParams.transitioning
                    ? this._cachedWorkspaceBoxes.get(transitionParams.currentState)
                    : this._cachedWorkspaceBoxes.get(transitionParams.initialState)
                        .interpolate(
                            this._cachedWorkspaceBoxes.get(transitionParams.finalState),
                            transitionParams.progress);
                this._workspacesDisplay.allocate(workspacesBox);

                if (this._appDisplay.visible) {
                    const workspaceAppGridBox = this._cachedWorkspaceBoxes.get(ControlsState.APP_GRID);
                    params = [box, searchHeight, dashHeight, workspaceAppGridBox, spacing];
                    const appDisplayBox = !transitionParams.transitioning
                        ? this._getAppDisplayBoxForState(transitionParams.currentState, ...params)
                        : this._getAppDisplayBoxForState(transitionParams.initialState, ...params)
                            .interpolate(
                                this._getAppDisplayBoxForState(transitionParams.finalState, ...params),
                                transitionParams.progress);
                    this._appDisplay.allocate(appDisplayBox);
                }

                childBox.set_origin(0, startY + searchHeight + spacing);
                childBox.set_size(width, Math.max(0, availableHeight));
                this._searchController.allocate(childBox);
                this._runPostAllocation();
            });
        } else {
            this._patches.restoreMethod('controls-layout', proto, 'vfunc_allocate');
        }

        getControls()?.layout_manager?.layout_changed();
    }

    _applyWorkspaceCornerSize() {
        const px = cornerRadiusPixelsFor(this._int('workspace-background-corner-size'));
        if (px === null) {
            this._patches.restoreGroup('ws-corner');
            return;
        }
        this._patches.override(
            'ws-corner',
            Workspace.WorkspaceBackground.prototype,
            '_updateBorderRadius',
            () => function () {
                const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
                const radius = scaleFactor * px;
                const content = this._bgManager?.backgroundActor?.content;
                if (content)
                    content.rounded_clip_radius = radius * (this._stateAdjustment?.value ?? 1);
            }
        );
    }

    _applyWorkspacePeek() {
        if (this._bool('workspace-peek')) {
            this._patches.restoreGroup('ws-peek');
            return;
        }
        this._patches.override(
            'ws-peek',
            WorkspacesView.WorkspacesView.prototype,
            '_getSpacing',
            () => function (box) {
                return box.get_width();
            }
        );
    }

    _applyWorkspaceThumbnailToMainView() {
        if (!this._bool('workspace-thumbnail-to-main-view')) {
            this._patches.restoreGroup('ws-thumb-main');
            return;
        }
        this._patches.override(
            'ws-thumb-main',
            WorkspaceThumbnail.WorkspaceThumbnail.prototype,
            'activate',
            () => function (time) {
                if (this.state > WorkspaceThumbnail.ThumbnailState.NORMAL)
                    return;
                const showAppsBtn = Main.overview.dash?.showAppsButton;
                if (showAppsBtn?.checked)
                    showAppsBtn.checked = false;
                if (this.metaWorkspace.active)
                    Main.overview.hide();
                else
                    this.metaWorkspace.activate(time);
            }
        );
    }

    _applyWindowPreviewCaption() {
        if (this._bool('window-preview-caption')) {
            this._patches.restoreGroup('preview-caption');
            return;
        }
        this._patches.override(
            'preview-caption',
            WindowPreview.WindowPreview.prototype,
            'showOverlay',
            original => function (animate) {
                original.call(this, animate);
                if (this._title)
                    this._title.hide();
            }
        );
    }

    _applyWindowPreviewCloseButton() {
        if (this._bool('window-preview-close-button')) {
            this._patches.restoreGroup('preview-close');
            return;
        }
        this._patches.override(
            'preview-close',
            WindowPreview.WindowPreview.prototype,
            '_windowCanClose',
            () => () => false
        );
    }

    // --------------------------------------------------------------- behavior
    _applyStartupStatus() {
        this._signals.disconnectGroup('startup-status');
        if (this._int('startup-status') !== 0 || !Main.layoutManager._startingUp) {
            this._patches.restoreGroup('startup-status');
            return;
        }
        this._patches.override(
            'startup-status',
            Main.overview,
            'runStartupAnimation',
            () => async () => Promise.resolve()
        );
        this._signals.connect('startup-status', Main.layoutManager, 'startup-complete', () => {
            this._patches.restoreGroup('startup-status');
            this._signals.disconnectGroup('startup-status');
        });
    }

    _applyAnimation() {
        const stSettings = St.Settings.get();
        const {disable, factor} = animationFactorFor(this._int('animation'));

        if (this._origSlowDownFactor === null)
            this._origSlowDownFactor = stSettings.slow_down_factor;

        if (disable) {
            stSettings.slow_down_factor = this._origSlowDownFactor;
            if (!this._animationsInhibited) {
                stSettings.inhibit_animations();
                this._animationsInhibited = true;
            }
        } else {
            if (this._animationsInhibited) {
                stSettings.uninhibit_animations();
                this._animationsInhibited = false;
            }
            stSettings.slow_down_factor = factor !== null ? factor : this._origSlowDownFactor;
        }
    }

    _restoreAnimation() {
        const stSettings = St.Settings.get();
        if (this._animationsInhibited) {
            stSettings.uninhibit_animations();
            this._animationsInhibited = false;
        }
        if (this._origSlowDownFactor !== null) {
            stSettings.slow_down_factor = this._origSlowDownFactor;
            this._origSlowDownFactor = null;
        }
    }

    _applyOverlayKey() {
        const allowOverlay = this._bool('overlay-key');
        const allowDouble = this._bool('double-super-to-appgrid');

        if (allowOverlay && allowDouble) {
            this._restoreOverlayKey();
            return;
        }

        // Disconnect any previous custom handler before searching for GNOME's handler.
        if (this._customOverlayHandlerId) {
            try {
                global.display.disconnect(this._customOverlayHandlerId);
            } catch {
                // Ignore disposed display.
            }
            this._customOverlayHandlerId = 0;
        }

        if (!this._blockedOverlayHandlerId) {
            const found = GObject.signal_handler_find(global.display, {signalId: 'overlay-key'});
            if (found) {
                GObject.signal_handler_block(global.display, found);
                this._blockedOverlayHandlerId = found;
            }
        }

        if (allowOverlay && !allowDouble) {
            this._customOverlayHandlerId = global.display.connect('overlay-key', () => {
                Main.overview.toggle();
            });
        }
    }

    _restoreOverlayKey() {
        if (this._customOverlayHandlerId) {
            try {
                global.display.disconnect(this._customOverlayHandlerId);
            } catch {
                // Ignore disposed display.
            }
            this._customOverlayHandlerId = 0;
        }
        if (this._blockedOverlayHandlerId) {
            try {
                GObject.signal_handler_unblock(global.display, this._blockedOverlayHandlerId);
            } catch {
                // Ignore disposed display.
            }
            this._blockedOverlayHandlerId = 0;
        }
    }

    _applyWindowDemandsAttentionFocus() {
        if (!this._bool('window-demands-attention-focus')) {
            this._patches.restoreGroup('win-attention');
            return;
        }
        const handler = Main.windowAttentionHandler;
        if (!handler)
            return;
        this._patches.override(
            'win-attention',
            handler,
            '_onWindowDemandsAttention',
            () => (_display, window) => {
                if (!window || window.has_focus() || window.is_skip_taskbar())
                    return;
                Main.activateWindow(window);
            }
        );
    }

    _applyWindowMaximizedOnCreate() {
        this._signals.disconnectGroup('win-max-create');
        if (!this._bool('window-maximized-on-create')) {
            for (const [win, id] of this._maximizedPending) {
                try {
                    win.disconnect(id);
                } catch {
                    // Ignore finalized window.
                }
            }
            this._maximizedPending.clear();
            return;
        }

        this._signals.connect('win-max-create', global.display, 'window-created', (_display, win) => {
            if (!win || win.get_window_type() !== Meta.WindowType.NORMAL ||
                win.get_transient_for?.() !== null || win.is_skip_taskbar?.())
                return;
            const id = win.connect('shown', () => {
                this._maximizedPending.delete(win);
                try {
                    win.disconnect(id);
                } catch {
                    // Ignore.
                }
                if (win.can_maximize() && !win.is_maximized() && !win.is_fullscreen())
                    win.maximize();
            });
            this._maximizedPending.set(win, id);
        });
    }

    _applyWorkspaceWrapAround() {
        if (!this._bool('workspace-wrap-around')) {
            this._patches.restoreGroup('ws-wrap');
            return;
        }
        this._patches.override(
            'ws-wrap',
            Meta.Workspace.prototype,
            'get_neighbor',
            original => function (direction) {
                const neighbor = original.call(this, direction);
                if (neighbor !== this)
                    return neighbor;

                const wm = global.workspace_manager;
                const count = wm.get_n_workspaces();
                if (count <= 1)
                    return neighbor;

                const idx = this.index();
                const vertical = wm.layout_rows === -1;
                const forward = vertical
                    ? direction === Meta.MotionDirection.DOWN
                    : direction === Meta.MotionDirection.RIGHT;
                const backward = vertical
                    ? direction === Meta.MotionDirection.UP
                    : direction === Meta.MotionDirection.LEFT;

                if (forward && idx === count - 1)
                    return wm.get_workspace_by_index(0) ?? neighbor;
                if (backward && idx === 0)
                    return wm.get_workspace_by_index(count - 1) ?? neighbor;
                return neighbor;
            }
        );
    }

    _applyWorkspacePopup() {
        if (this._bool('workspace-popup')) {
            this._patches.restoreGroup('ws-popup');
            return;
        }
        this._patches.override(
            'ws-popup',
            WorkspaceSwitcherPopup.WorkspaceSwitcherPopup.prototype,
            'display',
            () => () => {}
        );
    }

    _applyOsd() {
        if (this._bool('osd')) {
            this._patches.restoreGroup('osd');
            return;
        }
        this._patches.override(
            'osd',
            Main.osdWindowManager,
            '_showOsdWindow',
            () => () => {}
        );
        Main.osdWindowManager.hideAll?.();
    }

    _applyOsdPosition() {
        const align = osdAlignmentFor(this._int('osd-position'));
        const mgr = Main.osdWindowManager;
        if (!mgr)
            return;

        if (align.isDefault) {
            this._restoreOsdPosition();
            return;
        }

        const applyToWindows = () => {
            const windows = mgr._osdWindows ?? [];
            for (const win of windows) {
                if (!win)
                    continue;
                if (!this._origOsdAligns.has(win))
                    this._origOsdAligns.set(win, {x: win.x_align, y: win.y_align});
                win.x_align = clutterAlign(align.x);
                win.y_align = clutterAlign(align.y);
            }
        };

        this._patches.override('osd-pos', mgr, '_monitorsChanged', original => function (...args) {
            original.call(this, ...args);
            applyToWindows();
        });
        applyToWindows();
    }

    _restoreOsdPosition() {
        this._patches.restoreGroup('osd-pos');
        for (const [win, saved] of this._origOsdAligns) {
            try {
                win.x_align = saved.x;
                win.y_align = saved.y;
            } catch {
                // Ignore destroyed OSD window.
            }
        }
        this._origOsdAligns.clear();
    }

    _applyNotificationBannerPosition() {
        const tray = Main.messageTray;
        const bin = tray?._bannerBin;
        if (!tray || !bin)
            return;

        const align = notificationAlignmentFor(this._int('notification-banner-position'));
        if (align.isDefault) {
            this._restoreNotificationBannerPosition();
            return;
        }

        if (this._origBannerAlignment === null)
            this._origBannerAlignment = tray.bannerAlignment;
        if (this._origBannerYAlign === null)
            this._origBannerYAlign = bin.y_align;

        tray.bannerAlignment = clutterAlign(align.x);
        bin.y_align = clutterAlign(align.y);

        if (align.isBottom) {
            this._patches.override('notif-pos', tray, '_showNotification', original => function (...args) {
                original.call(this, ...args);
                if (this._bannerBin && this._banner)
                    this._bannerBin.y = this._banner.height;
            });
            this._patches.override('notif-pos', tray, '_hideNotification', original => function (animate) {
                original.call(this, animate);
                if (this._bannerBin && animate) {
                    const tr = this._bannerBin.get_transition('y');
                    if (tr)
                        tr.set_to(this._bannerBin.height);
                }
            });
        } else {
            this._patches.restoreGroup('notif-pos');
        }
    }

    _restoreNotificationBannerPosition() {
        this._patches.restoreGroup('notif-pos');
        const tray = Main.messageTray;
        if (tray && this._origBannerAlignment !== null) {
            tray.bannerAlignment = this._origBannerAlignment;
            this._origBannerAlignment = null;
        }
        if (tray?._bannerBin && this._origBannerYAlign !== null) {
            tray._bannerBin.y_align = this._origBannerYAlign;
            this._origBannerYAlign = null;
        }
    }

    _applySwitcherPopupDelay() {
        if (this._bool('switcher-popup-delay')) {
            this._patches.restoreGroup('switcher-delay');
            return;
        }
        this._patches.override(
            'switcher-delay',
            SwitcherPopup.SwitcherPopup.prototype,
            'show',
            original => function (backward, binding, mask) {
                const ok = original.call(this, backward, binding, mask);
                if (ok && this._initialDelayTimeoutId)
                    this._showImmediately();
                return ok;
            }
        );
    }

    _applyAltTabSizes() {
        const iconSize = normalizeAltTabSize(this._int('alt-tab-icon-size'));
        const previewSize = normalizeAltTabSize(this._int('alt-tab-window-preview-size'));
        const smallIconSize = normalizeAltTabSize(this._int('alt-tab-small-icon-size'));

        if (iconSize > 0) {
            this._patches.override(
                'alt-tab-icon',
                AltTab.AppIcon.prototype,
                'set_size',
                original => function (_size) {
                    return original.call(this, iconSize);
                }
            );
        } else {
            this._patches.restoreGroup('alt-tab-icon');
        }

        if (previewSize > 0 || smallIconSize > 0) {
            this._patches.override(
                'alt-tab-win',
                AltTab.WindowIcon.prototype,
                '_init',
                original => function (window, mode) {
                    original.call(this, window, mode);
                    const scaleFactor = St.ThemeContext.get_for_stage(global.stage).scale_factor;
                    if (previewSize > 0 && this._icon) {
                        this._icon.set_size(previewSize * scaleFactor, previewSize * scaleFactor);
                        const first = this._icon.get_first_child();
                        if (first)
                            first.set_size(previewSize * scaleFactor, previewSize * scaleFactor);
                    }
                    if (smallIconSize > 0 && this._icon && this._icon.get_n_children() > 1 && this.app) {
                        const oldSmall = this._icon.get_child_at_index(1);
                        if (oldSmall) {
                            const replacement = this._createAppIcon(this.app, smallIconSize);
                            this._icon.replace_child(oldSmall, replacement);
                        }
                    }
                }
            );
        } else {
            this._patches.restoreGroup('alt-tab-win');
        }
    }

    _applyBackgroundMenu() {
        if (this._bool('background-menu')) {
            this._patches.restoreGroup('bg-menu');
            return;
        }
        this._patches.override(
            'bg-menu',
            BackgroundMenu.BackgroundMenu.prototype,
            'open',
            () => () => {}
        );
    }

    _applyRippleBox() {
        if (this._bool('ripple-box')) {
            this._patches.restoreGroup('ripple-box');
            return;
        }
        this._patches.override(
            'ripple-box',
            Ripples.Ripples.prototype,
            'playAnimation',
            () => () => {}
        );
    }

    _applyWindowMenu() {
        if (this._bool('window-menu')) {
            this._patches.restoreGroup('win-menu');
            return;
        }
        this._patches.override(
            'win-menu',
            WindowMenu.WindowMenuManager.prototype,
            'showWindowMenuForWindow',
            () => () => {}
        );
    }

    _applyWindowMenuScreenshot() {
        if (this._bool('window-menu-take-screenshot-button')) {
            this._patches.restoreGroup('win-menu-shot');
            return;
        }
        this._patches.override(
            'win-menu-shot',
            WindowMenu.WindowMenu.prototype,
            '_buildMenu',
            original => function (window) {
                original.call(this, window);
                const items = this._getMenuItems();
                if (items.length > 0)
                    items[0].destroy();
            }
        );
    }

    _applyLookingGlassSize() {
        const wRatio = lookingGlassRatioFor(this._int('looking-glass-width'));
        const hRatio = lookingGlassRatioFor(this._int('looking-glass-height'));

        if (wRatio === null && hRatio === null) {
            this._patches.restoreGroup('looking-glass');
            if (this._lookingGlassDirty) {
                this._lookingGlassDirty = false;
                Main.lookingGlass?._resize?.();
            }
            return;
        }

        this._lookingGlassDirty = true;
        this._patches.override(
            'looking-glass',
            LookingGlass.LookingGlass.prototype,
            '_resize',
            () => function () {
                const primary = Main.layoutManager.primaryMonitor;
                const myWidth = primary.width * (wRatio ?? 0.7);
                const availableHeight = primary.height - Main.layoutManager.keyboardBox.height;
                const myHeight = hRatio !== null
                    ? primary.height * hRatio
                    : Math.min(primary.height * 0.7, availableHeight * 0.9);
                this.x = primary.x + (primary.width - myWidth) / 2;
                this._hiddenY = primary.y + Main.layoutManager.panelBox.height - myHeight;
                this._targetY = this._hiddenY + myHeight;
                this.y = this._hiddenY;
                this.width = myWidth;
                this.height = myHeight;
                this._objInspector.set_size(Math.floor(myWidth * 0.8), Math.floor(myHeight * 0.8));
                this._objInspector.set_position(
                    this.x + Math.floor(myWidth * 0.1),
                    this._targetY + Math.floor(myHeight * 0.1)
                );
            }
        );
        Main.lookingGlass?._resize?.();
    }
}

export default DesktopTweaks;
