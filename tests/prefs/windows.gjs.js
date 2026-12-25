// SPDX-License-Identifier: GPL-2.0-or-later
// Clicks through window memory's page: what an app does differently ends up in its settings, and nothing else does.
//
//   gjs -m tests/prefs/windows.gjs.js BUILT_FOLDER
//
// Needs a running Wayland or X session. Keeps its settings in memory.
import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const dir = Gio.File.new_for_path(ARGV[0]);
const load = name => import(dir.get_child('prefs').get_child(`${name}.js`).get_uri());
const source = Gio.SettingsSchemaSource.new_from_directory(
    dir.get_child('schemas').get_path(), Gio.SettingsSchemaSource.get_default(), false);
const settings = Gio.Settings.new_full(
    source.lookup('org.gnome.shell.extensions.actionbar.window-memory', true), Gio.memory_settings_backend_new(), null);
Adw.init();

const {Context} = await load('context');
const {windowsPage} = await load('windowsPage');
let failed = 0;
const same = (what, got, wanted) => {
    const good = JSON.stringify(got) === JSON.stringify(wanted);
    failed += !good;
    print(`${good ? 'ok' : 'FAILED'}  ${what}${good ? '' : `: ${JSON.stringify(got)}, not ${JSON.stringify(wanted)}`}`);
};
function* all(widget) {
    yield widget;
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling())
        yield* all(child);
}

const place = {x: 1, y: 2, w: 300, h: 200};
settings.set_string('saved-states', JSON.stringify({one: [place], two: [place]}));
const window = new Adw.PreferencesWindow();
const page = windowsPage(new Context({getSettings: () => settings, metadata: {}, dir}, window));
const find = (from, type, test = () => true) => [...all(from)].find(w => w instanceof type && test(w));
const app = name => find(page, Adw.ExpanderRow, w => w.title === name);
const rules = () => JSON.parse(settings.get_string('per-app-rules'));
const places = () => Object.keys(JSON.parse(settings.get_string('saved-states')));

same('nothing is written by opening the page', settings.get_user_value('per-app-rules'), null);
same('an app’s name', !!app('one') && !!app('two'), true);
const takesPart = find(app('one'), Gtk.Switch);
const size = find(app('one'), Adw.ComboRow, w => w.title === 'Size');
same('an app starts as above', [takesPart.active, size.selected, size.selected_item.string], [true, 0, 'As above: yes']);

size.selected = 2;
same('No for one app', rules(), {one: {'restore-size': false}});
same('it says so', app('one').subtitle, 'Has its own settings');
takesPart.active = false;
same('left alone keeps what was picked', rules(), {one: {'restore-size': false, enabled: false}});
same('it says so', [app('one').subtitle, size.sensitive], ['Left alone', false]);
takesPart.active = true;
size.selected = 0;
same('back to as above leaves nothing behind', rules(), {});
settings.set_boolean('restore-size', false);
same('it follows what is above', [size.selected, size.selected_item.string], [0, 'As above: no']);
same('nothing was written for that', rules(), {});

const forget = find(app('two'), Gtk.Button, w => w.label === 'Forget');
forget.emit('clicked');
same('forget one app’s places', [places(), forget.get_ancestor(Adw.ActionRow).sensitive], [['one'], false]);
settings.set_string('saved-states', JSON.stringify({one: [place], three: [place]}));
same('an app that is new shows up', !!app('three'), true);
find(page, Gtk.Button, w => w.label === 'Forget all places').emit('clicked');
same('forget all places', places(), []);
System.exit(failed ? 1 : 0);
