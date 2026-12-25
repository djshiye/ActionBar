// A plain test app: `gjs -m window.js org.test.One "Title" ["Another title"…]`. One window for each title.
// With --maximized its windows open maximised, as some apps do by themselves.
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import {programArgs} from 'system';

const [id, ...titles] = programArgs;
const app = new Gtk.Application({application_id: id, flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE});
const open = (title, maximized) => new Gtk.ApplicationWindow({
    application: app, title, default_width: 420, default_height: 260, maximized,
    child: new Gtk.Label({label: title}),
}).present();
app.connect('command-line', (_a, line) => {
    const args = line.get_arguments().slice(1);
    const wanted = args.filter(a => a !== '--maximized');
    (wanted.length ? wanted : ['New']).forEach(title => open(title, args.includes('--maximized')));
    return 0;
});
app.run([id, ...titles]);
