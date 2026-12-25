// A plain test app: `gjs -m window.js org.test.One "Title" ["Another title"…]`. One window for each title.
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import {programArgs} from 'system';

const [id, ...titles] = programArgs;
const app = new Gtk.Application({application_id: id, flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE});
const open = title => new Gtk.ApplicationWindow({
    application: app, title, default_width: 420, default_height: 260,
    child: new Gtk.Label({label: title}),
}).present();
app.connect('command-line', (_a, line) => {
    const wanted = line.get_arguments().slice(1);
    (wanted.length ? wanted : ['New']).forEach(open);
    return 0;
});
app.run([id, ...titles]);
