// Window memory, the rest: workspaces, windows on top, places that are locked, and going off and on again.
t.checks(async check => {
    const s = t.settingsOf('window-memory');
    const saved = app => JSON.parse(s.get_string('saved-states'))[`org.test.${app}`];
    const place = (title, ...rect) => t.window(title).move_resize_frame(true, ...rect);
    const settle = () => t.wait(1000);
    const reopen = async (app, title) => {
        await t.closeAll();
        await t.open(app, title);
        await settle();
    };
    await t.closeAll();
    for (const key of s.settings_schema.list_keys())
        s.reset(key);

    // Workspaces.
    s.set_boolean('restore-workspace', true);
    await t.open('One', 'w');
    await settle();
    t.window('w').change_workspace_by_index(1, false);
    await settle();
    await t.closeAll();
    check('the workspace is saved', saved('One')[0].ws, 1);
    await t.open('Two', 'keeps the first workspace');
    await t.open('One', 'x');
    await settle();
    check('its workspace', [t.window('x').get_workspace().index(), global.workspace_manager.get_active_workspace_index()], [1, 0]);
    s.set_boolean('switch-to-workspace', true);
    t.window('x').delete(global.get_current_time());
    await t.wait(500);
    await t.open('One', 'y');
    await settle();
    check('and GNOME goes there too', global.workspace_manager.get_active_workspace_index(), 1);
    s.reset('restore-workspace');
    s.reset('switch-to-workspace');
    global.workspace_manager.get_workspace_by_index(0).activate(global.get_current_time());
    await t.closeAll();

    // On top, and on every workspace.
    s.set_boolean('restore-above', true);
    s.set_boolean('restore-sticky', true);
    await t.open('One', 'z');
    await settle();
    t.window('z').make_above();
    t.window('z').stick();
    await settle();
    await reopen('One', 'z2');
    check('on top and on every workspace', [t.window('z2').is_above(), t.window('z2').is_on_all_workspaces()], [true, true]);
    s.reset('restore-above');
    s.reset('restore-sticky');
    await t.closeAll();

    // Locked, and apps that are left alone.
    await t.open('One', 'l');
    await settle();
    place('l', 200, 200, 500, 300);
    await settle();
    s.set_boolean('locked', true);
    place('l', 800, 500, 700, 400);
    await settle();
    await reopen('One', 'l2');
    check('locked: the old place', t.rect('l2'), [200, 200, 500, 300]);
    s.reset('locked');
    s.set_string('per-app-rules', '{"org.test.One":{"enabled":false}}');
    const before = s.get_string('saved-states');
    place('l2', 900, 100, 700, 400);
    await settle();
    await t.closeAll();
    check('an app left alone is not written down', s.get_string('saved-states'), before);
    s.reset('per-app-rules');

    check('no window title is ever written down', /"(a|b|big|title)"/.test(s.get_string('saved-states')), false);

    // Off and on again, as for the lock screen.
    await t.open('One', 'k');
    await settle();
    place('k', 640, 320, 500, 300);
    await t.wait(100);
    const part = t.extension._running.get('window-memory');
    part.disable();
    check('turned off: the last change is saved', saved('One')[0].x, 640);
    part.enable();
    place('k', 660, 320, 500, 300);
    await settle();
    check('on again: it goes on', saved('One')[0].x, 660);
    await t.closeAll();

    // GNOME's own "open maximised" wish wins over a place.
    const tweaks = t.settingsOf('desktop-tweaks');
    tweaks.set_boolean('window-maximized-on-create', true);
    await t.open('One', 'v');
    await settle();
    check('the tweak that opens windows maximised works beside it', t.window('v').is_maximized());
    tweaks.reset('window-maximized-on-create');
    await t.closeAll();
    s.reset('saved-states');
});
