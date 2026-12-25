// SPDX-License-Identifier: GPL-2.0-or-later
// GJS test proving importSettings() works when Just Perfection and its schema
// are NOT installed, preserves legacy keys untouched, is idempotent, and never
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

const schemaSource = Gio.SettingsSchemaSource.new_from_directory(moduleDir, null, false);
assert(
    schemaSource.lookup('org.gnome.shell.extensions.just-perfection', true) === null,
    'Just Perfection schema must not be present for fallback test'
);

const mainSchema = schemaSource.lookup('org.gnome.shell.extensions.actionbar.desktop-tweaks', false);
const readerSchema = schemaSource.lookup('org.gnome.shell.extensions.actionbar.desktop-tweaks.legacy-just-perfection', false);
assert(mainSchema !== null, 'Main desktop-tweaks schema found');
assert(readerSchema !== null, 'Relocatable legacy reader schema found');

const backend = Gio.memory_settings_backend_new();
const legacy = Gio.Settings.new_full(readerSchema, backend, '/org/gnome/shell/extensions/just-perfection/');
const settings = Gio.Settings.new_full(mainSchema, backend, '/org/gnome/shell/extensions/actionbar/desktop-tweaks/');

// Seed legacy Just Perfection user values.
legacy.set_boolean('activities-button', false);
legacy.set_boolean('clock-menu', false);
legacy.set_boolean('workspace-wrap-around', true);
legacy.set_int('panel-size', 36);
legacy.set_int('notification-banner-position', 4);
legacy.set_int('animation', 3);

// Pre-customize one ActionBar key to confirm import never clobbers it.
settings.set_boolean('clock-menu', true);

const didImport = importSettings(settings, {schemaSource, backend});
assert(didImport === true, 'First import should return true');
assert(settings.get_string('imported-from') === 'just-perfection', 'Guard key set to just-perfection');
assert(settings.get_boolean('activities-button') === false, 'activities-button imported');
assert(settings.get_boolean('clock-menu') === true, 'Pre-customized key preserved');
assert(settings.get_boolean('workspace-wrap-around') === true, 'workspace-wrap-around imported');
assert(settings.get_int('panel-size') === 36, 'panel-size imported');
assert(settings.get_int('notification-banner-position') === 4, 'notification-banner-position imported');
assert(settings.get_int('animation') === 3, 'animation imported');

// Legacy keys must remain completely untouched.
assert(legacy.get_boolean('activities-button') === false, 'Legacy activities-button untouched');
assert(legacy.get_boolean('clock-menu') === false, 'Legacy clock-menu untouched');
assert(legacy.get_int('panel-size') === 36, 'Legacy panel-size untouched');

// Second call must be a no-op.
settings.set_int('panel-size', 28);
const secondImport = importSettings(settings, {schemaSource, backend});
assert(secondImport === false, 'Second import must be skipped');
assert(settings.get_int('panel-size') === 28, 'User change after import preserved');

print('PASS: desktop-tweaks importSettings GJS test');
