// SPDX-License-Identifier: GPL-2.0-or-later
// Pure conversion from legacy Deja Window settings to ActionBar window-memory keys.
// Deliberately drops window titles, title-matching rules, and regex rules.
// No GI or GNOME Shell imports so unit tests run standalone.

import {
    sanitizeExcludedClasses,
    sanitizeRule,
    sanitizeSlot,
    sanitizeWmClass,
    serializeSavedStates,
} from './storage.js';

const GLOBAL_BOOL_MAP = [
    ['enabled', 'enabled'],
    ['restore_size', 'restore-size'],
    ['restore_pos', 'restore-position'],
    ['restore_maximized', 'restore-maximized'],
    ['restore_workspace', 'restore-workspace'],
    ['switch_to_workspace', 'switch-to-workspace'],
    ['restore_minimized', 'restore-minimized'],
    ['restore_above', 'restore-above'],
    ['restore_sticky', 'restore-sticky'],
    ['avoid_overlap', 'avoid-overlap'],
    ['locked', 'locked'],
];

const APP_RULE_MAP = [
    ['enabled', 'enabled'],
    ['restore_size', 'restoreSize'],
    ['restore_pos', 'restorePosition'],
    ['restore_maximized', 'restoreMaximized'],
    ['restore_workspace', 'restoreWorkspace'],
    ['switch_to_workspace', 'switchToWorkspace'],
    ['restore_minimized', 'restoreMinimized'],
    ['restore_above', 'restoreAbove'],
    ['restore_sticky', 'restoreSticky'],
    ['avoid_overlap', 'avoidOverlap'],
    ['locked', 'locked'],
];

function safeJsonParse(raw) {
    if (typeof raw !== 'string' || !raw.trim())
        return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function extractExactWmClasses(rawList) {
    if (!Array.isArray(rawList))
        return [];
    const out = [];
    for (const entry of rawList) {
        if (typeof entry === 'string') {
            const cls = sanitizeWmClass(entry);
            if (cls)
                out.push(cls);
            continue;
        }
        if (!isPlainObject(entry))
            continue;
        if (entry.match_mode === 'title' || entry.is_regex === true)
            continue;
        const cls = sanitizeWmClass(entry.wm_class);
        if (cls)
            out.push(cls);
    }
    return out;
}

function convertLegacyState(rawState) {
    if (!isPlainObject(rawState))
        return null;

    const w = rawState.w ?? rawState.width;
    const h = rawState.h ?? rawState.height;
    const x = rawState.x ?? 0;
    const y = rawState.y ?? 0;

    const candidate = {
        x,
        y,
        w,
        h,
        abs: 1,
    };

    if (typeof rawState.monitor === 'string' && rawState.monitor.trim())
        candidate.m = rawState.monitor.trim();
    else if (Number.isInteger(rawState.monitor) && rawState.monitor >= 0)
        candidate.mi = rawState.monitor;
    else if (Number.isInteger(rawState.monitor_index) && rawState.monitor_index >= 0)
        candidate.mi = rawState.monitor_index;

    if (rawState.maximized === true || rawState.mx === 1)
        candidate.mx = 1;
    if (Number.isInteger(rawState.workspace) && rawState.workspace >= 0)
        candidate.ws = rawState.workspace;
    else if (Number.isInteger(rawState.ws) && rawState.ws >= 0)
        candidate.ws = rawState.ws;
    if (rawState.minimized === true || rawState.mn === 1)
        candidate.mn = 1;
    if (rawState.above === true || rawState.ab === 1)
        candidate.ab = 1;
    if (rawState.sticky === true || rawState.st === 1)
        candidate.st = 1;

    return sanitizeSlot(candidate);
}

/**
 * Converts user-set legacy Deja Window settings into ActionBar window-memory
 * key/value updates.
 *
 * @param {object} legacyValues
 * @param {boolean=} legacyValues.functionalityEnabled
 * @param {string=} legacyValues.windowGlobalDefaults
 * @param {string=} legacyValues.windowAppConfigs
 * @param {string=} legacyValues.windowAppStates
 * @returns {{ hasData: boolean, updates: Record<string, any> }}
 */
export function convertLegacyDejaWindow(legacyValues = {}) {
    const updates = {};
    let hasData = false;

    const globalDefaults = safeJsonParse(legacyValues.windowGlobalDefaults);
    if (isPlainObject(globalDefaults)) {
        hasData = true;
        for (const [legacyKey, targetKey] of GLOBAL_BOOL_MAP) {
            if (typeof globalDefaults[legacyKey] === 'boolean')
                updates[targetKey] = globalDefaults[legacyKey];
        }

        const excluded = [
            ...extractExactWmClasses(globalDefaults.excluded_wm_classes),
            ...extractExactWmClasses(globalDefaults.excluded_apps),
        ];
        if (Array.isArray(globalDefaults.excluded_wm_classes) ||
            Array.isArray(globalDefaults.excluded_apps))
            updates['excluded-wm-classes'] = sanitizeExcludedClasses(excluded);
    }

    // Legacy top-bar functionality switch overrides global defaults.enabled when disabled.
    if (typeof legacyValues.functionalityEnabled === 'boolean') {
        hasData = true;
        if (!legacyValues.functionalityEnabled)
            updates.enabled = false;
        else if (updates.enabled === undefined)
            updates.enabled = true;
    }

    const appConfigs = safeJsonParse(legacyValues.windowAppConfigs);
    if (Array.isArray(appConfigs)) {
        hasData = true;
        const rules = {};
        for (const entry of appConfigs) {
            if (!isPlainObject(entry))
                continue;
            // Drop title-matching and regex rules; ActionBar matches WM_CLASS exactly.
            if (entry.match_mode === 'title' || entry.is_regex === true)
                continue;
            const wmClass = sanitizeWmClass(entry.wm_class);
            if (!wmClass)
                continue;
            const mapped = {};
            for (const [legacyKey, targetKey] of APP_RULE_MAP) {
                if (typeof entry[legacyKey] === 'boolean')
                    mapped[targetKey] = entry[legacyKey];
            }
            const clean = sanitizeRule(mapped);
            if (clean)
                rules[wmClass] = clean;
        }
        if (Object.keys(rules).length > 0)
            updates['per-app-rules'] = JSON.stringify(rules);
    }

    const appStates = safeJsonParse(legacyValues.windowAppStates);
    if (isPlainObject(appStates)) {
        hasData = true;
        const states = {};
        for (const [rawKey, rawState] of Object.entries(appStates)) {
            const wmClass = sanitizeWmClass(rawKey);
            if (!wmClass)
                continue;
            const slot = convertLegacyState(rawState);
            if (slot)
                states[wmClass] = [slot];
        }
        if (Object.keys(states).length > 0)
            updates['saved-states'] = serializeSavedStates(states);
    }

    return {hasData, updates};
}
