// SPDX-License-Identifier: GPL-2.0-or-later
// Pure conversion from legacy Just Perfection settings to ActionBar desktop-tweaks keys.
// Drops obsolete keys (panel-corner-size, support-notifier-*, unknown keys) and clamps
// integers to valid schema ranges. No GI or GNOME Shell imports.

import {clampKeyValue} from './config.js';

const IGNORED_KEYS = new Set([
    'panel-corner-size',
    'support-notifier-type',
    'support-notifier-showed-version',
]);

/**
 * Converts user-set legacy Just Perfection values into validated ActionBar
 * desktop-tweaks key/value updates.
 *
 * @param {Record<string, boolean|number>} legacyValues
 * @returns {{ hasData: boolean, updates: Record<string, boolean|number> }}
 */
export function convertLegacyJustPerfection(legacyValues = {}) {
    const updates = {};
    let hasData = false;

    if (!legacyValues || typeof legacyValues !== 'object')
        return {hasData, updates};

    for (const [key, rawValue] of Object.entries(legacyValues)) {
        if (IGNORED_KEYS.has(key))
            continue;
        const checked = clampKeyValue(key, rawValue);
        if (!checked.valid)
            continue;
        updates[key] = checked.value;
        hasData = true;
    }

    return {hasData, updates};
}
