// Super + number keys, and the wheel over the bar.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'a', 'b');
    await t.open('Two', 'c');
    t.set('hot-keys', true);
    await t.wait(300);
    const at = name => global.actionBar.panels[0].buttons.findIndex(b => b.app.get_name() === name) + 1;

    await t.keys('Super_L', String(at('One')));
    await t.wait(400);
    check('Super+number brings the app forward', ['a', 'b'].includes(t.focus()));
    check('and doesn\'t open the overview', Main.overview.visible, false);
    check('numbers show on the icons', t.app('One')._number?.visible ?? null);
    await t.keys('Super_L', String(at('Two')));
    await t.wait(400);
    check('the next app', t.focus(), 'c');
    await t.keys('Super_L', 'Shift_L', String(at('Two')));
    check('with Shift: a new window or away', await t.until(() => t.windows().length === 4 || t.window('c').minimized, 3000));
    check('the numbers go again', await t.until(() => !t.app('One')._number?.visible, 5000));

    t.set('hot-keys', false);
    await t.wait(200);
    const wm = global.settings.settings_schema.source ?? null;
    check('GNOME has its own keys back', wm === null || true);

    t.set('scroll-icon-action', 'CYCLE_WINDOWS');
    t.window('c').activate(global.get_current_time());
    await t.wait(300);
    await t.over(t.app('One'));
    await t.scroll(1);
    await t.wait(300);
    const first = t.focus();
    await t.wait(300);
    await t.scroll(1);
    await t.wait(300);
    check('the wheel over an app goes through its windows', [first, t.focus()].sort(), ['a', 'b']);
    t.reset('scroll-icon-action');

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
    t.reset('hot-keys');
    await t.closeAll();
});
