// SPDX-License-Identifier: GPL-2.0-or-later
// One-time read-only settings import from Deja Window.
// Works even when Deja Window and its GSettings schema are no longer installed.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {convertLegacyDejaWindow} from './migrate.js';

const LEGACY_PATH = '/org/gnome/shell/extensions/deja-window/';
const LEGACY_SCHEMA_ID = 'org.gnome.shell.extensions.deja-window';
const READER_SCHEMA_ID = 'org.gnome.shell.extensions.actionbar.window-memory.legacy-deja-window';
const LEGACY_UUID = 'deja-window@mcast.gnomext.com';

const LEGACY_KEYS = [
    ['functionality-enabled', 'functionalityEnabled'],
    ['window-global-defaults', 'windowGlobalDefaults'],
    ['window-app-configs', 'windowAppConfigs'],
    ['window-app-states', 'windowAppStates'],
];

function trySchemaDir(dir, schemaId, parent) {
    if (!dir)
        return null;
    try {
        const compiled = GLib.build_filenamev([dir, 'gschemas.compiled']);
        if (!GLib.file_test(compiled, GLib.FileTest.EXISTS))
            return null;
        const source = Gio.SettingsSchemaSource.new_from_directory(dir, parent, false);
        return source.lookup(schemaId, false);
    } catch {
        return null;
    }
}

function getModuleDirs() {
    const dirs = [];
    try {
        const modFile = Gio.File.new_for_uri(import.meta.url);
        const modDir = modFile.get_parent();
        const extDir = modDir?.get_parent();
        if (extDir)
            dirs.push(GLib.build_filenamev([extDir.get_path(), 'schemas']));
        if (modDir) {
            dirs.push(modDir.get_path());
            dirs.push(GLib.build_filenamev([modDir.get_path(), 'schemas']));
        }
    } catch {
        // Ignore URI resolution failures in non-file environments.
    }
    return dirs;
}

function lookupLegacySchema(overrideSource) {
    const defaultSource = overrideSource ?? Gio.SettingsSchemaSource.get_default();

    // 1. Prefer the installed Deja Window schema when present.
    let schema = defaultSource?.lookup(LEGACY_SCHEMA_ID, true) ?? null;
    if (schema)
        return schema;

    if (!overrideSource) {
        const legacyDirs = [
            GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell', 'extensions', LEGACY_UUID, 'schemas']),
            GLib.build_filenamev(['/usr', 'share', 'gnome-shell', 'extensions', LEGACY_UUID, 'schemas']),
        ];
        for (const dir of legacyDirs) {
            schema = trySchemaDir(dir, LEGACY_SCHEMA_ID, defaultSource);
            if (schema)
                return schema;
        }
    }

    // 2. Fall back to ActionBar's relocatable read-only reader schema so import
    //    works even after Deja Window has been uninstalled.
    schema = defaultSource?.lookup(READER_SCHEMA_ID, true) ?? null;
    if (schema)
        return schema;

    for (const dir of getModuleDirs()) {
        schema = trySchemaDir(dir, READER_SCHEMA_ID, defaultSource);
        if (schema)
            return schema;
    }

    return null;
}

function readLegacyValues(legacySettings) {
    const values = {};
    const schema = legacySettings.settings_schema;

    for (const [gsettingsKey, propName] of LEGACY_KEYS) {
        if (schema && !schema.has_key(gsettingsKey))
            continue;
        try {
            const variant = legacySettings.get_user_value(gsettingsKey);
            if (variant !== null)
                values[propName] = variant.deep_unpack();
        } catch {
            // Skip unreadable keys without touching legacy data.
        }
    }

    return values;
}

function writeValue(settings, key, value) {
    if (typeof value === 'boolean')
        settings.set_boolean(key, value);
    else if (typeof value === 'string')
        settings.set_string(key, value);
    else if (Array.isArray(value))
        settings.set_strv(key, value);
}

/**
 * Copies user-customized settings from Deja Window once, without modifying or
 * deleting any original keys. Works without Deja Window installed.
 *
 * @param {Gio.Settings} settings - ActionBar window-memory settings object
 * @param {object=} options - Optional test seams ({ legacySettings, schemaSource, backend })
 * @returns {boolean} True if import ran and wrote settings; false if skipped or unavailable
 */
export function importSettings(settings, options = {}) {
    if (!settings)
        return false;

    try {
        if (settings.settings_schema?.has_key('imported-from') &&
            settings.get_string('imported-from').length > 0)
            return false;
    } catch {
        // Proceed conservatively if guard key cannot be read.
    }

    let imported = false;
    try {
        let legacySettings = options.legacySettings ?? null;
        if (!legacySettings) {
            const schema = lookupLegacySchema(options.schemaSource ?? null);
            if (schema) {
                const backend = options.backend ?? settings.backend ?? null;
                legacySettings = Gio.Settings.new_full(schema, backend, LEGACY_PATH);
            }
        }

        if (legacySettings) {
            const legacyValues = readLegacyValues(legacySettings);
            const {hasData, updates} = convertLegacyDejaWindow(legacyValues);
            if (hasData) {
                for (const [key, value] of Object.entries(updates)) {
                    if (settings.settings_schema && !settings.settings_schema.has_key(key))
                        continue;
                    if (settings.get_user_value(key) !== null)
                        continue;
                    writeValue(settings, key, value);
                    imported = true;
                }
            }
        }
    } catch (e) {
        console.error(`[ActionBar/window-memory] importSettings failed: ${e?.message ?? e}`);
    } finally {
        try {
            if (settings.settings_schema?.has_key('imported-from'))
                settings.set_string('imported-from', imported ? 'deja-window' : 'none');
        } catch {
            // Do not break enable() if the guard key cannot be saved.
        }
    }

    return imported;
}

export default importSettings;
