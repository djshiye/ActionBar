// SPDX-License-Identifier: GPL-2.0-or-later
// ActionBar Window Memory: remembers and restores window size, position,
// monitor, workspace, and state without storing or logging window titles.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {
    computeRestoreRect,
    isOutsideWorkArea,
    resolveTargetMonitor,
    toRelativeState,
} from './placement.js';
import {
    DEFAULT_OPTIONS,
    MAX_SLOTS,
    getSavedSlot,
    parsePerAppRules,
    parseSavedStates,
    resolveEffectiveOptions,
    sanitizeExcludedClasses,
    sanitizeWmClass,
    serializeSavedStates,
    upsertSlotState,
} from './storage.js';

const DISPLAY_CONFIG_BUS = 'org.gnome.Mutter.DisplayConfig';
const DISPLAY_CONFIG_PATH = '/org/gnome/Mutter/DisplayConfig';
const DISPLAY_CONFIG_REPLY = '(ua((ssss)a(siiddada{sv})a{sv})a(iiduba(ssss)a{sv})a{sv})';

const SAVE_DEBOUNCE_MS = 400;
const SETTLE_REAPPLY_MS = 80;
const RESTORE_GUARD_MS = 600;
const MONITOR_COOLDOWN_MS = 1500;
const MONITOR_RESCUE_MS = 300;

const GLOBAL_SETTING_KEYS = [
    ['enabled', 'enabled'],
    ['restore-size', 'restoreSize'],
    ['restore-position', 'restorePosition'],
    ['restore-maximized', 'restoreMaximized'],
    ['restore-workspace', 'restoreWorkspace'],
    ['switch-to-workspace', 'switchToWorkspace'],
    ['restore-minimized', 'restoreMinimized'],
    ['restore-above', 'restoreAbove'],
    ['restore-sticky', 'restoreSticky'],
    ['avoid-overlap', 'avoidOverlap'],
    ['locked', 'locked'],
];

export class WindowMemory {
    constructor(settings, extension = null) {
        this._settings = settings;
        this._extension = extension;

        this._enabled = false;
        this._active = false;
        this._writingStates = false;
        this._dirtyStates = false;
        this._monitorCooldown = false;

        this._globalOptions = {...DEFAULT_OPTIONS};
        this._perAppRules = {};
        this._excludedSet = new Set();
        this._states = {};

        this._windows = new Map();
        this._globalSignals = [];
        this._settingsSignals = [];
        this._timers = new Set();
        this._connectorByIndex = new Map();
        this._scaleByIndex = new Map();

        this._saveTimerId = 0;
        this._cooldownTimerId = 0;
        this._rescueTimerId = 0;
        this._cancellable = null;
    }

    enable() {
        this._safe('enable', () => {
            if (this._enabled)
                return;
            this._enabled = true;

            this._loadAllSettings();
            if (this._settings) {
                const id = this._settings.connect('changed', (_settings, key) => {
                    this._safe(`settings:${key}`, () => this._onSettingChanged(key));
                });
                this._settingsSignals.push(id);
            }

            if (this._globalOptions.enabled)
                this._activate();
        });
    }

    disable() {
        this._safe('disable', () => {
            if (!this._enabled && !this._active)
                return;

            this._disconnectSettings();
            this._deactivate();
            this._enabled = false;
        });
    }

    _safe(label, fn) {
        try {
            return fn();
        } catch (e) {
            // Never log window titles or private state; message only.
            console.error(`[ActionBar/window-memory] ${label}: ${e?.message ?? e}`);
            return undefined;
        }
    }

