// Window snapping: the size a window had before comes back, whatever it was, and wide windows go from zone to zone too.
t.checks(async check => {
    const s = t.settingsOf('window-snap');
    const reset = () => s.settings_schema.list_keys().forEach(k => s.reset(k));
    reset();
    await t.closeAll();
    const area = Main.layoutManager.getWorkAreaForMonitor(0);
    const right = area.x + area.width;
    const start = async (title, width = 520) => {
        const w = t.window(title);
        w.activate(global.get_current_time());
        if (w.get_maximize_flags())
            w.unmaximize();
        await t.wait(500);
        w.move_resize_frame(true, 700, 300, width, 360);
        await t.wait(500);
        return w;
    };
    const pull = async title => {
        const [x, y, width] = t.rect(title);
        await t.carry([x + width / 2 - 100, y + 16], [[900, 400, 300]]);
        await t.wait(600);
        return t.rect(title).slice(2);
    };
    const corner = async () => {
        await t.keys('Super_L', 'Control_L', 'k');
        await t.wait(800);
    };

    await t.open('One', 'w');
    let w = await start('w');
    w.maximize();
    await t.wait(500);
    await corner();
    check('from full size into a corner', t.rect('w'), [area.x + area.width / 2, area.y + area.height / 2, area.width / 2, area.height / 2]);
    check('and out: the size it had before all that', await pull('w'), [520, 360]);

    await start('w');
    await t.keys('Super_L', 'Left');
    await t.wait(600);
    check('GNOME’s half', t.rect('w')[2], area.width / 2);
    await corner();
    check('from a half into a corner, and out', await pull('w'), [520, 360]);

    await start('w');
    await t.keys('Super_L', 'Left');
    await corner();
    check('straight after GNOME’s half', t.rect('w').slice(2), [area.width / 2, area.height / 2]);
    check('and out', await pull('w'), [520, 360]);

    await start('w');
    await corner();
    w.maximize();
    await t.wait(500);
    await corner();
    check('a corner, full size, a corner, and out', await pull('w'), [520, 360]);

    // Twice at once, from full size.
    s.set_string('layout', 'thirds');
    await start('w');
    w.maximize();
    await t.wait(500);
    await t.keys('Super_L', 'Control_L', 'Right');
    await t.keys('Super_L', 'Control_L', 'Right');
    await t.wait(800);
    check('two steps in a row', t.rect('w')[0], area.x + area.width / 3);
    check('and out', await pull('w'), [520, 360]);
    await t.closeAll();

    // One that is slow to answer.
    await t.open('One', '--slow', 'y');
    w = await start('y');
    w.maximize();
    await t.wait(500);
    await t.keys('Super_L', 'Control_L', 'k');
    await t.wait(2500);
    check('a slow window gets into the corner', t.rect('y').slice(2), [area.width / 2, area.height / 2]);
    check('and out: its old size', await pull('y'), [520, 360]);
    await t.closeAll();

    // One that can't be as narrow as a third.
    await t.open('One', '--wide', 'x');
    w = await start('x', 1000);
    const seen = [];
    for (let i = 0; i < 4; i++) {
        await t.keys('Super_L', 'Control_L', 'Right');
        await t.wait(600);
        seen.push(t.rect('x')[0]);
    }
    const [,, width] = t.rect('x');
    check('it is wider than its zone', width >= 900);
    check('a wide window goes from zone to zone, and stays on the screen', seen,
        [area.x, area.x + area.width / 3, right - width, area.x]);
    check('and out again: its old size', await pull('x'), [1000, 360]);
    reset();
    await t.closeAll();
});
