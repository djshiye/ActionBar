// SPDX-License-Identifier: GPL-2.0-or-later
// Saving and loading settings. Run with a folder that has the compiled schema:
//   tools/build.sh /tmp/ab && GSETTINGS_BACKEND=memory gjs -m tests/prefs/backup.gjs.js /tmp/ab
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {applyBackup, makeBackup, readBackup, resetAll} from '../../prefs/backup.js';

const source = Gio.SettingsSchemaSource.new_from_directory(
    GLib.build_filenamev([ARGV[0], 'schemas']), Gio.SettingsSchemaSource.get_default(), false);
const bar = new Gio.Settings({
    settings_schema: source.lookup('org.gnome.shell.extensions.actionbar', true),
});
const sources = {bar};
let failed = 0;
const check = (what, ok) => {
    print(`${ok ? 'ok' : 'NOT OK'} - ${what}`);
    failed += ok ? 0 : 1;
};

resetAll(sources);
bar.set_int('panel-size', 64);
bar.set_int('intellihide-persisted-state', 0);
bar.set_strv('imported', ['bar']);
bar.set_string('panel-positions', '{"a":"TOP"}');
const commands = '[{"title":"Mine","cmd":"mine --now"}]';
bar.set_string('context-menu-entries', commands);
const text = makeBackup(sources);
const data = JSON.parse(text);
check('only changed values are saved, without ActionBar’s own notes',
    Object.keys(data.settings.bar).sort().join() === 'context-menu-entries,intellihide-persisted-state,panel-positions,panel-size');

resetAll(sources);
check('a kept bar is forgotten too', bar.get_int('intellihide-persisted-state') === -1);
check('reset keeps ActionBar’s own notes', bar.get_strv('imported').join() === 'bar' && bar.get_int('panel-size') === 48);

let backup = readBackup(text, sources);
check('the file is read', backup.values.length === 4 && backup.skipped === 0);
check('menu commands are listed to be asked about', backup.commands.join() === 'Mine: mine --now');
applyBackup(sources, backup, false);
check('without commands, the menu stays as it is', bar.get_user_value('context-menu-entries') === null);
check('the rest is loaded', bar.get_int('panel-size') === 64 && bar.get_string('panel-positions') === '{"a":"TOP"}');
applyBackup(sources, backup, true);
check('with commands, they are loaded', bar.get_string('context-menu-entries') === commands);
check('commands already there are not asked about again', readBackup(text, sources).commands.length === 0);

const bad = JSON.stringify({format: 'actionbar-settings', version: 1, settings: {
    bar: {
        'panel-size': '9999', 'panel-position': '\'MIDDLE\'', 'intellihide': '\'yes\'', 'no-such-key': 'true',
        'panel-sizes': '\'{"a":5000}\'', 'panel-anchors': '\'not json\'', 'imported': '[\'x\']',
        'context-menu-entries': '\'[{"title":1}]\'', 'dot-size': 5,
    },
    elsewhere: {a: 'true'},
}});
backup = readBackup(bad, sources);
check('wrong types, ranges, choices, keys and JSON are all left out', backup.values.length === 0 && backup.skipped === 10);
for (const other of ['', 'nonsense', '{}', '[]', '{"format":"actionbar-settings","version":2,"settings":{}}'])
    check(`not a settings file: ${other}`, readBackup(other, sources) === null);

resetAll(sources);
System.exit(failed ? 1 : 0);
