// SPDX-License-Identifier: GPL-2.0-or-later
// Pure configuration metadata and value mapping helpers for Desktop Tweaks.
// Covers all 70 active Just Perfection keys applicable to GNOME Shell 51,
// using Elite's modules/just-perfection/defaults.ini values as defaults.
// No GI or GNOME Shell imports so unit tests run standalone.

export const ALLOWED_DASH_ICON_SIZES = Object.freeze([0, 16, 22, 24, 32, 40, 48, 56, 64]);
export const ALLOWED_ALT_TAB_SIZES = Object.freeze([0, 32, 64, 128, 256, 512]);
export const ANIMATION_FACTORS = Object.freeze([0.01, 0.25, 0.5, 0.75, 1.5, 2.0, 3.0]);

// surfaces tags which ActionBar / GNOME Shell areas each tweak touches:
// 'panel', 'dash', 'overview', or 'shell'.
export const TWEAK_KEYS = Object.freeze([
    // Top panel & panel indicators
    {key: 'panel', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'panel-in-overview', type: 'b', defaultValue: true, gnomeDefault: false, surfaces: ['panel', 'overview']},
    {key: 'top-panel-position', type: 'i', min: 0, max: 1, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel', 'overview']},
    {key: 'panel-size', type: 'i', min: 0, max: 64, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel']},
    {key: 'panel-icon-size', type: 'i', min: 0, max: 60, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel']},
    {key: 'panel-button-padding-size', type: 'i', min: 0, max: 61, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel']},
    {key: 'panel-indicator-padding-size', type: 'i', min: 0, max: 61, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel']},
    {key: 'activities-button', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'clock-menu', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'clock-menu-position', type: 'i', min: 0, max: 2, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel']},
    {key: 'clock-menu-position-offset', type: 'i', min: 0, max: 20, defaultValue: 0, gnomeDefault: 0, surfaces: ['panel']},
    {key: 'keyboard-layout', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'accessibility-menu', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'quick-settings', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'power-icon', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'panel-notification-icon', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'screen-sharing-indicator', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'screen-recording-indicator', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},

    // Clock menu popover
    {key: 'world-clock', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'weather', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'calendar', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'events-button', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'invert-calendar-column-items', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['panel']},

    // Quick settings toggles
    {key: 'quick-settings-dark-mode', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'quick-settings-night-light', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'quick-settings-do-not-disturb', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'quick-settings-backlight', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},
    {key: 'quick-settings-airplane-mode', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel']},

    // Dash
    {key: 'dash', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['dash', 'overview']},
    {key: 'dash-icon-size', type: 'i', min: 0, max: 64, defaultValue: 0, gnomeDefault: 0, surfaces: ['dash', 'overview']},
    {key: 'dash-separator', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['dash', 'overview']},
    {key: 'dash-app-running', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['dash', 'overview']},
    {key: 'show-apps-button', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['dash', 'overview']},

    // Overview, search, workspaces & window picker
    {key: 'search', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'type-to-search', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'max-displayed-search-results', type: 'i', min: 0, max: 40, defaultValue: 0, gnomeDefault: 0, surfaces: ['overview']},
    {key: 'workspace', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'workspace-switcher-should-show', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['overview']},
    {key: 'workspace-switcher-size', type: 'i', min: 0, max: 30, defaultValue: 0, gnomeDefault: 0, surfaces: ['overview']},
    {key: 'workspaces-in-app-grid', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'workspace-background-corner-size', type: 'i', min: 0, max: 61, defaultValue: 0, gnomeDefault: 0, surfaces: ['overview']},
    {key: 'workspace-peek', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'workspace-thumbnail-to-main-view', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['overview']},
    {key: 'controls-manager-spacing-size', type: 'i', min: 0, max: 150, defaultValue: 0, gnomeDefault: 0, surfaces: ['overview']},
    {key: 'window-picker-icon', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'window-preview-caption', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},
    {key: 'window-preview-close-button', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview']},

    // Behavior, animations, notifications, OSD, switchers, menus, looking glass & theme
    {key: 'startup-status', type: 'i', min: 0, max: 1, defaultValue: 0, gnomeDefault: 1, surfaces: ['overview', 'shell']},
    {key: 'animation', type: 'i', min: 0, max: 8, defaultValue: 1, gnomeDefault: 1, surfaces: ['shell']},
    {key: 'overlay-key', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview', 'shell']},
    {key: 'double-super-to-appgrid', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['overview', 'shell']},
    {key: 'window-demands-attention-focus', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['shell']},
    {key: 'window-maximized-on-create', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['shell']},
    {key: 'workspace-wrap-around', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['shell']},
    {key: 'workspace-popup', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['shell']},
    {key: 'osd', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['shell']},
    {key: 'osd-position', type: 'i', min: 0, max: 9, defaultValue: 0, gnomeDefault: 0, surfaces: ['shell']},
    {key: 'notification-banner-position', type: 'i', min: 0, max: 5, defaultValue: 1, gnomeDefault: 1, surfaces: ['shell']},
    {key: 'switcher-popup-delay', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['shell']},
    {key: 'alt-tab-window-preview-size', type: 'i', min: 0, max: 512, defaultValue: 0, gnomeDefault: 0, surfaces: ['shell']},
    {key: 'alt-tab-small-icon-size', type: 'i', min: 0, max: 512, defaultValue: 0, gnomeDefault: 0, surfaces: ['shell']},
    {key: 'alt-tab-icon-size', type: 'i', min: 0, max: 512, defaultValue: 0, gnomeDefault: 0, surfaces: ['shell']},
    {key: 'background-menu', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['shell']},
    {key: 'ripple-box', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['panel', 'overview', 'shell']},
    {key: 'window-menu', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['shell']},
    {key: 'window-menu-take-screenshot-button', type: 'b', defaultValue: true, gnomeDefault: true, surfaces: ['shell']},
    {key: 'looking-glass-width', type: 'i', min: 0, max: 9, defaultValue: 0, gnomeDefault: 0, surfaces: ['shell']},
    {key: 'looking-glass-height', type: 'i', min: 0, max: 9, defaultValue: 0, gnomeDefault: 0, surfaces: ['shell']},
    {key: 'accent-color-icon', type: 'b', defaultValue: false, gnomeDefault: false, surfaces: ['panel', 'dash', 'overview', 'shell']},
    {key: 'theme', type: 'b', defaultValue: true, gnomeDefault: false, surfaces: ['shell']},
]);

export const TWEAK_KEY_MAP = Object.freeze(
    Object.fromEntries(TWEAK_KEYS.map(entry => [entry.key, entry]))
);

export const TWEAK_KEY_NAMES = Object.freeze(TWEAK_KEYS.map(entry => entry.key));

/**
 * Resolves the animation schema value (0..8) to inhibit flag or slow_down_factor.
 */
export function animationFactorFor(value) {
    if (value === 0)
        return {disable: true, factor: null};
    if (value === 1)
        return {disable: false, factor: null};
    if (Number.isInteger(value) && value >= 2 && value <= 8)
        return {disable: false, factor: ANIMATION_FACTORS[value - 2]};
    return {disable: false, factor: null};
}

/**
 * Resolves osd-position (0..9) to Clutter alignment names.
 */
export function osdAlignmentFor(value) {
    const table = {
        0: {x: 'CENTER', y: 'END', isDefault: true},
        1: {x: 'START', y: 'START', isDefault: false},
        2: {x: 'CENTER', y: 'START', isDefault: false},
        3: {x: 'END', y: 'START', isDefault: false},
        4: {x: 'START', y: 'END', isDefault: false},
        5: {x: 'CENTER', y: 'END', isDefault: false},
        6: {x: 'END', y: 'END', isDefault: false},
        7: {x: 'START', y: 'CENTER', isDefault: false},
        8: {x: 'CENTER', y: 'CENTER', isDefault: false},
        9: {x: 'END', y: 'CENTER', isDefault: false},
    };
    return table[value] ?? table[0];
}

/**
 * Resolves notification-banner-position (0..5) to alignment and edge info.
 */
export function notificationAlignmentFor(value) {
    const table = {
        0: {x: 'START', y: 'START', isBottom: false, isDefault: false},
        1: {x: 'CENTER', y: 'START', isBottom: false, isDefault: true},
        2: {x: 'END', y: 'START', isBottom: false, isDefault: false},
        3: {x: 'START', y: 'END', isBottom: true, isDefault: false},
        4: {x: 'CENTER', y: 'END', isBottom: true, isDefault: false},
        5: {x: 'END', y: 'END', isBottom: true, isDefault: false},
    };
    return table[value] ?? table[1];
}

/**
 * Converts 0=default, 1=0px, 2..61=1..60px into pixels or null for default.
 */
export function paddingPixelsFor(value) {
    if (!Number.isInteger(value) || value <= 0)
        return null;
    return Math.min(value - 1, 60);
}

/**
 * Converts 0=default, 1=0px, 2..61=1..60px into corner radius pixels or null.
 */
export function cornerRadiusPixelsFor(value) {
    if (!Number.isInteger(value) || value <= 0)
        return null;
    return Math.min(value - 1, 60);
}

/**
 * Converts looking-glass-width / height (0=default, 1..9=10%..90%) to ratio.
 */
export function lookingGlassRatioFor(value) {
    if (!Number.isInteger(value) || value <= 0)
        return null;
    if (value > 9)
        return 0.9;
    return value / 10;
}

/**
 * Converts workspace-switcher-size (0=default, 1..30=1%..30%) to fraction.
 */
export function workspaceSwitcherScaleFor(value) {
    if (!Number.isInteger(value) || value <= 0)
        return null;
    return Math.min(value, 30) / 100;
}

/**
 * Maps clock-menu-position (0=center, 1=right, 2=left) to panel box name.
 */
export function clockBoxNameFor(value) {
    if (value === 1)
        return 'right';
    if (value === 2)
        return 'left';
    return 'center';
}

/**
 * Validates dash-icon-size against the supported icon sizes (0 = default).
 */
export function normalizeDashIconSize(value) {
    if (ALLOWED_DASH_ICON_SIZES.includes(value))
        return value;
    return 0;
}

/**
 * Validates Alt+Tab icon or preview sizes against supported values (0 = default).
 */
export function normalizeAltTabSize(value) {
    if (ALLOWED_ALT_TAB_SIZES.includes(value))
        return value;
    return 0;
}

/**
 * Validates and clamps a raw key value against TWEAK_KEY_MAP.
 * Returns { valid: true, value } or { valid: false }.
 */
export function clampKeyValue(key, rawValue) {
    const spec = TWEAK_KEY_MAP[key];
    if (!spec)
        return {valid: false};

    if (spec.type === 'b') {
        if (typeof rawValue !== 'boolean')
            return {valid: false};
        return {valid: true, value: rawValue};
    }

    if (spec.type === 'i') {
        if (typeof rawValue !== 'number' || !Number.isFinite(rawValue))
            return {valid: false};
        const rounded = Math.trunc(rawValue);
        const clamped = Math.max(spec.min, Math.min(rounded, spec.max));
        return {valid: true, value: clamped};
    }

    return {valid: false};
}
