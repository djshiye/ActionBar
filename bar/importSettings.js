// SPDX-License-Identifier: GPL-2.0-or-later
// Brings over what a person set in Dash to Panel. ActionBar's settings have the same names and values, so they
// go over one to one. Only what the person changed: everything else gets ActionBar's own look.
// Dash to Panel's settings are read, never written.
import Gio from 'gi://Gio';

import {mergeMenuEntries} from './oldSettings.js';

const OLD = 'org.gnome.shell.extensions.actionbar.old-dash-to-panel';

export function importSettings(settings) {
    // The extension's own schemas: `settings` knows where they came from.
    const folder = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('schemas');
    const source = Gio.SettingsSchemaSource.new_from_directory(folder.get_path(), Gio.SettingsSchemaSource.get_default(), false);
    const schema = source.lookup(OLD, false);
    if (!schema)
        throw new Error('the schema for the old settings is missing');
    const old = new Gio.Settings({settings_schema: schema});
    const own = settings.settings_schema;

    for (const key of schema.list_keys()) {
        const value = old.get_user_value(key);
        if (value === null || !own.has_key(key) || !settings.is_writable(key))
            continue;
        const target = own.get_key(key);
        if (target.get_value_type().equal(value.get_type()) && target.range_check(value))
            settings.set_value(key, value);
    }
    const entries = mergeMenuEntries(settings.get_string('context-menu-entries'),
        old.get_strv('panel-context-menu-titles'), old.get_strv('panel-context-menu-commands'));
    if (entries)
        settings.set_string('context-menu-entries', entries);
}
