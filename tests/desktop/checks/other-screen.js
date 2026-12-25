// Two screens or workspaces, each with its own windows; the overview on the screen where it was asked for.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    global.settings.set_strv('favorite-apps', ['org.test.One.desktop']);
    t.set('isolate-workspaces', true);
    await t.open('One', 'a');
    const manager = global.workspace_manager;
    const go = async i => {
        manager.get_workspace_by_index(i).activate(global.get_current_time());
        await t.wait(500);
    };
    await go(1);
    check('its windows are elsewhere', t.app('One').windows.length, 0);
    await t.click(t.app('One'));
    check('a click opens a new window here', await t.until(() => t.windows().length === 2, 5000));
    check('and stays here', manager.get_active_workspace_index(), 1);
    await t.closeAll();
    await go(0);
    t.reset('isolate-workspaces');

    const {overview} = t.bar;
    const box = () => t.box(Main.overview._overview);
    const monitors = Main.layoutManager.monitors.map(m => [m.x, m.y, m.width, m.height]);
    const open = async view => {
        await t.click(view.showApps);
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
        await t.wait(300);
    };
    const close = async () => {
        Main.overview.hide();
        await t.until(() => !Main.overview.visible);
        await t.wait(200);
    };
    await open(t.view(0));
    check('Show Apps opens the grid on its screen', box(), monitors[t.view(0).screen.index]);
    await close();
    if (monitors.length > 1) {
        const second = t.view(1);
        await open(second);
        const {index} = second.screen;
        check('also on the second one', box(), monitors[index]);
        const inside = actor => t.box(actor)[0] >= monitors[index][0] && t.box(actor)[0] < monitors[index][0] + monitors[index][2];
        const {_controls: controls} = Main.overview._overview;
        check('with its search and apps', [inside(controls._searchEntry), inside(controls._appDisplay)], [true, true]);
        check('GNOME still knows its main screen', Main.layoutManager.primaryMonitor.index, Main.layoutManager.primaryIndex);
        await close();
        check('and forgets that screen after', overview.screen, Main.layoutManager.primaryIndex);
        Main.overview.show();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
        await t.wait(300);
        check('the overview by itself is on the main screen', box(), monitors[Main.layoutManager.primaryIndex]);
        await close();
        const groups = Main.ctrlAltTabManager._items.filter(i => i.root === second.panel).length;
        check('Ctrl+Alt+Tab knows the second bar', groups, 1);
    }

    // Spread shows windows from other workspaces as well.
    await t.open('One', 'a', 'b', 'c');
    t.window('b').change_workspace_by_index(1, false);
    t.set('click-action', 'TOGGLE-SPREAD');
    t.set('show-window-previews', false);
    await t.wait(300);
    await t.click(t.app('One'));
    await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
    const views = Main.overview._overview._controls._workspacesDisplay._workspacesViews;
    const shown = views.flatMap(v => (v._workspaces ?? []).map(w => w._windows.length));
    check('spread: all windows of the app together', Math.max(...shown), 3);
    await close();
    t.reset('click-action');
    t.reset('show-window-previews');
    await t.closeAll();
    global.settings.reset('favorite-apps');
});
