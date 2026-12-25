// SPDX-License-Identifier: GPL-2.0-or-later
// Pure storage, validation, and rule resolution logic for Window Memory.
// No GI or GNOME Shell imports so unit tests run standalone.

export const MAX_APPS = 100;
export const MAX_SLOTS = 4;

export const DEFAULT_OPTIONS = Object.freeze({
    enabled: true,
    restoreSize: true,
    restorePosition: true,
    restoreMaximized: false,
    restoreWorkspace: false,
    switchToWorkspace: false,
    restoreMinimized: false,
    restoreAbove: false,
    restoreSticky: false,
    avoidOverlap: true,
    locked: false,
});

const RULE_BOOL_KEYS = [
    'enabled',
    'restoreSize',
    'restorePosition',
    'restoreMaximized',
    'restoreWorkspace',
    'switchToWorkspace',
    'restoreMinimized',
    'restoreAbove',
    'restoreSticky',
    'avoidOverlap',
    'locked',
];

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInt(value) {
    return Number.isInteger(value) && value >= 0;
}

/**
 * Normalizes a WM_CLASS string. Rejects non-strings, empty strings, and
 * title-prefixed legacy identifiers.
 */
export function sanitizeWmClass(value) {
    if (typeof value !== 'string')
        return '';
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith('title:'))
        return '';
    return trimmed;
}

/**
 * Sanitizes a single saved window slot into a minimal representation.
 * Unknown properties (including any title field) are dropped unconditionally.
 */
export function sanitizeSlot(raw) {
    if (!isPlainObject(raw))
        return null;

    const x = raw.x;
    const y = raw.y;
    const w = raw.w;
    const h = raw.h;

    if (!isFiniteNumber(x) || !isFiniteNumber(y) ||
        !isFiniteNumber(w) || !isFiniteNumber(h) ||
        w <= 0 || h <= 0)
        return null;

    const slot = {
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(w),
        h: Math.round(h),
    };

    if (typeof raw.m === 'string' && raw.m.trim().length > 0)
        slot.m = raw.m.trim();
    else if (isNonNegativeInt(raw.mi))
        slot.mi = raw.mi;

    if (isFiniteNumber(raw.sc) && raw.sc > 0)
        slot.sc = Math.round(raw.sc * 100) / 100;

    if (raw.abs === 1 || raw.abs === true)
        slot.abs = 1;

    if (raw.mx === 1 || raw.mx === true)
        slot.mx = 1;
    if (isNonNegativeInt(raw.ws))
        slot.ws = raw.ws;
    if (raw.mn === 1 || raw.mn === true)
        slot.mn = 1;
    if (raw.ab === 1 || raw.ab === true)
        slot.ab = 1;
    if (raw.st === 1 || raw.st === true)
        slot.st = 1;

    return slot;
}

/**
 * Sanitizes a list of WM_CLASS exclusions into a deduplicated array.
 */
export function sanitizeExcludedClasses(rawList) {
    if (!Array.isArray(rawList))
        return [];
    const seen = new Set();
    const out = [];
    for (const item of rawList) {
        const wmClass = sanitizeWmClass(item);
        if (wmClass && !seen.has(wmClass)) {
            seen.add(wmClass);
            out.push(wmClass);
        }
    }
    return out;
}

/**
 * Trims a states object to at most MAX_APPS entries, keeping the most recently
 * inserted/updated entries at the end (LRU order).
 */
function enforceAppCap(states) {
    const keys = Object.keys(states);
    if (keys.length <= MAX_APPS)
        return states;
    const trimmed = {};
    for (const key of keys.slice(keys.length - MAX_APPS))
        trimmed[key] = states[key];
    return trimmed;
}

/**
 * Parses and validates the saved-states JSON string. Never throws.
 */
export function parseSavedStates(jsonStr) {
    if (typeof jsonStr !== 'string' || !jsonStr.trim())
        return {};

    let parsed;
    try {
        parsed = JSON.parse(jsonStr);
    } catch {
        return {};
    }

    if (!isPlainObject(parsed))
        return {};

    const result = {};
    for (const [rawKey, rawValue] of Object.entries(parsed)) {
        const wmClass = sanitizeWmClass(rawKey);
        if (!wmClass)
            continue;

        const rawSlots = Array.isArray(rawValue) ? rawValue : [rawValue];
        const slots = [];
        for (const item of rawSlots.slice(0, MAX_SLOTS)) {
            const slot = sanitizeSlot(item);
            if (slot)
                slots.push(slot);
        }

        if (slots.length > 0)
            result[wmClass] = slots;
    }

    return enforceAppCap(result);
}

/**
 * Serializes validated saved states into a compact JSON string.
 */
