// Window memory: an app's windows open where they were, whatever state they were closed in.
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

    // Place and size, without a jump that a person sees.
    await t.open('One', 'a');
    await settle();
    place('a', 1200, 600, 600, 380);
    await settle();
    await t.closeAll();
    const seen = new Set();
    const id = global.stage.connect('after-paint', () => {
        const actor = global.get_window_actors().find(a => a.meta_window.title === 'a2');
        if (actor?.mapped && actor.opacity > 0)
            seen.add(t.rect('a2').join());
    });
    await t.open('One', 'a2');
    await settle();
    global.stage.disconnect(id);
    check('place and size', t.rect('a2'), [1200, 600, 600, 380]);
    check('it is never seen anywhere else', [...seen], ['1200,600,600,380']);

    // Right before it closes counts too.
    place('a2', 700, 300, 500, 300);
    await t.wait(150);
    await reopen('One', 'a3');
    check('moved just before it closed', t.rect('a3'), [700, 300, 500, 300]);

    // Two windows of one app.
    await t.open('One', 'b');
    await settle();
    check('a second window steps aside', t.rect('b').slice(0, 2), [732, 332]);
    place('a3', 100, 100, 500, 300);
    place('b', 900, 200, 700, 400);
    await settle();
    await reopen('One', 'c');
    await t.open('One', 'd');
    await settle();
    check('two windows go back to their own places', [t.rect('c'), t.rect('d')], [[100, 100, 500, 300], [900, 200, 700, 400]]);
    await t.closeAll();

    // Maximised: the size to go back to is kept.
    await t.open('Two', 'm');
    await settle();
    place('m', 300, 300, 640, 360);
    await settle();
    t.window('m').maximize();
    await settle();
    await reopen('Two', 'n');
    check('closed while maximised, opens at its normal size', [t.window('n').is_maximized(), t.rect('n')], [false, [300, 300, 640, 360]]);
    s.set_boolean('restore-maximized', true);
    t.window('n').maximize();
    await settle();
    await reopen('Two', 'o');
    check('maximised again, if wanted', t.window('o').is_maximized());
    t.window('o').unmaximize();
    await settle();
    check('with its normal size under it', t.rect('o'), [300, 300, 640, 360]);
    await reopen('Two', 'p');
    check('and not when it wasn’t', t.window('p').is_maximized(), false);
    s.reset('restore-maximized');

    // Half a screen isn't a size to remember.
    t.window('p').activate(global.get_current_time());
    await t.wait(200);
    await t.keys('Super_L', 'Left');
    await settle();
    check('it is on the left half', t.rect('p').slice(0, 2), [0, 0]);
    check('its own size is kept', saved('Two')[0].w, 640);
    await t.closeAll();

    // An app that opens maximised by itself, with and without a place.
    s.set_string('saved-states', '{}');
    await t.open('Three', 'big', '--maximized');
    await settle();
    check('nothing saved: it stays maximised', t.window('big').is_maximized());
    await t.closeAll();
    s.set_string('saved-states', '{"org.test.Three":[{"x":300,"y":200,"w":600,"h":380,"m":"Meta-0"}]}');
    await t.open('Three', 'big', '--maximized');
    await settle();
    check('a place saved: it stays maximised', t.window('big').is_maximized());
    t.window('big').unmaximize();
    await settle();
    await t.closeAll();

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
