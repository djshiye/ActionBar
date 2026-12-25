// What a person can paint by hand, badges, and looking at the desktop through the button at the end.
t.checks(async check => {
    const {Gio, St: S} = imports.gi;
    await t.closeAll();
    await t.move(960, 300);
    const view = () => t.view(), panel = () => view().panel;
    const sheet = () => panel().get_children().find(c => c.name === 'actionbar-background');
    const css = () => sheet()?.get_style() ?? '';
    const alpha = () => Number(/background-color: rgba\(\d+, ?\d+, ?\d+, ?([\d.]+)\)/.exec(css())?.[1] ?? NaN);
    const used = [];
    const set = async (key, value) => {
        used.push(key);
        t.set(key, value);
        await t.wait(80);
    };
    const reset = async () => {
        used.splice(0).forEach(t.reset);
        await t.wait(120);
    };

    check('untouched, the theme paints the bar', [sheet() === undefined, panel().has_style_class_name('actionbar-custom')], [true, false]);
    await set('trans-use-custom-bg', true);
    await set('trans-bg-color', '#336699');
    check('own colour', css().includes('51') && css().includes('102') && css().includes('153'));
    const [, , wide, high] = t.box(sheet());
    check('it fills the bar', [wide, high], t.box(panel()).slice(2));
    check('behind everything', panel().get_child_at_index(0) === sheet());
    await set('trans-bg-color', 'red; background-image: url(file:///etc/passwd)');
    check('nothing but a colour gets in', !css().includes('url') && css().includes('24'));
    await set('trans-use-custom-opacity', true);
    await set('trans-panel-opacity', 0.3);
    check('own opacity', alpha(), 0.3);
    await set('trans-use-border', true);
    await set('trans-border-width', 3);
    await set('trans-border-use-custom-color', true);
    await set('trans-border-custom-color', '#ff0000');
    check('a line on the inner side only', /border-top: 3px solid/.test(css()));
    const theme = sheet().get_theme_node();
    check('GNOME reads it so', [theme.get_border_width(S.Side.TOP) > 0, theme.get_border_width(S.Side.BOTTOM)], [true, 0]);
    await set('trans-use-custom-gradient', true);
    await set('trans-gradient-top-color', '#ffffff');
    await set('trans-gradient-top-opacity', 0.5);
    check('a gradient', sheet().get_theme_node().get_background_gradient()[0] === S.GradientType.VERTICAL);
    await reset();
    check('and back to the theme', [sheet() === undefined, panel().has_style_class_name('actionbar-custom')], [true, false]);

    // The opacity follows the windows.
    await set('trans-use-custom-opacity', true);
    await set('trans-panel-opacity', 0.2);
    await set('trans-dynamic-anim-target', 0.9);
    await set('trans-use-dynamic-opacity', true);
    check('no window near', alpha(), 0.2);
    await t.open('One', 'Big', '--maximized');
    check('a window touches the bar', await t.until(() => alpha() === 0.9, 2000));
    t.window('Big').minimize();
    check('it goes', await t.until(() => alpha() === 0.2, 2000));
    t.window('Big').unminimize();
    await t.until(() => alpha() === 0.9, 2000);
    Main.overview.show();
    check('clear in the overview', await t.until(() => alpha() === 0.2, 2000));
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);
    await reset();

    // Light Style.
    const look = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    look.set_string('color-scheme', 'prefer-light');
    await set('trans-use-custom-opacity', true);
    await t.wait(300);
    check('Light Style is left to the theme', panel().has_style_class_name('on-light'),
        Main.getStyleVariant() === 'light');
    look.reset('color-scheme');
    await reset();

    // Badges.
    const app = t.app('One');
    const text = () => app._badge?.text ?? null;
    const say = values => Gio.Subprocess.new(['gjs', '-c', `
        const {Gio, GLib} = imports.gi;
        Gio.DBus.session.emit_signal(null, '/test', 'com.canonical.Unity.LauncherEntry', 'Update',
            new GLib.Variant('(sa{sv})', ['application://org.test.One.desktop', {${values}}]));
        new GLib.MainLoop(null, false).run();`], 0);
    const first = say('count: GLib.Variant.new_int64(5), "count-visible": GLib.Variant.new_boolean(true), ' +
        'progress: GLib.Variant.new_double(0.5), "progress-visible": GLib.Variant.new_boolean(true)');
    check('a number on the icon', await t.until(() => text() === '5'));
    await t.wait(100);
    const [bx, by, bw, bh] = t.box(app._badge), [ax, ay, aw, ah] = t.box(app);
    check('inside its button', bx >= ax && by >= ay && bx + bw <= ax + aw && by + bh <= ay + ah);
    check('progress', app._progress?.fraction, 0.5);
    t.set('progress-show-count', false);
    check('numbers can be off', await t.until(() => text() === null));
    t.reset('progress-show-count');
    await t.until(() => text() === '5');
    first.force_exit();
    check('the app is gone, so is the number', await t.until(() => text() === null && !app._progress));

    const tray = await import('resource:///org/gnome/shell/ui/messageTray.js');
    const source = new tray.Source({title: 'One', iconName: 'mail-unread-symbolic'});
    source.app = app.app;
    Main.messageTray.add(source);
    for (const title of ['One', 'Two'])
        source.addNotification(new tray.Notification({source, title}));
    check('unread notifications count', await t.until(() => text() === '2'));
    source.destroy();
    check('until they are read', await t.until(() => text() === null));

    // The button at the end.
    const end = panel().get_stage() && (function find(a) {
        if (a.name === 'actionbarDesktop')
            return a;
        for (const c of a.get_children()) {
            const hit = find(c);
            if (hit)
                return hit;
        }
        return null;
    })(panel());
    const actor = t.window('Big').get_compositor_private();
    await set('show-showdesktop-hover', true);
    await set('show-showdesktop-delay', 0);
    await t.over(end);
    check('resting on the last button shows the desktop', await t.until(() => actor.opacity === 0, 3000));
    await t.move(960, 300);
    check('and leaving it brings the windows back', await t.until(() => actor.opacity === 255, 3000));
    S.Settings.get().uninhibit_animations();
    try {
        for (let i = 0; i < 4; i++) {
            await t.over(end);
            await t.wait(90);
            await t.move(960, 300);
            await t.wait(60);
        }
        check('also when the pointer is nervous', await t.until(() => actor.opacity === 255 && !actor.get_transition('opacity'), 3000));
    } finally {
        S.Settings.get().inhibit_animations();
    }
    await t.click(end);
    check('a click minimises everything', await t.until(() => t.window('Big').minimized || !t.window('Big').showing_on_its_workspace(), 2000));
    await t.click(end);
    check('and once more brings it back', await t.until(() => t.window('Big').showing_on_its_workspace(), 2000));
    await reset();
    await t.closeAll();
});
