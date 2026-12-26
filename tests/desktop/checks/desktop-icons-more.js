// Desktop icons with a finger, and with more files than fit on the screen.
t.checks(async check => {
    const {Gio, GLib} = imports.gi;
    const desktop = `${GLib.get_home_dir()}/Desktop`;
    // New names each time: a place is remembered for a name, also when its file is gone.
    const time = Date.now(), a = `a${time}`, b = `b${time}`;
    const run = command => GLib.spawn_command_line_sync(command);
    const has = name => GLib.file_test(`${desktop}/${name}`, GLib.FileTest.EXISTS);
    const place = name => Gio.File.new_for_path(`${desktop}/${name}`)
        .query_info('metadata::*', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null)
        .get_attribute_string('metadata::desktop-icons-position');
    const point = (col, row) => [8 + col * 112 + 56, 8 + row * 126 + 40];
    const at = name => point(...place(name).split(',').map(Number));
    const surface = () => global.get_window_actors().map(a => a.meta_window).find(w => w.title?.startsWith('Desktop Icons'));
    const isMenuOpen = () => global.get_window_actors().length > 1;
    const main = t.extension.getSettings();
    const parts = on => main.set_strv('parts-off', on ? ['keep-awake', 'system-monitor'] : ['keep-awake', 'system-monitor', 'desktop-icons']);
    const fill = async names => {
        parts(false);
        await t.until(() => !surface(), 5000);
        run(`rm -rf ${desktop}`);
        GLib.mkdir_with_parents(desktop, 0o755);
        for (const name of names)
            GLib.file_set_contents(`${desktop}/${name}`, name);
        parts(true);
        await t.until(() => surface()?.window_type === 1, 8000);
        await t.until(() => place(names.at(-1)), 8000);
        await t.wait(1500);
    };

    await t.closeAll();
    const s = t.settingsOf('desktop-icons');
    for (const key of s.settings_schema.list_keys())
        s.reset(key);

    // ---- what a copy that was cut off has left behind, at a program that is gone
    const id = `1-1-${GLib.uuid_string_random()}`, notes = `${GLib.get_user_state_dir()}/everbar/copies`;
    const elsewhere = GLib.dir_make_tmp('left-XXXXXX');
    run(`mkdir -p ${notes} ${elsewhere}/.everbar-${id}/copy/sub`);
    GLib.file_set_contents(`${notes}/${id}`, `file://${elsewhere}`);
    await fill([a, b]);
    check('half copies of an earlier run are cleared away', [`${elsewhere}/.everbar-${id}`, `${notes}/${id}`, elsewhere]
        .map(path => GLib.file_test(path, GLib.FileTest.EXISTS)), [false, false, true]);
    run(`rmdir ${elsewhere}`);

    // ---- a finger
    await t.touch([1500, 500], [], 900);
    check('a finger held on the desktop opens its menu', await t.until(isMenuOpen, 2000));
    await t.keys('Escape');
    await t.until(() => !isMenuOpen(), 2000);
    await t.wait(500);
    await t.touch(at(a), [], 900);
    check('held on an icon, that one’s', await t.until(isMenuOpen, 2000));
    await t.keys('Escape');
    await t.until(() => !isMenuOpen(), 2000);
    await t.wait(500);
    await t.touch(at(a), [[400, 300], point(4, 2)], 900);
    await t.wait(900);
    check('held and then moved, it goes along', [place(a), isMenuOpen()], ['4,2', false]);
    s.set_boolean('single-click', true);
    await t.touch(at(b), [], 900);
    check('holding it doesn’t open the file', await t.until(isMenuOpen, 2000));
    await t.wait(1500);
    check('nor afterwards', t.window(`${desktop}/${b}`) ?? null, null);
    await t.keys('Escape');
    s.reset('single-click');
    await t.wait(500);

    // ---- more than fit
    const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
    const cols = Math.floor((area.width - 16) / 112), rows = Math.floor((area.height - 16) / 126);
    const names = Array.from({length: (cols + 3) * rows}, (_, i) => `f${time}-${String(i).padStart(4, '0')}`);
    await fill(names);
    const inTopRow = names.filter(name => place(name)?.endsWith(',0'))
        .sort((a, b) => parseInt(place(a)) - parseInt(place(b)));
    await t.move(...point(0, 0));
    await t.press();
    await t.wait(300);
    for (let i = 0; i < cols + 1; i++)
        await t.keys('Right');
    await t.wait(400);
    // It is now in the last place that shows. A click there and Delete say whether it is.
    await t.move(area.x + area.width - 56, area.y + 48);
    await t.press();
    await t.wait(300);
    await t.keys('Delete');
    await t.until(() => !has(inTopRow[cols + 1]), 4000);
    check('the arrow keys keep the chosen icon in view', names.filter(name => !has(name)), [inTopRow[cols + 1]]);
    await t.wait(1200);
    await t.keys('Left');
    await t.move(area.x + area.width / 2, area.y + area.height - 4);
    for (let i = 0; i < cols + 4; i++)
        await t.keys('Left');
    await t.wait(400);
    await t.move(...point(0, 0));
    await t.press();
    await t.wait(300);
    await t.keys('F2');
    await t.wait(700);
    await t.keys('z');
    await t.keys('Return');
    await t.until(() => has('z'), 4000);
    check('and back', [has('z'), has(inTopRow[0])], [true, false]);

    // In a language that is written from right to left it starts at the first icons too.
    const locale = GLib.getenv('LC_ALL');
    GLib.setenv('LC_ALL', 'ar_EG.utf8', true);
    try {
        const more = names.map(name => `r${name}`);
        await fill(more);
        await t.move(...point(0, 0));
        await t.press();
        await t.wait(300);
        await t.keys('Delete');
        await t.until(() => !has(more[0]), 4000);
        check('right to left: it starts at the first icon', more.filter(name => !has(name)), [more[0]]);
    } finally {
        if (locale)
            GLib.setenv('LC_ALL', locale, true);
        else
            GLib.unsetenv('LC_ALL');
    }

    parts(false);
    run(`rm -rf ${desktop}`);
    GLib.mkdir_with_parents(desktop, 0o755);
});