    _addTimeout(ms, callback) {
        let id = 0;
        id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._timers.delete(id);
            this._safe('timer', callback);
            return GLib.SOURCE_REMOVE;
        });
        this._timers.add(id);
        return id;
    }

    _removeTimeout(id) {
        if (!id)
            return 0;
        if (this._timers.delete(id))
            GLib.source_remove(id);
        return 0;
    }

    _clearAllTimeouts() {
        for (const id of this._timers)
            GLib.source_remove(id);
        this._timers.clear();
        this._saveTimerId = 0;
        this._cooldownTimerId = 0;
        this._rescueTimerId = 0;
    }

    _connectGlobal(obj, signal, handler) {
        if (!obj)
            return;
        const id = obj.connect(signal, (...args) => {
            this._safe(`signal:${signal}`, () => handler(...args));
        });
        this._globalSignals.push([obj, id]);
    }

    _disconnectGlobalSignals() {
        for (const [obj, id] of this._globalSignals) {
            try {
                obj.disconnect(id);
            } catch {
                // Object may already be disposed during shell teardown.
            }
        }
        this._globalSignals = [];
    }

    _disconnectSettings() {
        if (!this._settings)
            return;
        for (const id of this._settingsSignals) {
            try {
                this._settings.disconnect(id);
            } catch {
                // Ignore if already disconnected.
            }
        }
        this._settingsSignals = [];
    }

    _loadAllSettings() {
        if (!this._settings)
            return;

        const nextOptions = {...DEFAULT_OPTIONS};
        for (const [key, prop] of GLOBAL_SETTING_KEYS) {
            try {
                nextOptions[prop] = this._settings.get_boolean(key);
            } catch {
                // Retain default if schema key is missing.
            }
        }
        this._globalOptions = nextOptions;

        try {
            const excluded = sanitizeExcludedClasses(this._settings.get_strv('excluded-wm-classes'));
            this._excludedSet = new Set(excluded);
        } catch {
            this._excludedSet = new Set();
        }

        try {
            this._perAppRules = parsePerAppRules(this._settings.get_string('per-app-rules'));
        } catch {
            this._perAppRules = {};
        }

        try {
            this._states = parseSavedStates(this._settings.get_string('saved-states'));
        } catch {
            this._states = {};
        }
    }

    _onSettingChanged(key) {
        if (key === 'saved-states') {
            if (this._writingStates)
                return;
            this._states = parseSavedStates(this._settings.get_string('saved-states'));
            return;
        }

        if (key === 'excluded-wm-classes') {
            this._excludedSet = new Set(
                sanitizeExcludedClasses(this._settings.get_strv('excluded-wm-classes')));
            return;
        }

        if (key === 'per-app-rules') {
            this._perAppRules = parsePerAppRules(this._settings.get_string('per-app-rules'));
            return;
        }

        const mapping = GLOBAL_SETTING_KEYS.find(([k]) => k === key);
        if (!mapping)
            return;

        const [, prop] = mapping;
        this._globalOptions = {
            ...this._globalOptions,
            [prop]: this._settings.get_boolean(key),
        };

        if (key === 'enabled') {
            if (this._globalOptions.enabled)
                this._activate();
            else
                this._deactivate();
        }
    }

    _activate() {
        if (this._active)
            return;
        this._active = true;
        this._monitorCooldown = false;
        this._dirtyStates = false;
        this._cancellable = new Gio.Cancellable();

        this._refreshMonitorsAsync();

        this._connectGlobal(global.display, 'window-created', (_display, window) => {
            this._onWindowCreated(window);
        });
        this._connectGlobal(global.display, 'grab-op-end', (_display, window) => {
            this._onGrabOpEnd(window);
        });
        this._connectGlobal(global.window_manager, 'map', (_wm, actor) => {
            this._onWindowMapped(actor?.meta_window ?? null);
        });
        this._connectGlobal(Main.layoutManager, 'monitors-changed', () => {
            this._onMonitorsChanged();
        });
        this._connectGlobal(Main.sessionMode, 'updated', () => {
            this._onSessionModeUpdated();
        });

        // Attach to already-open normal windows without moving them.
        const actors = global.get_window_actors?.() ?? [];
        for (const actor of actors) {
            const win = actor?.meta_window;
            if (win)
                this._trackWindow(win, false);
        }
    }

    _deactivate() {
        if (!this._active) {
            this._clearAllTimeouts();
            return;
        }

        this._flushDirtyStates();

        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }

        this._clearAllTimeouts();

        for (const [window, record] of this._windows)
            this._disconnectWindow(window, record);
        this._windows.clear();

        this._disconnectGlobalSignals();
        this._connectorByIndex.clear();
        this._scaleByIndex.clear();
        this._monitorCooldown = false;
        this._dirtyStates = false;
        this._active = false;
    }

    _onSessionModeUpdated() {
        if (Main.sessionMode.isLocked) {
            this._flushDirtyStates();
            return;
        }
        // Re-check monitor metadata after unlock in case displays changed while locked.
        this._refreshMonitorsAsync();
    }

    _refreshMonitorsAsync() {
        if (!this._active || !this._cancellable)
            return;

        const cancellable = this._cancellable;
        Gio.DBus.session.call(
            DISPLAY_CONFIG_BUS,
            DISPLAY_CONFIG_PATH,
            DISPLAY_CONFIG_BUS,
            'GetCurrentState',
            null,
            new GLib.VariantType(DISPLAY_CONFIG_REPLY),
            Gio.DBusCallFlags.NONE,
            2000,
            cancellable,
            (conn, res) => {
                if (cancellable.is_cancelled() || !this._active)
                    return;
                this._safe('display-config', () => {
                    const reply = conn.call_finish(res);
                    const [, monitors, logicalMonitors] = reply.deep_unpack();
                    const monitorManager = global.backend?.get_monitor_manager?.();
                    if (!monitorManager)
                        return;

                    const connectorMap = new Map();
                    const scaleMap = new Map();
                    const scaleByConnector = new Map();

                    if (Array.isArray(logicalMonitors)) {
                        for (const lm of logicalMonitors) {
                            const scale = lm[2];
                            const specs = lm[5];
                            if (Array.isArray(specs)) {
                                for (const spec of specs) {
                                    const connector = spec[0];
                                    if (typeof connector === 'string' && connector)
                                        scaleByConnector.set(connector, scale);
                                }
                            }
                        }
                    }

                    if (Array.isArray(monitors)) {
                        for (const mon of monitors) {
                            const connector = mon[0]?.[0];
                            if (typeof connector !== 'string' || !connector)
                                continue;
                            const idx = monitorManager.get_monitor_for_connector(connector);
                            if (Number.isInteger(idx) && idx >= 0) {
                                connectorMap.set(idx, connector);
                                if (scaleByConnector.has(connector))
                                    scaleMap.set(idx, scaleByConnector.get(connector));
                            }
                        }
                    }

                    this._connectorByIndex = connectorMap;
                    this._scaleByIndex = scaleMap;
                });
            }
        );
    }

    _getMonitorsSnapshot() {
        const monitors = Main.layoutManager.monitors ?? [];
        const snapshot = [];
        for (let i = 0; i < monitors.length; i++) {
            const mon = monitors[i];
            if (!mon)
                continue;
            const workArea = Main.layoutManager.getWorkAreaForMonitor(i);
            snapshot.push({
                index: i,
                connector: this._connectorByIndex.get(i) ?? '',
                geometry: {x: mon.x, y: mon.y, width: mon.width, height: mon.height},
                scale: this._scaleByIndex.get(i) ?? mon.geometry_scale ?? 1,
                workArea: workArea
                    ? {x: workArea.x, y: workArea.y, width: workArea.width, height: workArea.height}
                    : {x: mon.x, y: mon.y, width: mon.width, height: mon.height},
            });
        }
        return snapshot;
    }

    _onMonitorsChanged() {
        this._monitorCooldown = true;
        this._cooldownTimerId = this._removeTimeout(this._cooldownTimerId);
        this._cooldownTimerId = this._addTimeout(MONITOR_COOLDOWN_MS, () => {
            this._cooldownTimerId = 0;
            this._monitorCooldown = false;
        });

        this._refreshMonitorsAsync();

        // Gently bring any open window left off screen back into its monitor's
        // work area without overwriting the saved state from the unplugged display.
        this._rescueTimerId = this._removeTimeout(this._rescueTimerId);
        this._rescueTimerId = this._addTimeout(MONITOR_RESCUE_MS, () => {
            this._rescueTimerId = 0;
            this._rescueOffScreenWindows();
        });
    }

    _rescueOffScreenWindows() {
        if (!this._active || Main.sessionMode.isLocked)
            return;

        for (const [window, record] of this._windows) {
            this._safe('rescue', () => {
                if (window.minimized || window.is_maximized() || window.is_fullscreen())
                    return;

                const monitorIndex = window.get_monitor();
                const workArea = Main.layoutManager.getWorkAreaForMonitor(monitorIndex);
                if (!workArea)
                    return;

                const rect = window.get_frame_rect();
                if (!isOutsideWorkArea(rect, workArea))
                    return;

                const target = computeRestoreRect(
                    null,
                    rect,
                    workArea,
                    {restoreSize: false, restorePosition: false, avoidOverlap: false},
                    []
                );
                record.restoring = true;
                window.move_resize_frame(false, target.x, target.y, target.w, target.h);
                record.restoreDoneTimerId = this._removeTimeout(record.restoreDoneTimerId);
                record.restoreDoneTimerId = this._addTimeout(RESTORE_GUARD_MS, () => {
                    record.restoreDoneTimerId = 0;
                    record.restoring = false;
                });
            });
        }
    }

    _isManageableWindow(window) {
        if (!window)
            return false;
        if (window.get_window_type() !== Meta.WindowType.NORMAL)
            return false;
        if (window.is_override_redirect?.())
            return false;
        if (window.is_skip_taskbar?.())
            return false;
        if (window.get_transient_for?.() !== null)
            return false;
        return true;
    }

    _getWmClass(window) {
        return sanitizeWmClass(window.get_wm_class() || window.get_wm_class_instance());
    }

    _allocateSlot(wmClass, currentWindow) {
        const used = new Set();
        for (const [win, rec] of this._windows) {
            if (win !== currentWindow && rec.wmClass === wmClass && Number.isInteger(rec.slotIndex))
                used.add(rec.slotIndex);
        }
        for (let i = 0; i < MAX_SLOTS; i++) {
            if (!used.has(i))
                return i;
        }
        return MAX_SLOTS - 1;
    }

    _onWindowCreated(window) {
        if (!this._active || !this._isManageableWindow(window))
            return;
        this._trackWindow(window, true);
    }

    _onWindowMapped(window) {
        if (!this._active || !this._isManageableWindow(window))
            return;

        let record = this._windows.get(window);
        if (!record)
            record = this._trackWindow(window, true);

        if (!record || !record.awaitingMap)
            return;

        const wmClass = this._getWmClass(window);
        if (!wmClass) {
            record.awaitingWmClass = true;
            return;
        }

        record.wmClass = wmClass;
        record.slotIndex = this._allocateSlot(wmClass, window);
        record.awaitingMap = false;
        record.awaitingWmClass = false;
        this._restoreWindow(window, record);
    }

    _onGrabOpEnd(window) {
        const record = this._windows.get(window);
        if (!record || record.awaitingMap || record.awaitingWmClass)
            return;
        record.userInteracted = true;
        this._captureWindowState(window, record);
        this._scheduleSave();
    }

    _trackWindow(window, awaitMap) {
        if (!this._isManageableWindow(window) || this._windows.has(window))
            return this._windows.get(window) ?? null;

        const wmClass = this._getWmClass(window);
        const record = {
            wmClass,
            slotIndex: wmClass ? this._allocateSlot(wmClass, window) : 0,
            awaitingMap: awaitMap,
            awaitingWmClass: false,
            restoring: false,
            usedFallbackMonitor: false,
            userInteracted: false,
            lastNormalRect: null,
            lastMonitorIndex: null,
            signals: [],
            settleTimerId: 0,
            restoreDoneTimerId: 0,
        };

        if (!awaitMap)
            this._updateLastNormalRect(window, record);

        const connectWin = (signal, handler) => {
            const id = window.connect(signal, () => {
                this._safe(`window:${signal}`, () => handler());
            });
            record.signals.push(id);
        };

        connectWin('notify::wm-class', () => {
            const nextClass = this._getWmClass(window);
            if (!nextClass)
                return;
            const changed = nextClass !== record.wmClass;
            record.wmClass = nextClass;
            if (changed)
                record.slotIndex = this._allocateSlot(nextClass, window);
            if (record.awaitingWmClass) {
                record.awaitingWmClass = false;
                record.awaitingMap = false;
                this._restoreWindow(window, record);
            }
        });

        connectWin('position-changed', () => this._onWindowGeometryChanged(window, record));
        connectWin('size-changed', () => this._onWindowGeometryChanged(window, record));
        connectWin('workspace-changed', () => this._onWindowStateChanged(window, record));
        connectWin('notify::maximized-horizontally', () => this._onWindowStateChanged(window, record));
        connectWin('notify::maximized-vertically', () => this._onWindowStateChanged(window, record));
        connectWin('notify::minimized', () => this._onWindowStateChanged(window, record));
        connectWin('notify::above', () => this._onWindowStateChanged(window, record));
        connectWin('notify::on-all-workspaces', () => this._onWindowStateChanged(window, record));
        connectWin('unmanaged', () => this._onWindowUnmanaged(window, record));

        this._windows.set(window, record);
        return record;
    }

    _disconnectWindow(window, record) {
        record.settleTimerId = this._removeTimeout(record.settleTimerId);
        record.restoreDoneTimerId = this._removeTimeout(record.restoreDoneTimerId);
        for (const id of record.signals) {
            try {
                window.disconnect(id);
            } catch {
                // Window may already be finalized.
            }
        }
        record.signals = [];
    }

    _onWindowUnmanaged(window, record) {
        if (!record.awaitingMap && !record.awaitingWmClass &&
            !record.restoring && !this._monitorCooldown && !Main.sessionMode.isLocked)
            this._captureWindowState(window, record);

        this._disconnectWindow(window, record);
        this._windows.delete(window);
        this._flushDirtyStates();
    }

    _updateLastNormalRect(window, record) {
        if (window.minimized || window.is_maximized() || window.is_fullscreen())
            return;
        const rect = window.get_frame_rect();
        if (rect && rect.width > 0 && rect.height > 0) {
            record.lastNormalRect = {x: rect.x, y: rect.y, width: rect.width, height: rect.height};
            const monIdx = window.get_monitor();
            if (Number.isInteger(monIdx) && monIdx >= 0)
                record.lastMonitorIndex = monIdx;
        }
    }

    _onWindowGeometryChanged(window, record) {
        if (!record.awaitingMap && !record.awaitingWmClass &&
            !record.restoring && !this._monitorCooldown && !Main.sessionMode.isLocked) {
            this._updateLastNormalRect(window, record);
            this._captureWindowState(window, record);
            this._scheduleSave();
        }
    }

    _onWindowStateChanged(window, record) {
        if (!record.awaitingMap && !record.awaitingWmClass &&
            !record.restoring && !this._monitorCooldown && !Main.sessionMode.isLocked) {
            this._captureWindowState(window, record);
            this._scheduleSave();
        }
    }

    _effectiveOptionsFor(wmClass) {
        return resolveEffectiveOptions(
            this._globalOptions,
            this._perAppRules,
            this._excludedSet,
            wmClass
        );
    }

    _otherWindowRects(currentWindow, workspaceIndex, monitorIndex) {
        const rects = [];
        for (const [win] of this._windows) {
            if (win === currentWindow || win.minimized)
                continue;
            if (win.get_monitor() !== monitorIndex)
                continue;
            const ws = win.get_workspace();
            if (!win.is_on_all_workspaces() && ws && ws.index() !== workspaceIndex)
                continue;
            const rect = win.get_frame_rect();
            if (rect && rect.width > 0 && rect.height > 0)
                rects.push({x: rect.x, y: rect.y, w: rect.width, h: rect.height});
        }
        return rects;
    }

    _restoreWindow(window, record) {
        const opts = this._effectiveOptionsFor(record.wmClass);
        if (!opts.active)
            return;

        const saved = getSavedSlot(this._states, record.wmClass, record.slotIndex);
        if (!saved) {
            this._updateLastNormalRect(window, record);
            return;
        }

        const monitors = this._getMonitorsSnapshot();
        if (monitors.length === 0)
            return;

        const {monitor, usedFallback} = resolveTargetMonitor(
            saved,
            monitors,
            Main.layoutManager.primaryIndex
        );
        if (!monitor)
            return;

        record.usedFallbackMonitor = usedFallback;
        record.restoring = true;

        // 1. Workspace restoration (before geometry so work area matches target workspace).
        let targetWsIndex = window.get_workspace()?.index() ?? 0;
        if (opts.restoreWorkspace && Number.isInteger(saved.ws)) {
            const wsManager = global.workspace_manager;
            const count = wsManager.get_n_workspaces();
            if (saved.ws >= 0 && saved.ws < count) {
                const ws = wsManager.get_workspace_by_index(saved.ws);
                if (ws) {
                    window.change_workspace(ws);
                    targetWsIndex = saved.ws;
                    if (opts.switchToWorkspace)
                        ws.activate(global.get_current_time());
                }
            }
        }

        // 2. Geometry calculation (clamped to target monitor's work area).
        const currentRect = window.get_frame_rect();
        const existingRects = this._otherWindowRects(window, targetWsIndex, monitor.index);
        const target = computeRestoreRect(
            saved,
            currentRect,
            monitor.workArea,
            opts,
            existingRects
        );

        const applyGeometry = () => {
            if (window.is_fullscreen())
                return;
            if (window.is_maximized())
                window.unmaximize();
            if (opts.restoreSize && opts.restorePosition)
                window.move_resize_frame(false, target.x, target.y, target.w, target.h);
            else if (opts.restorePosition)
                window.move_frame(false, target.x, target.y);
            else if (opts.restoreSize)
                window.move_resize_frame(false, target.x, target.y, target.w, target.h);
        };

        applyGeometry();
        record.lastNormalRect = {x: target.x, y: target.y, width: target.w, height: target.h};
        record.lastMonitorIndex = monitor.index;

        // Single short settle pass for Wayland clients that apply an initial size after map.
        record.settleTimerId = this._removeTimeout(record.settleTimerId);
        record.settleTimerId = this._addTimeout(SETTLE_REAPPLY_MS, () => {
            record.settleTimerId = 0;
            if (!this._windows.has(window))
                return;
            applyGeometry();
            this._applyWindowFlags(window, saved, opts);
        });

        this._applyWindowFlags(window, saved, opts);

        record.restoreDoneTimerId = this._removeTimeout(record.restoreDoneTimerId);
        record.restoreDoneTimerId = this._addTimeout(RESTORE_GUARD_MS, () => {
            record.restoreDoneTimerId = 0;
            record.restoring = false;
        });
    }

    _applyWindowFlags(window, saved, opts) {
        if (opts.restoreMaximized) {
            if (saved.mx && window.can_maximize() && !window.is_maximized())
                window.maximize();
            else if (!saved.mx && window.is_maximized())
                window.unmaximize();
        }

        if (opts.restoreAbove) {
            if (saved.ab && !window.is_above())
                window.make_above();
            else if (!saved.ab && window.is_above())
                window.unmake_above();
        }

        if (opts.restoreSticky) {
            if (saved.st && !window.is_on_all_workspaces())
                window.stick();
            else if (!saved.st && window.is_on_all_workspaces())
                window.unstick();
        }

        if (opts.restoreMinimized && saved.mn && window.can_minimize() && !window.minimized)
            window.minimize();
    }

    _captureWindowState(window, record) {
        if (!record.wmClass)
            return;

        const opts = this._effectiveOptionsFor(record.wmClass);
        if (!opts.active || opts.locked)
            return;

        if (window.is_fullscreen())
            return;

        // Do not overwrite a disconnected monitor's saved slot until the user moves the window.
        if (record.usedFallbackMonitor && !record.userInteracted)
            return;

        this._updateLastNormalRect(window, record);

        const rect = record.lastNormalRect ?? window.get_frame_rect();
        if (!rect || rect.width <= 0 || rect.height <= 0)
            return;

        const liveMon = window.get_monitor();
        const monitorIndex = (Number.isInteger(record.lastMonitorIndex) && record.lastMonitorIndex >= 0)
            ? record.lastMonitorIndex
            : liveMon;
        if (!Number.isInteger(monitorIndex) || monitorIndex < 0)
            return;
        const workArea = Main.layoutManager.getWorkAreaForMonitor(monitorIndex);
        if (!workArea)
            return;

        const connector = this._connectorByIndex.get(monitorIndex) ?? '';
        const mon = Main.layoutManager.monitors?.[monitorIndex];
        const scale = this._scaleByIndex.get(monitorIndex) ?? mon?.geometry_scale ?? 1;

        const ws = window.get_workspace();
        const flags = {
            maximized: window.is_maximized(),
            workspace: ws ? ws.index() : 0,
            minimized: window.minimized,
            above: window.is_above(),
            sticky: window.is_on_all_workspaces(),
        };

        const slot = toRelativeState(rect, workArea, connector, monitorIndex, scale, flags);
        this._states = upsertSlotState(this._states, record.wmClass, record.slotIndex, slot);
        this._dirtyStates = true;
    }

    _scheduleSave() {
        this._saveTimerId = this._removeTimeout(this._saveTimerId);
        this._saveTimerId = this._addTimeout(SAVE_DEBOUNCE_MS, () => {
            this._saveTimerId = 0;
            this._flushDirtyStates();
        });
    }

    _flushDirtyStates() {
        if (!this._dirtyStates || !this._settings)
            return;
        this._dirtyStates = false;
        this._writingStates = true;
        try {
            this._settings.set_string('saved-states', serializeSavedStates(this._states));
        } finally {
            this._writingStates = false;
        }
    }
}

export default WindowMemory;
