// Window memory when a screen is unplugged and comes back. Needs two screens.
t.checks(async check => {
    const s = t.settingsOf('window-memory');
    const saved = () => JSON.parse(s.get_string('saved-states'))['org.test.One'][0];
    const screens = async count => {
        await t.run('python3', '/src/tests/desktop/container/screens.py', String(count));
        await t.until(() => Main.layoutManager.monitors.length === count);
        await t.wait(2000);
    };
    const onSecond = rect => rect[0] >= Main.layoutManager.monitors[1].x;
    const inside = title => {
        const [x, y, w, h] = t.rect(title);
        const area = Main.layoutManager.getWorkAreaForMonitor(t.window(title).get_monitor());
        return x >= area.x && y >= area.y && x + w <= area.x + area.width && y + h <= area.y + area.height;
    };
    check('two screens', Main.layoutManager.monitors.length, 2);
    await t.closeAll();
    s.reset('saved-states');
    const {x} = Main.layoutManager.monitors[1];
    const home = [x + 180, 200, 600, 380];

    await t.open('One', 'a');
    await t.wait(1000);
    t.window('a').move_resize_frame(true, ...home);
    await t.wait(700);
    const before = saved();

    await screens(1);
    check('unplugged: the window is on the first screen, all of it', inside('a'));
    check('its place is not overwritten', saved(), before);
    t.window('a').maximize();
    await t.wait(700);
    t.window('a').unmaximize();
    await t.wait(700);
    check('nor when it changes there', saved(), before);
    await screens(2);
    check('it goes home with its screen', t.rect('a'), home);

    await screens(1);
    await t.closeAll();
    check('closed on the first screen: still its old place', saved(), before);
    await t.open('One', 'b');
    await t.wait(1000);
    check('opened there: all of it on the screen', inside('b'));
    check('and its old place is kept', saved(), before);
    await screens(2);
    check('it goes to its screen when that is back', onSecond(t.rect('b')));

    await screens(1);
    global.display.emit('grab-op-end', t.window('b'), 1);
    t.window('b').move_resize_frame(true, 50, 60, 600, 380);
    await t.wait(800);
    await screens(2);
    check('moved by hand meanwhile: it stays there', t.rect('b'), [50, 60, 600, 380]);
    await t.closeAll();
    await t.open('One', 'b');
    await t.wait(1000);
    check('opened again: its place with these screens', t.rect('b'), home);

    // Unplugged behind the lock screen, when ActionBar is off.
    t.window('b').move_resize_frame(true, ...home);
    await t.wait(800);
    const part = t.extension._running.get('window-memory');
    part.disable();
    await screens(1);
    part.enable();
    await t.wait(500);
    check('unplugged while locked: its place is kept', saved().x, 180);
    await screens(2);
    check('and it goes home', t.rect('b'), home);

    // An app that opens maximised goes to its screen as it is.
    await t.closeAll();
    s.set_string('saved-states', s.get_string('saved-states').replace('org.test.One', 'org.test.Three'));
    await t.open('Three', 'big', '--maximized');
    await t.wait(1000);
    check('maximised, on its own screen', [t.window('big').is_maximized(), t.window('big').get_monitor()], [true, 1]);
    await t.closeAll();
    s.reset('saved-states');
});
