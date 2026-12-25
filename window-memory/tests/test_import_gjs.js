// SPDX-License-Identifier: GPL-2.0-or-later
// GJS test proving importSettings() works when Deja Window and its schema are
// NOT installed, preserves legacy keys untouched, is idempotent, and never
// overwrites already-customized ActionBar settings.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {importSettings} from '../importSettings.js';

function assert(cond, msg) {
    if (!cond)
        throw new Error(`ASSERTION FAILED: ${msg}`);
}

const moduleDir = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path();
const compiledPath = GLib.build_filenamev([moduleDir, 'gschemas.compiled']);
if (!GLib.file_test(compiledPath, GLib.FileTest.EXISTS))
    throw new Error(`Missing compiled schema at ${compiledPath}; run glib-compile-schemas first.`);

// Use a clean schema source with NO org.gnome.shell.extensions.deja-window schema.
const schemaSource = Gio.SettingsSchemaSource.new_from_directory(moduleDir, null, false);
assert(
    schemaSource.lookup('org.gnome.shell.extensions.deja-window', true) === null,
    'Deja Window schema must not be present for fallback test'
);

const mainSchema = schemaSource.lookup('org.gnome.shell.extensions.actionbar.window-memory', false);
const readerSchema = schemaSource.lookup('org.gnome.shell.extensions.actionbar.window-memory.legacy-deja-window', false);
assert(mainSchema !== null, 'Main window-memory schema found');
assert(readerSchema !== null, 'Relocatable legacy reader schema found');

const backend = Gio.memory_settings_backend_new();
const legacy = Gio.Settings.new_full(readerSchema, backend, '/org/gnome/shell/extensions/deja-window/');
const settings = Gio.Settings.new_full(mainSchema, backend, '/org/gnome/shell/extensions/actionbar/window-memory/');

// Seed legacy Deja Window user values.
const legacyDefaults = JSON.stringify({
    enabled: true,
    restore_size: true,
    restore_pos: true,
    restore_maximized: true,
    restore_workspace: true,
    excluded_wm_classes: ['org.gnome.Calculator'],
    excluded_apps: [{wm_class: 'Private Title', match_mode: 'title', is_regex: false}],
});
const legacyConfigs = JSON.stringify([
    {wm_class: 'org.gnome.TextEditor', restore_size: false, restore_pos: true, is_regex: false},
]);
const legacyStates = JSON.stringify({
    'org.gnome.TextEditor': {w: 750, h: 550, x: 120, y: 140, title: 'Confidential'},
    'title:Confidential': {w: 500, h: 400, x: 0, y: 0},
});

legacy.set_boolean('functionality-enabled', true);
legacy.set_string('window-global-defaults', legacyDefaults);
legacy.set_string('window-app-configs', legacyConfigs);
legacy.set_string('window-app-states', legacyStates);

// Pre-customize one ActionBar key to confirm import never clobbers it.
settings.set_boolean('restore-maximized', false);

const didImport = importSettings(settings, {schemaSource, backend});
assert(didImport === true, 'First import should return true');
assert(settings.get_string('imported-from') === 'deja-window', 'Guard key set to deja-window');
assert(settings.get_boolean('restore-workspace') === true, 'restore-workspace imported');
assert(settings.get_boolean('restore-maximized') === false, 'Pre-customized key preserved');
assert(
    JSON.stringify(settings.get_strv('excluded-wm-classes')) === '["org.gnome.Calculator"]',
    'Excluded WM_CLASS imported and title exclusion dropped'
);
assert(
    !settings.get_string('saved-states').includes('Confidential'),
    'No title leaked into saved-states'
);
assert(
    JSON.parse(settings.get_string('saved-states'))['org.gnome.TextEditor'][0].w === 750,
    'Saved geometry imported'
);
assert(
    JSON.parse(settings.get_string('per-app-rules'))['org.gnome.TextEditor'].restoreSize === false,
    'Per-app rule imported'
);

// Legacy keys must remain completely untouched.
assert(legacy.get_boolean('functionality-enabled') === true, 'Legacy enabled untouched');
assert(legacy.get_string('window-global-defaults') === legacyDefaults, 'Legacy defaults untouched');
assert(legacy.get_string('window-app-configs') === legacyConfigs, 'Legacy configs untouched');
assert(legacy.get_string('window-app-states') === legacyStates, 'Legacy states untouched');

// Second call must be a no-op.
settings.set_boolean('restore-workspace', false);
const secondImport = importSettings(settings, {schemaSource, backend});
assert(secondImport === false, 'Second import must be skipped');
assert(settings.get_boolean('restore-workspace') === false, 'User change after import preserved');

print('PASS: window-memory importSettings GJS test');
