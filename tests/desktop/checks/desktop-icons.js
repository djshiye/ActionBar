// Desktop icons: the files of the Desktop folder on the desktop, and what a person does with them.
t.checks(async check => {
    const {Gio, GLib} = imports.gi;
    const home = GLib.get_home_dir();
    const desktop = `${home}/Desktop`;
    const run = command => new TextDecoder().decode(GLib.spawn_command_line_sync(command)[1]).trim();
    const has = name => GLib.file_test(`${desktop}/${name}`, GLib.FileTest.EXISTS);
    const write = (name, text = name) => GLib.file_set_contents(`${desktop}/${name}`, text);
    const pids = () => run('pgrep -f "^gjs -m .*/desktop-icons/app/main.js"').split('\n').filter(line => line);
    const surfaces = () => global.get_window_actors().map(a => a.meta_window).filter(w => w.title?.startsWith('Desktop Icons'));
    const windows = () => global.get_window_actors().map(a => a.meta_window.title);
    const main = t.extension.getSettings();
    const parts = on => main.set_strv('parts-off', on ? ['keep-awake', 'system-monitor'] : ['keep-awake', 'system-monitor', 'desktop-icons']);
    const up = () => t.until(() => surfaces()[0]?.window_type === 1, 8000);
    const place = name => Gio.File.new_for_path(`${desktop}/${name}`)
        .query_info('metadata::*', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null)
        .get_attribute_string('metadata::desktop-icons-position');
    // The middle of an icon's picture, from where it is remembered to be. As app/grid.js has it at 64 pixels.
    const point = (col, row) => [8 + col * 112 + 56, 8 + row * 126 + 40];
    const at = name => point(...place(name).split(',').map(Number));
    const click = async (position, button = 1) => {
        await t.move(...position);
        await t.press(button);
        await t.wait(250);
    };
    const settle = () => t.wait(900);
    const empty = [1500, 300];

    await t.closeAll();
    // A clean folder, with nothing remembered about names used before.
    run(`rm -rf ${desktop}`);
    GLib.mkdir_with_parents(desktop, 0o755);
    const clean = names => names.forEach(name => {
        write(name);
        run(`gio set -t unset ${desktop}/${name} metadata::desktop-icons-position`);
        GLib.unlink(`${desktop}/${name}`);
    });
    clean(['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt', 'z.txt']);
    const s = t.settingsOf('desktop-icons');
    for (const key of s.settings_schema.list_keys())
        s.reset(key);
    run('gio mime text/plain org.test.Three.desktop');
    parts(false);
    await settle();
    parts(true);
    check('it starts', await up());
    await t.wait(1500);

    // An empty desktop has its own menu all the same.
    await click(empty, 3);
    check('a right click on an empty desktop opens its menu', await t.until(() => global.get_window_actors().length > 1, 3000));
    await t.keys('Escape');
    await t.wait(600);

    // ---- icons, and files that come and go
    ['a.txt', 'b.txt', 'c.txt'].forEach(name => write(name));
    await t.until(() => place('c.txt'), 6000);
    await settle();
    check('files get the first cells, going down', ['a.txt', 'b.txt', 'c.txt'].map(place), ['0,0', '0,1', '0,2']);
    write('.hidden');
    write('old~');
    write('d.txt');
    await t.until(() => place('d.txt'), 6000);
    check('a new file appears in the next free cell', place('d.txt'), '0,3');
    check('hidden and backup files get none', [place('.hidden'), place('old~')], [null, null]);

    // ---- the window
    const [surface] = surfaces();
    const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
    const frame = surface.get_frame_rect();
    check('it covers the work area', [frame.x, frame.y, frame.width, frame.height], [area.x, area.y, area.width, area.height]);
    check('it is the desktop, on all workspaces', [surface.window_type, surface.on_all_workspaces], [1, true]);
    check('not in the taskbar', [surface.skip_taskbar, global.everbar.panels[0].buttons.some(b => b.app.get_windows().includes(surface))], [true, false]);
    check('not in Alt+Tab', global.display.get_tab_list(0, null).includes(surface), false);
    Main.overview.show();
    await t.wait(1200);
    const actors = [];
    const walk = actor => {
        actors.push(actor);
        actor.get_children().forEach(walk);
    };
    walk(Main.layoutManager.overviewGroup);
    check('not in the overview', actors.some(a => a.metaWindow === surface), false);
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);
    await t.wait(500);

    // ---- moving
    await t.carry(at('a.txt'), [[300, 300], point(6, 2)]);
    await settle();
    check('a drag moves an icon, and that is remembered', place('a.txt'), '6,2');
    parts(false);
    await settle();
    parts(true);
    await up();
    await t.wait(1500);
    await t.carry(point(6, 2), [[500, 400], point(5, 1)]);
    await settle();
    check('it is still there after off and on', place('a.txt'), '5,1');

    // ---- opening
    await click(at('a.txt'));
    await t.press(1);
    await t.until(() => windows().includes(`${desktop}/a.txt`), 8000);
    check('a double click opens it', windows().includes(`${desktop}/a.txt`));
    await t.wait(500);
    check('windows open above the desktop', t.window(`${desktop}/a.txt`).get_layer() > surfaces()[0].get_layer());
    await t.closeAll();

    // ---- menu
    await click(empty, 3);
    check('a right click opens a menu', await t.until(() => global.get_window_actors().length > 1, 3000));
    await t.keys('Escape');
    await t.wait(600);
    check('Escape closes it', global.get_window_actors().length, 1);

    // ---- rename
    await click(at('b.txt'));
    await t.keys('F2');
    await t.wait(600);
    // The name without its ending is selected.
    await t.keys('z');
    await t.keys('Return');
    await t.until(() => has('z.txt'), 4000);
    await settle();
    check('F2 renames, and the icon keeps its place', [has('z.txt'), has('b.txt'), place('z.txt')], [true, false, '0,1']);

    // ---- trash
    await click(at('z.txt'));
    await t.keys('Delete');
    await t.until(() => !has('z.txt'), 4000);
    check('Delete moves to the trash', [has('z.txt'), run('gio trash --list').includes('z.txt')], [false, true]);
    await settle();

    // ---- rubber band over c.txt and d.txt
    await t.carry([200, point(0, 3)[1] + 20], [[120, 400], [60, point(0, 2)[1]]]);
    await t.wait(300);
    await t.keys('Delete');
    await t.until(() => !has('c.txt') && !has('d.txt'), 4000);
    check('a rubber band selects what it touches', [has('a.txt'), has('c.txt'), has('d.txt')], [true, false, false]);
    await settle();

    // ---- copy, paste and names that are taken
    await click(at('a.txt'));
    await t.hold(['Control_L'], () => t.keys('c'));
    await click(empty);
    await t.hold(['Control_L'], () => t.keys('v'));
    await t.until(() => has('a (2).txt'), 4000);
    check('a copy gets a new name', [has('a.txt'), has('a (2).txt')], [true, true]);

    // ---- on and off
    for (let i = 0; i < 10; i++) {
        parts(false);
        await t.wait(i % 2 ? 100 : 600);
        parts(true);
        await t.wait(i % 3 ? 100 : 600);
    }
    await up();
    await t.wait(2000);
    check('on and off ten times leaves one', [pids().length, surfaces().length], [1, 1]);
    parts(false);
    await t.until(() => !pids().length && !surfaces().length, 5000);
    check('off leaves nothing', [pids().length, surfaces().length], [0, 0]);
    parts(true);
    await up();
    await t.wait(1000);

    // ---- it crashes
    const [before] = pids();
    run(`kill -9 ${before}`);
    await t.until(() => pids().length && pids()[0] !== before && surfaces()[0]?.window_type === 1, 8000);
    await t.wait(1500);
    check('a crash starts it again', [pids().length, pids()[0] !== before, surfaces().length], [1, true, 1]);
    // Again and again: it gives up.
    for (let i = 0; i < 5; i++) {
        await t.until(() => pids().length, 12000);
        run(`kill -9 ${pids()[0]}`);
        await t.wait(300);
    }
    await t.wait(9000);
    check('after five quick deaths it stays off', pids().length, 0);
    parts(false);
    await settle();
    parts(true);
    check('until it is turned on again', await up());

    run(`rm -rf ${desktop}`);
    GLib.mkdir_with_parents(desktop, 0o755);
    parts(false);
});
