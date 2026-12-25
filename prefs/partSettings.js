// SPDX-License-Identifier: GPL-2.0-or-later
// The settings of another part of ActionBar, built from its schema: each key's summary is the
// row's title and its description the subtitle. Kinds of value without a simple control are
// left out.
import Gio from 'gi://Gio';

import {comboRow, group, page, spinRow, subpage, switchRow} from './rows.js';

/** The part's settings, or null when its schema isn't installed. */
export function partSettings(ctx, part) {
    const id = `${ctx.metadata['settings-schema']}.${part}`;
    try {
        let source = Gio.SettingsSchemaSource.get_default();
        const own = ctx.dir.get_child('schemas');
        if (own.get_child('gschemas.compiled').query_exists(null))
            source = Gio.SettingsSchemaSource.new_from_directory(own.get_path(), source, false);
        const schema = source.lookup(id, true);
        return schema ? new Gio.Settings({settings_schema: schema}) : null;
    } catch (e) {
        console.warn(`ActionBar: the settings of ${part} could not be read: ${e.message}`);
        return null;
    }
}

const words = nick => {
    const text = nick.replace(/[-_]+/g, ' ').trim().toLowerCase();
    return text ? text[0].toUpperCase() + text.slice(1) : nick;
};

function rowFor(ctx, key) {
    const schemaKey = ctx.settings.settings_schema.get_key(key);
    const title = schemaKey.get_summary() || words(key);
    const subtitle = schemaKey.get_description() ?? '';
    const type = schemaKey.get_value_type().dup_string();
    const [kind, range] = schemaKey.get_range().recursiveUnpack();
    if (type === 'b')
        return switchRow(ctx, key, title, subtitle);
    if (kind === 'enum' && type === 's')
        return comboRow(ctx, key, title, range.map(nick => [nick, words(nick)]), subtitle);
    // A range as wide as the number type is no range at all.
    if (type === 'i' && kind === 'range' && range[0] > -2147483648 && range[1] < 2147483647)
        return spinRow(ctx, key, title, {subtitle});
    return null;
}

export function partPage(ctx, settings, title) {
    const sub = ctx.withSettings(settings);
    const result = page(title, 'emblem-system-symbolic', 'part');
    const rows = group(result);
    const schema = settings.settings_schema;
    const name = key => schema.get_key(key).get_summary() || key;
    for (const key of schema.list_keys().sort((a, b) => name(a).localeCompare(name(b)))) {
        const row = rowFor(sub, key);
        if (row) {
            row.title_lines = 0;
            rows.add(row);
        }
    }
    return subpage(title, result);
}
