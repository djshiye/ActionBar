// Super + number keys, and the wheel over the bar.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'a', 'b');
    await t.open('Two', 'c');
    t.set('hot-keys', true);
    await t.wait(300);
    const at = name => String(global.actionBar.panels[0].buttons.findIndex(b => b.app.get_name() === name) + 1);
    const numbers = () => t.bar.hotkeys._labels.filter(l => l.mapped).map(l => l.text);

    t.set('hotkeys-overlay-combo', 'TEMPORARILY');
    await t.keys('Super_L', at('One'));
    await t.wait(300);
    check('Super+number brings the app forward', ['a', 'b'].includes(t.focus()));
    check('and doesn\'t open the overview', Main.overview.visible, false);
    check('numbers show on the icons', numbers(), ['1', '2', '3', '4']);
    await t.keys('Super_L', at('Two'));
    await t.wait(300);
    check('the next app', t.focus(), 'c');
    check('the numbers go again', await t.until(() => !numbers().length, 4000));
    t.set('hotkeys-overlay-combo', 'NEVER');
    await t.keys('Super_L', at('Two'));
    await t.wait(300);
    check('or never come', [numbers(), t.window('c').minimized], [[], true]);
    t.reset('hotkeys-overlay-combo');

    await t.keys('Super_L', 'Control_L', at('Two'));
    check('with Ctrl: a new window', await t.until(() => t.windows().length === 4, 4000));

    // GNOME's own Super+number keys work again when these are off: they open the app too, from GNOME's list.
    t.set('hot-keys', false);
    await t.wait(200);
    t.window('c').activate(global.get_current_time());
    await t.wait(300);
    await t.keys('Super_L', at('One'));
    await t.wait(300);
    check('GNOME has its own keys back', ['a', 'b'].includes(t.focus()));
    t.reset('hot-keys');

    t.window('c').activate(global.get_current_time());
    await t.wait(300);
    await t.over(t.app('One'));
    const wheel = [];
    for (let i = 0; i < 3; i++) {
        await t.scroll(1);
        await t.wait(350);
        wheel.push(t.focus());
    }
    check('the wheel over an app goes through its windows', [wheel.slice(0, 2).sort(), wheel[2] === wheel[0]], [['a', 'b'], true]);

    t.set('scroll-panel-action', 'SWITCH_WORKSPACE');
    const desk = () => global.workspace_manager.get_active_workspace_index();
    await t.move(960, t.box(t.view().panelBox)[1] + 20);
    await t.scroll(1);
    await t.wait(400);
    check('the wheel over the bar changes workspace', desk(), 1);
    await t.scroll(-1);
    await t.wait(400);
    check('and back', desk(), 0);
    t.set('scroll-panel-action', 'NOTHING');
    await t.scroll(1);
    await t.wait(300);
    check('or nothing', desk(), 0);
    t.reset('scroll-panel-action');
    await t.closeAll();
});
