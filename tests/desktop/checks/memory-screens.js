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

    // GNOME shows windows on the second screen on every workspace. That is not the window's own doing.
    s.set_boolean('restore-sticky', true);
    t.window('b').move_resize_frame(true, x + 120, 120, 600, 380);
    await t.wait(800);
    check('on the second screen: not noted as on every workspace', [t.window('b').is_on_all_workspaces(), saved().st ?? 0], [true, 0]);
    await t.closeAll();
    await screens(1);
    await t.open('One', 'b');
    await t.wait(1000);
    check('opened on the first: on one workspace', t.window('b').is_on_all_workspaces(), false);
    await screens(2);
    t.window('b').move_resize_frame(true, 100, 120, 600, 380);
    await t.wait(800);
    t.window('b').stick();
    await t.wait(800);
    t.window('b').move_resize_frame(true, x + 120, 120, 600, 380);
    await t.wait(800);
    check('a person’s own choice is kept there', saved().st, 1);
    t.window('b').move_resize_frame(true, 100, 120, 600, 380);
    await t.wait(800);
    t.window('b').unstick();
    s.reset('restore-sticky');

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

    // It opens where it was, and is never seen on the screen where GNOME puts it first.
    const area = Main.layoutManager.getWorkAreaForMonitor(1);
    const opens = async (what, saved, wanted, ...options) => {
        s.set_string('saved-states', JSON.stringify({'org.test.One': [{x: 180, y: 200, w: 600, h: 380, m: 'Meta-1', ...saved}]}));
        const seen = new Set();
        const id = global.stage.connect('after-paint', () => {
            const actor = global.get_window_actors().find(a => a.meta_window.title === what);
            if (actor?.mapped && actor.opacity > 0 && actor.get_first_child()?.opacity > 0)
                seen.add(`${t.rect(what)}, ${actor.x >= x - 40}`);
        });
        await t.open('One', what, ...options);
        await t.wait(1000);
        global.stage.disconnect(id);
        check(`${what}: only seen where it was`, [...seen], [`${wanted}, true`]);
        await t.closeAll();
    };
    await opens('at its size', {}, home);
    await opens('opens maximised by itself', {}, [area.x, area.y, area.width, area.height], '--maximized');
    s.set_boolean('restore-maximized', true);
    await opens('was maximised', {mx: 1}, [area.x, area.y, area.width, area.height]);
    s.reset('restore-maximized');
    s.reset('saved-states');
});
