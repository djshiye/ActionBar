// Moving apps along the bar, and a file or window dragged over it.
t.checks(async check => {
    await t.closeAll();
    global.settings.reset('favorite-apps');
    global.settings.set_strv('favorite-apps', ['org.gnome.Nautilus', 'org.gnome.Ptyxis', 'org.test.One', 'org.test.Two'].map(id => `${id}.desktop`));
    t.reset('taskbar-locked');
    await t.wait(300);
    const favorites = () => global.settings.get_strv('favorite-apps').map(id => id.split('.').at(-2));
    const start = global.settings.get_strv('favorite-apps');
    check('starts with', favorites(), ['Nautilus', 'Ptyxis', 'One', 'Two']);

    const [x, y] = t.center(t.app('One'));
    await t.drag(t.app('Two'), [x - 14, y]);
    check('a pinned app moves left', favorites(), ['Nautilus', 'Ptyxis', 'Two', 'One']);
    const [x2] = t.center(t.app('One'));
    await t.drag(t.button(0), [x2 + 14, y]);
    check('and right, to the end', favorites(), ['Ptyxis', 'Two', 'One', 'Nautilus']);

    // The same with a finger that rests a moment first, as in GNOME's own dock.
    const [x4] = t.center(t.button(3));
    await t.touch(t.center(t.button(0)), [[x4 - 60, y], [x4 + 14, y]], 300);
    check('and with a finger', favorites(), ['Two', 'One', 'Nautilus', 'Ptyxis']);
    global.settings.set_strv('favorite-apps', ['org.gnome.Ptyxis.desktop', 'org.test.Two.desktop', 'org.test.One.desktop', 'org.gnome.Nautilus.desktop']);
    await t.wait(400);

    await t.open('Three', 'z');
    check('a running app comes last', t.bar.views[0].taskbar.buttons.at(-1).app.get_name(), 'Three');
    const [x3] = t.center(t.button(0));
    await t.drag(t.app('Three'), [x3 - 14, y]);
    check('dropped among the pinned ones it is pinned', favorites()[0], 'Three');

    t.set('taskbar-locked', true);
    await t.wait(200);
    const before = favorites();
    await t.drag(t.app('Two'), [x3 - 14, y]);
    check('locked: nothing moves', favorites(), before);
    t.reset('taskbar-locked');

    global.settings.set_strv('favorite-apps', start);
    await t.wait(300);
    check('and the bar follows GNOME\'s own list', global.everbar.panels[0].buttons.map(b => b.app.get_name()).slice(-3), ['One', 'Two', 'Three']);
    await t.closeAll();
    await t.wait(300);
    check('nothing left behind', global.everbar.panels[0].buttons.length, 4);
});
