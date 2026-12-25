// SPDX-License-Identifier: GPL-2.0-or-later
// Opens the settings pages outside GNOME's extension service, so a page can be looked at with
// everything folded out, and so GTK's warnings end up in this terminal.
//
//   gjs -m tests/prefs/window.gjs.js BUILT_FOLDER [--page=bar] [--expand] [--open="Row title"] [--then="Row title"]
//       [--load=settings.json] [--height=720] [--scroll=PIXELS]
//
// BUILT_FOLDER is what tools/build.sh made. Needs a running Wayland or X session.
import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const [folder, ...rest] = ARGV;
const options = Object.fromEntries(rest.map(a => {
    const [name, ...value] = a.replace(/^--/, '').split('=');
    return [name, value.join('=')];
}));

const dir = Gio.File.new_for_path(folder);
const load = name => import(dir.get_child('prefs').get_child(`${name}.js`).get_uri());
const source = Gio.SettingsSchemaSource.new_from_directory(
    dir.get_child('schemas').get_path(), Gio.SettingsSchemaSource.get_default(), false);
const metadata = JSON.parse(new TextDecoder().decode(dir.get_child('metadata.json').load_contents(null)[1]));

const {Context} = await load('context');
const {readScreens} = await load('screens');
const pages = [];
for (const name of ['bar', 'apps', 'look', 'clicks', 'previews', 'desktop', 'more'])
    pages.push((await load(`${name}Page`))[`${name}Page`]);
const {confirmLoad} = await load('morePage');
function walk(widget, visit) {
    visit(widget);
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling())
        walk(child, visit);
}

const app = new Adw.Application({application_id: 'io.github.djshiye.ActionBarTest', flags: Gio.ApplicationFlags.NON_UNIQUE});
app.connect('activate', () => {
    const window = new Adw.PreferencesWindow({
        application: app, title: 'ActionBar', default_width: 860, default_height: Number(options.height || 720),
        search_enabled: true,
    });
    const ctx = new Context({
        getSettings: () => new Gio.Settings({settings_schema: source.lookup(metadata['settings-schema'], true)}),
        metadata, dir,
    }, window);
    for (const makePage of pages)
        window.add(makePage(ctx));
    readScreens().then(screens => {
        ctx.screens = screens;
        ctx.screensChanged();
    });
    window.visible_page_name = options.page || 'bar';
    window.present();

    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
        const open = title => walk(window, w => {
            if (w instanceof Adw.ActionRow && w.title === title)
                w.emit('activated');
            else if (w instanceof Gtk.Button && w.tooltip_text === title)
                w.emit('clicked');
        });
        if ('open' in options)
            open(options.open);
        if ('then' in options) {
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 800, () => {
                open(options.then);
                return GLib.SOURCE_REMOVE;
            });
        }
        if ('load' in options)
            confirmLoad(ctx, new TextDecoder().decode(GLib.file_get_contents(options.load)[1]));
        if ('expand' in options) {
            walk(window, w => {
                if (w instanceof Adw.ExpanderRow)
                    w.expanded = true;
            });
        }
        if ('scroll' in options) {
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 800, () => {
                walk(window, w => {
                    if (w instanceof Gtk.ScrolledWindow && w.get_mapped())
                        w.vadjustment.value = Number(options.scroll);
                });
                return GLib.SOURCE_REMOVE;
            });
        }
        return GLib.SOURCE_REMOVE;
    });
});
System.exit(await app.runAsync([]));
