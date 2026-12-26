// Keep awake: what GNOME is asked for, and that it is let go of.
t.checks(async check => {
    const {Gio, GLib} = imports.gi;
    const s = t.settingsOf('keep-awake');
    s.settings_schema.list_keys().forEach(k => s.reset(k));
    // The test desktop has no session manager, so this stands in for it.
    const held = new Map();
    let last = 0;
    const info = Gio.DBusNodeInfo.new_for_xml(`<node><interface name="org.gnome.SessionManager">
        <method name="Inhibit"><arg type="s" direction="in"/><arg type="u" direction="in"/><arg type="s" direction="in"/><arg type="u" direction="in"/><arg type="u" direction="out"/></method>
        <method name="Uninhibit"><arg type="u" direction="in"/></method></interface></node>`).interfaces[0];
    const object = Gio.DBus.session.register_object('/org/gnome/SessionManager', info, (_c, _s, _p, _i, method, args, call) => {
        if (method === 'Inhibit') {
            held.set(++last, args.deepUnpack()[3]);
            call.return_value(new GLib.Variant('(u)', [last]));
        } else {
            held.delete(args.deepUnpack()[0]);
            call.return_value(null);
        }
    }, null, null);
    const name = Gio.bus_own_name_on_connection(Gio.DBus.session, 'org.gnome.SessionManager', 0, null, null);
    const main = t.extension.getSettings();
    main.reset('parts-off');
    await t.wait(300);
    const inQuickSettings = () => Main.panel.statusArea.quickSettings.menu._grid.get_children().some(c => c.title === 'Keep Awake');
    check('not in Quick Settings until it is wanted', inQuickSettings(), false);
    main.set_strv('parts-off', ['system-monitor', 'desktop-icons']);
    await t.wait(300);
    check('switched on in the settings: there', inQuickSettings());
    const part = () => t.extension._running?.get('keep-awake');
    const flags = () => [...held.values()];
    try {
        check('off at first', [part()._toggle.checked, part()._indicator.icon.visible, flags()], [false, false, []]);
        part()._toggle.emit('clicked', 1);
        await t.wait(200);
        check('on: no sleep and no dark screen', [part()._toggle.checked, part()._toggle.subtitle, part()._indicator.icon.visible, flags()],
            [true, 'On', true, [12]]);
        s.set_boolean('keep-screen-on', false);
        await t.wait(200);
        const header = () => part()._toggle.menu._headerSubtitle.text;
        check('the screen may go dark, and it says so', [flags(), header()], [[4], 'No sleep, but the screen may go dark']);
        s.reset('keep-screen-on');
        check('and no longer', header(), 'Screen stays on, no sleep');
        part().keep(30);
        await t.wait(200);
        check('for half an hour', [/^Until /.test(part()._toggle.subtitle), flags()], [true, [12]]);
        part()._end = Date.now() + 300;
        part()._update();
        await t.wait(700);
        check('it ends by itself', [part()._toggle.checked, flags()], [false, []]);

        // Quicker than GNOME answers.
        for (let i = 0; i < 7; i++)
            part().keep(i % 2 ? null : Infinity);
        await t.wait(300);
        check('on and off quickly', [part()._toggle.checked, flags()], [true, [12]]);

        Main.screenShield.lock(false);
        await t.wait(1200);
        check('locked: let go', flags(), []);
        Main.screenShield.deactivate(false);
        await t.until(() => part());
        await t.wait(600);
        check('unlocked: on again', [part()._toggle.checked, flags()], [true, [12]]);
        const chosen = () => part()._items.filter(([, item]) => item._ornament === 2).map(([minutes]) => minutes);
        part().keep(30);
        check('what was chosen has a mark', chosen(), [30]);
        Main.screenShield.lock(false);
        await t.wait(1200);
        Main.screenShield.deactivate(false);
        await t.until(() => part());
        await t.wait(300);
        check('after unlocking too', chosen(), [30]);
        part().keep(null);

        s.set_boolean('when-fullscreen', true);
        await t.open('One', 'film');
        t.window('film').make_fullscreen();
        await t.wait(600);
        check('for a full-screen app', [part()._toggle.checked, flags()], [false, [12]]);
        await t.closeAll();
        await t.wait(300);
        check('and no longer', flags(), []);

        part().keep(Infinity);
        await t.wait(200);
        main.reset('parts-off');
        await t.wait(300);
        check('switched off: let go, and no switch left', [flags(), part() === undefined, inQuickSettings()], [[], true, false]);
        main.set_strv('parts-off', ['system-monitor', 'desktop-icons']);
        await t.wait(300);
        check('switched on again: it is off', [part()._toggle.checked, flags()], [false, []]);
    } finally {
        main.reset('parts-off');
        s.settings_schema.list_keys().forEach(k => s.reset(k));
        Gio.bus_unown_name(name);
        Gio.DBus.session.unregister_object(object);
    }
});
