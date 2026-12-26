// A plain test app: `gjs -m window.js org.test.One "Title" ["Another title"…]`. One window for each title.
// With --maximized its windows open maximised, as some apps do by themselves. With --dialog they are dialogs of the
// window in front. With --drag something can be dragged out of them, as a file out of Files. With --late their title
// becomes "Late" after a second. With --wide they can't be narrower than 900 pixels. With --slow
// they take most of a second to go back from full size.
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import {programArgs} from 'system';

const [id, ...titles] = programArgs;
const app = new Gtk.Application({application_id: id, flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE});
const open = (title, has) => {
    const child = new Gtk.Label({label: title, width_request: has('--wide') ? 900 : -1});
    if (has('--drag'))
        child.add_controller(new Gtk.DragSource({content: Gdk.ContentProvider.new_for_value('dragged')}));
    const parent = has('--dialog') ? app.active_window : null;
    const window = new Gtk.ApplicationWindow({
        application: app, title, default_width: 420, default_height: 260, maximized: has('--maximized'), child,
    });
    if (parent)
        window.set({transient_for: parent, modal: true, default_width: 240, default_height: 120});
    if (has('--slow'))
        window.connect('notify::maximized', () => window.maximized || GLib.usleep(800000));
    window.present();
    if (has('--late'))
        setTimeout(() => window.set_title('Late'), 1000);
};
const another = new Gio.SimpleAction({name: 'new-window'});
another.connect('activate', () => open('New', () => false));
app.add_action(another);
app.connect('command-line', (_a, line) => {
    const args = line.get_arguments().slice(1);
    const wanted = args.filter(a => !a.startsWith('--'));
    (wanted.length ? wanted : ['New']).forEach(title => open(title, option => args.includes(option)));
    return 0;
});
app.run([id, ...titles]);