export function serializeSavedStates(states) {
    const clean = {};
    if (isPlainObject(states)) {
        for (const [rawKey, rawValue] of Object.entries(states)) {
            const wmClass = sanitizeWmClass(rawKey);
            if (!wmClass || !Array.isArray(rawValue))
                continue;
            const slots = [];
            for (const item of rawValue.slice(0, MAX_SLOTS)) {
                const slot = sanitizeSlot(item);
                if (slot)
                    slots.push(slot);
            }
            if (slots.length > 0)
                clean[wmClass] = slots;
        }
    }
    return JSON.stringify(enforceAppCap(clean));
}

/**
 * Returns a new states map with the given slot updated and the app moved to
 * the most-recently-used position. Evicts the oldest app past MAX_APPS.
 */
export function upsertSlotState(states, rawWmClass, slotIndex, rawSlot) {
    const wmClass = sanitizeWmClass(rawWmClass);
    const slot = sanitizeSlot(rawSlot);
    if (!wmClass || !slot || !isNonNegativeInt(slotIndex) || slotIndex >= MAX_SLOTS)
        return isPlainObject(states) ? {...states} : {};

    const next = {};
    let existingSlots = [];

    if (isPlainObject(states)) {
        for (const [key, value] of Object.entries(states)) {
            if (key === wmClass) {
                if (Array.isArray(value))
                    existingSlots = value.slice(0, MAX_SLOTS);
                continue;
            }
            next[key] = value;
        }
    }

    const updatedSlots = existingSlots.map(s => (s ? sanitizeSlot(s) : null));
    while (updatedSlots.length < slotIndex)
        updatedSlots.push(null);

    updatedSlots[slotIndex] = slot;

    // Keep slot positions compact only when trailing entries are null; preserve
    // an earlier hole by filling with the latest slot if slot 0 is missing.
    const normalized = [];
    for (let i = 0; i < Math.min(updatedSlots.length, MAX_SLOTS); i++) {
        if (updatedSlots[i])
            normalized.push(updatedSlots[i]);
        else if (i < slotIndex)
            normalized.push({...slot});
    }

    next[wmClass] = normalized;
    return enforceAppCap(next);
}

/**
 * Looks up a saved slot for an app. Additional windows without their own slot
 * inherit slot 0 so they keep preferred size/monitor before overlap cascading.
 */
export function getSavedSlot(states, rawWmClass, slotIndex = 0) {
    const wmClass = sanitizeWmClass(rawWmClass);
    if (!wmClass || !isPlainObject(states))
        return null;

    const slots = states[wmClass];
    if (!Array.isArray(slots) || slots.length === 0)
        return null;

    if (isNonNegativeInt(slotIndex) && slotIndex < slots.length && slots[slotIndex])
        return {...slots[slotIndex]};

    if (slots[0])
        return {...slots[0]};

    return null;
}

/**
 * Sanitizes a single sparse per-app rule object. Drops unknown keys (including
 * title or regex match fields).
 */
export function sanitizeRule(raw) {
    if (!isPlainObject(raw))
        return null;

    const rule = {};
    for (const key of RULE_BOOL_KEYS) {
        if (typeof raw[key] === 'boolean')
            rule[key] = raw[key];
    }
    return Object.keys(rule).length > 0 ? rule : null;
}

/**
 * Parses and validates the per-app-rules JSON string. Never throws.
 */
export function parsePerAppRules(jsonStr) {
    if (typeof jsonStr !== 'string' || !jsonStr.trim())
        return {};

    let parsed;
    try {
        parsed = JSON.parse(jsonStr);
    } catch {
        return {};
    }

    if (!isPlainObject(parsed))
        return {};

    const rules = {};
    for (const [rawKey, rawRule] of Object.entries(parsed)) {
        const wmClass = sanitizeWmClass(rawKey);
        if (!wmClass)
            continue;
        const rule = sanitizeRule(rawRule);
        if (rule)
            rules[wmClass] = rule;
    }
    return rules;
}

/**
 * Computes effective options for a window given global options, per-app rules,
 * and excluded WM_CLASS set. The global enabled switch is always master.
 */
export function resolveEffectiveOptions(globalOptions, perAppRules, excludedSet, rawWmClass) {
    const base = {...DEFAULT_OPTIONS};
    if (isPlainObject(globalOptions)) {
        for (const key of RULE_BOOL_KEYS) {
            if (typeof globalOptions[key] === 'boolean')
                base[key] = globalOptions[key];
        }
    }

    const wmClass = sanitizeWmClass(rawWmClass);
    const rule = wmClass && isPlainObject(perAppRules) && Object.hasOwn(perAppRules, wmClass)
        ? sanitizeRule(perAppRules[wmClass])
        : null;

    const isExcluded = wmClass && excludedSet instanceof Set && excludedSet.has(wmClass);
    const effective = {...base};

    if (!base.enabled)
        return {...effective, active: false};

    if (rule) {
        for (const [key, value] of Object.entries(rule))
            effective[key] = value;
        return {...effective, active: rule.enabled !== undefined ? rule.enabled : !isExcluded};
    }

    return {...effective, active: !isExcluded};
}
