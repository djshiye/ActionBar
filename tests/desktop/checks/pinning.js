// Pinning and unpinning by dragging, and something dragged out of an app over the bar.
t.checks(async check => {
    await t.closeAll();
    global.settings.set_strv('favorite-apps', ['org.gnome.Nautilus', 'org.test.One', 'org.test.Two'].map(id => `${id}.desktop`));
    await t.open('Two', 'two');
    await t.open('Three', 'three', 'four');
    await t.wait(300);
    const pinned = () => global.settings.get_strv('favorite-apps').map(id => id.split('.').at(-2));
    const {taskbar, showApps} = t.view();
    const names = () => taskbar.buttons.map(b => b.app.get_name());
    const [last, y] = t.center(t.app('Three'));

    let shown = false;
    await t.carry(t.center(t.app('Two')), [[last + 14, y], [last + 16, y]], () => (shown = taskbar.has_style_class_name('dragging')));
    check('a pinned app dropped after a running one is unpinned', pinned(), ['Nautilus', 'One']);
    check('and stays there while it runs', names().slice(-2), ['Three', 'Two']);
    check('the pinned ones stood out meanwhile', [shown, taskbar.has_style_class_name('dragging')], [true, false]);

    const to = t.center(showApps);
    let tag = '';
    await t.carry(t.center(t.app('One')), [to, [to[0] + 2, to[1]]], () => (tag = t.bar.previews._tooltip?.text));
    check('dropped on Show Apps an app is unpinned', pinned(), ['Nautilus']);
    check('and it says so first', [tag, t.bar.previews._tooltip?.text !== 'Unpin'], ['Unpin', true]);
    await t.carry(t.center(t.app('Three')), [to, [to[0] + 2, to[1]]]);
    check('an app that isn\'t pinned just goes back', [pinned(), names().slice(-2).sort()], [['Nautilus'], ['Three', 'Two']]);

    // Something dragged out of a window.
    await t.open('One', '--drag', 'source');
    const source = () => (([x, top, w, h]) => [x + w / 2, top + h / 2])(t.rect('source'));
    const start = source();
    let front = '';
    const over = b => t.center(b);
    t.window('source').activate(global.get_current_time());
    await t.wait(200);
    await t.carry(start, [[start[0] + 40, start[1] + 40], [...over(t.app('Two')), 700]], () => (front = t.focus()));
    check('resting on an app with a dragged file brings its window forward', front, 'two');
    t.window('source').activate(global.get_current_time());
    await t.wait(300);
    let choices = 0;
    await t.carry(start, [[start[0] + 40, start[1] + 40], [...over(t.app('Three')), 800]], async () => {
        choices = t.bar.previews.popup.visible ? t.bar.previews.popup.list.get_n_children() : 0;
        const picture = t.bar.previews.popup.list.get_children().find(p => p.window.title === 'three');
        await t.over(picture);
        await t.wait(700);
        front = t.focus();
    });
    check('with several windows their previews come up', choices, 2);
    check('and resting on one opens it', front, 'three');
    check('nothing stays open', await t.until(() => !t.bar.previews.popup.visible, 1500));
    t.window('source').activate(global.get_current_time());
    await t.wait(300);
    const [bx, by, bw, bh] = t.box(t.view().panel);
    await t.carry(start, [[start[0] + 40, start[1] + 40], [bx + bw / 2, by + bh / 2, 1300]], () => (front = Main.overview.visible));
    check('the empty bar opens the overview', front);
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);
    await t.closeAll();
    global.settings.reset('favorite-apps');
});
