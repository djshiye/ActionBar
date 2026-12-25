// Window memory on request: rules by title and pattern, all windows back at once, a window's own menu, Quick Settings.
t.checks(async check => {
    const s = t.settingsOf('window-memory');
    const json = key => JSON.parse(s.get_string(key));
    const rules = value => s.set_string('per-app-rules', JSON.stringify(value));
    const place = (title, ...rect) => t.window(title).move_resize_frame(true, ...rect);
    const settle = () => t.wait(1000);
    const A = [200, 200, 500, 300], B = [900, 420, 600, 380], C = [1100, 120, 640, 400];
    await t.closeAll();
    for (const key of s.settings_schema.list_keys())
        s.reset(key);

    // The first time: in the middle.
    const area = Main.layoutManager.getWorkAreaForMonitor(0);
    const isCentred = title => {
        const [x, y, w, h] = t.rect(title);
        return Math.abs(2 * x + w - 2 * area.x - area.width) <= 2 && Math.abs(2 * y + h - 2 * area.y - area.height) <= 2;
    };
    s.set_boolean('avoid-overlap', false);
    await t.open('One', 'first');
    await t.open('Two', 'second');
    await settle();
    check('no place yet: in the middle', [isCentred('first'), isCentred('second')], [true, true]);
    await t.closeAll();
    s.reset('saved-states');
    s.set_boolean('center-new', false);
    await t.open('One', 'first');
    await t.open('Two', 'second');
    await settle();
    check('or where GNOME puts it', isCentred('first') && isCentred('second'), false);
    s.reset('center-new');
    s.reset('avoid-overlap');
    await t.closeAll();
    s.reset('saved-states');

    // By title, exactly and by pattern: places of their own.
    rules({'title:Inbox': {}, 'title-pattern:^Dev': {}, 'title-pattern:(((': {}, 'title:Leave me': {enabled: false}});
    await t.closeAll();
    await t.open('One', 'plain');
    await settle();
    place('plain', ...A);
    await t.open('One', 'Inbox');
    await t.open('One', 'DevTools - secret page');
    await settle();
    place('Inbox', ...B);
    place('DevTools - secret page', ...C);
    await settle();
    await t.closeAll();
    await t.open('One', 'DevTools - other');
    await t.open('One', 'Inbox');
    await t.open('One', 'plain 2');
    await settle();
    check('each goes to its own place', ['DevTools - other', 'Inbox', 'plain 2'].map(t.rect), [C, B, A]);
    check('saved under the rule', Object.keys(json('saved-states')).sort(), ['org.test.One', 'title-pattern:^Dev', 'title:Inbox']);
    check('no title of a window is written down', /secret|other|plain/.test(s.get_string('saved-states')), false);
    await t.open('One', 'Leave me');
    await settle();
    place('Leave me', 10, 60, 500, 300);
    const before = s.get_string('saved-states');
    await settle();
    check('left alone by title', s.get_string('saved-states'), before);

    // Locked, moved about, and all back at once.
    s.set_boolean('locked', true);
    place('Inbox', 20, 60, 700, 500);
    t.window('DevTools - other').maximize();
    await settle();
    s.set_strv('restore-all-shortcut', ['<Super><Shift>F9']);
    await t.wait(200);
    await t.keys('Super_L', 'Shift_L', 'F9');
    await settle();
    check('the shortcut puts all back', ['DevTools - other', 'Inbox', 'plain 2'].map(t.rect), [C, B, A]);
    check('and leaves the one that is left alone', t.rect('Leave me').slice(0, 2), [10, 60]);
    place('Inbox', 20, 60, 700, 500);
    await settle();
    s.set_string('request', 'restore');
    await settle();
    check('so does the button in the settings', [t.rect('Inbox'), s.get_string('request')], [B, 'done:3']);
    place('Inbox', 20, 60, 700, 500);
    await settle();
    s.set_string('request', 'save:title:Inbox');
    await settle();
    check('saved now, though it is locked', [json('saved-states')['title:Inbox'][0].w, s.get_string('request')], [700, 'done:1']);
    s.reset('request');
    s.reset('locked');

    // Paused.
    s.set_boolean('paused', true);
    const kept = s.get_string('saved-states');
    place('plain 2', 640, 360, 500, 300);
    await settle();
    check('paused: nothing is written down', s.get_string('saved-states'), kept);
    await t.closeAll();
    await t.open('One', 'plain 3');
    await settle();
    check('nor put back', String(t.rect('plain 3')) === String(A), false);
    s.reset('paused');
    await t.closeAll();

    // Only the apps with a rule.
    s.set_boolean('only-rules', true);
    s.reset('saved-states');
    rules({'org.test.Two': {'enabled': true}, 'app-pattern:Thr.e$': {'restore-size': false}});
    await t.open('One', 'one');
    await t.open('Two', 'two');
    await t.open('Three', 'three');
    await settle();
    check('only the apps with a rule', Object.keys(json('saved-states')).sort(), ['org.test.Three', 'org.test.Two']);
    s.reset('only-rules');
    s.reset('per-app-rules');
    s.reset('saved-states');
    await t.closeAll();

    // A title that comes a moment after the window.
    rules({'title:Late': {}});
    s.set_string('saved-states', JSON.stringify({'title:Late': [{x: 900, y: 420, w: 600, h: 380, m: 'Meta-0'}]}));
    await t.open('One', 'early', '--late');
    await t.until(() => t.window('Late'));
    await settle();
    check('it still goes to its place', t.rect('Late').slice(2), [600, 380]);
    s.reset('per-app-rules');
    s.reset('saved-states');
    await t.closeAll();

    // The window's menu.
    await t.open('One', 'My window');
    await settle();
    const manager = Main.wm._windowMenuManager;
    const part = () => t.extension._running.get('window-memory')._windowMenu;
    const open = async () => {
        manager.showWindowMenuForWindow(t.window('My window'), 0, {x: 700, y: 500, width: 0, height: 0});
        await t.wait(300);
        const own = manager._manager.activeMenu._getMenuItems().find(i => i.label?.text === 'Window memory…');
        if (own) {
            await t.click(own);
            await t.until(() => part()._menu?.isOpen);
            await t.wait(400);
        }
        return own;
    };
    const close = async () => {
        await t.keys('Escape');
        await t.until(() => Main.modalCount === 0);
        await t.wait(300);
    };
    await open();
    const item = text => part()._menu._getMenuItems().find(i => i.label?.text === text);
    const [left, top, , high] = t.box(part()._menu.actor);
    check('it is where the other one was, and all of it is on the screen', Math.abs(left - 700) < 20 && top >= area.y && top + high <= area.y + area.height);
    await t.click(item('Remember this app’s windows'));
    check('left alone', json('per-app-rules'), {'org.test.One': {enabled: false}});
    check('the menu stays open', [part()._menu?.isOpen, item('Left alone') !== undefined], [true, true]);
    check('the rest waits', item('Bring back its size').sensitive, false);
    await t.click(item('Remember this app’s windows'));
    check('and back: no rule is left', json('per-app-rules'), {});
    await t.click(item('Only windows with this title'));
    check('by title', json('per-app-rules'), {'title:My window': {}});
    await t.click(item('Keep the saved place as it is'));
    check('locked, with its place saved', [json('per-app-rules'), json('saved-states')['title:My window']?.length],
        [{'title:My window': {locked: true}}, 1]);
    await t.click(item('Only windows with this title'));
    check('by app again: its title is gone', /My window/.test(s.get_string('per-app-rules') + s.get_string('saved-states')), false);
    await close();
    s.set_boolean('show-in-window-menu', false);
    check('not in the menu, if not wanted', (await open()) === undefined && !part() && !Object.hasOwn(manager, 'showWindowMenuForWindow'));
    await close();
    s.reset('show-in-window-menu');

    // Quick Settings.
    const quick = () => Main.panel.statusArea.quickSettings.menu._grid.get_children().find(c => c.title === 'Windows');
    check('not in Quick Settings by itself', quick() === undefined);
    s.set_boolean('show-in-quick-settings', true);
    check('it is on', quick()?.checked);
    quick().checked = false;
    check('and pauses', s.get_boolean('paused'));
    s.reset('paused');
    check('and goes on', quick().checked);
    s.reset('show-in-quick-settings');
    check('gone again', quick() === undefined);

    await t.closeAll();
    for (const key of s.settings_schema.list_keys())
        s.reset(key);
});
