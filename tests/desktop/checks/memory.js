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
        if (actor?.mapped && actor.opacity > 0 && actor.get_first_child()?.opacity > 0)
            seen.add(t.rect('a2').join());
    });
    await t.open('One', 'a2');
    await settle();
    global.stage.disconnect(id);
    check('place and size', t.rect('a2'), [1200, 600, 600, 380]);
    check('it is never seen anywhere else', [...seen], ['1200,600,600,380']);
    check('it is all there', global.get_window_actors()[0].get_children().map(part => part.opacity), [255]);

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

    // More windows than there are places for: the one too many leaves the others' alone.
    s.set_string('saved-states', '{}');
    for (const [i, title] of ['1', '2', '3', '4'].entries()) {
        await t.open('One', title);
        await settle();
        place(title, 100 + 460 * (i % 2), 100 + 320 * (i >> 1), 420, 260);
    }
    await settle();
    const four = saved('One');
    await t.open('One', '5');
    await settle();
    place('5', 1100, 300, 500, 300);
    await settle();
    check('a fifth window doesn’t take the place of the fourth', [saved('One'), four.length], [four, 4]);
    await t.closeAll();
    s.reset('saved-states');
});
