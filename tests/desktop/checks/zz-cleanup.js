// Turning ActionBar off leaves GNOME as it was. Last, because the bar is off and on again while it runs.
t.checks(async check => {
    const uuid = 'actionbar@djshiye.github.io';
    const {layoutManager: lm, panel, overview, extensionManager, uiGroup} = Main;
    const {settings} = t.bar.options;
    const controls = overview._overview._controls;
    await t.closeAll();
    await t.move(960, 300);
    await t.until(() => !overview.visible);

    const name = a => a.name ?? a.style_class?.split(' ')[0] ?? a.constructor.name;
    const boxes = () => Object.fromEntries(['_leftBox', '_centerBox', '_rightBox'].map(b => [b,
        [panel[b].get_children().map(c => [name(c), name(c.get_first_child() ?? c), c.visible]), panel[b].orientation, panel[b].visible, panel[b].style_class]]));
    const own = (o, ...keys) => keys.filter(k => Object.hasOwn(o, k));
    // What GNOME looks like: places, order, styles, replaced functions, settings.
    // GNOME fills its own row of apps some seconds after a change; here it does so now.
    const picture = () => controls.dash._redisplay() ?? ({
        panelBox: t.box(lm.panelBox), panel: t.box(panel), panelStyle: [panel.style, panel.style_class, panel.get_style_pseudo_class?.() ?? null],
        margins: [panel.margin_left, panel.margin_top, panel.margin_right, panel.margin_bottom],
        panelBoxStyle: [lm.panelBox.style, lm.panelBox.clip_to_allocation, lm.panelBox.has_clip, lm.panelBox.translation_x, lm.panelBox.translation_y, lm.panelBox.opacity],
        children: panel.get_children().map(name), boxes: boxes(),
        status: Object.entries(panel.statusArea).map(([k, v]) => [k, v.container.visible, name(v.container.get_parent())]),
        clock: [panel.statusArea.dateMenu.style, panel.statusArea.dateMenu.style_class],
        area: Object.values((({x, y, width, height}) => ({x, y, width, height}))(lm.getWorkAreaForMonitor(lm.primaryIndex))),
        dash: [controls.dash._box.get_n_children(), controls.dash.visible, controls.dash.height, own(controls.dash, '_queueRedisplay', '_adjustIconSize')],
        controls: [controls.style, controls.get_theme_node().get_margin(2)],
        corners: lm.hotCorners.map(c => c && [c._x, c._y, own(c, 'setBarrierSize', 'actionbar')]),
        ui: uiGroup.get_children().map(name).filter(n => n !== 'cursor' && !n.includes('notification')).sort(),
        tracked: lm._trackedActors.length, struts: lm._trackedActors.filter(x => x.affectsStruts).length,
        patched: [own(panel, 'vfunc_allocate', '_updatePanel'), own(lm, '_updateBoxes', '_updatePanelBarrier'), own(Main.wm, 'addKeybinding'),
            own(Main.wm._windowMenuManager, 'showWindowMenuForWindow')],
        quick: panel.statusArea.quickSettings.menu._grid.get_n_children(),
        functions: functions.map(([o, k]) => o[k] === originals.get(`${k}`)),
        keys: [Main.wm._allowedKeybindings['switch-to-application-1'], Main.wm._allowedKeybindings['restore-all-shortcut']], extra: Object.keys(Main.wm._allowedKeybindings).filter(k => k.startsWith('app-')).length,
        start: Object.fromEntries(global.settings.settings_schema.list_keys().filter(k => k.startsWith('start-')).map(k => [k, global.settings.get_user_value(k)?.print(true) ?? null])),
        globals: ['actionBar', 'dashToPanel'].filter(k => global[k]),
        actions: lm.overviewGroup.get_actions?.().length ?? null,
        overlay: global.window_group.get_children().filter(c => !(c.meta_window || c instanceof imports.gi.Meta.BackgroundGroup)).length,
    });
    const functions = [[Object.getPrototypeOf(lm), '_updateBoxes'], [Object.getPrototypeOf(lm), '_updatePanelBarrier'],
        [Object.getPrototypeOf(panel), 'vfunc_allocate'], [Object.getPrototypeOf(panel.statusArea.dateMenu.menu), 'open']];
    const originals = new Map();

    const turn = async on => {
        extensionManager[on ? 'enableExtension' : 'disableExtension'](uuid);
        await t.until(() => (extensionManager.lookup(uuid).state === 1) === on, 5000);
        await t.wait(700);
    };
    await turn(false);
    for (const [o, k] of functions)
        originals.set(k, o[k]);
    const before = picture();

    const same = async what => {
        await turn(false);
        const after = picture();
        for (const key of Object.keys(before))
            check(`${what}: ${key}`, after[key], before[key]);
    };
    await turn(true);
    await same('on and off');

    const set = (k, v) => settings.set_value(k, new imports.gi.GLib.Variant(settings.settings_schema.get_key(k).get_value_type().dup_string(), v));
    const tried = {'panel-position': 'LEFT', 'intellihide': true, 'panel-side-margins': 40, 'panel-top-bottom-margins': 8, 'trans-use-custom-bg': true,
        'overview-click-to-exit': true, 'hotkeys-overlay-combo': 'ALWAYS', 'stockgs-keep-dash': false, 'tray-padding': 12, 'show-window-titles': true};
    await turn(true);
    for (const [k, v] of Object.entries(tried))
        set(k, v);
    await t.wait(700);
    const memory = t.settingsOf('window-memory');
    memory.set_boolean('show-in-quick-settings', true);
    await t.open('One', 'a');
    await t.closeAll();
    await same('after many changes');
    memory.reset('show-in-quick-settings');
    memory.reset('saved-states');
    for (const k of Object.keys(tried))
        settings.reset(k);

    // The lock screen turns extensions off and on again.
    await turn(true);
    for (let i = 0; i < 3; i++) {
        Main.sessionMode.pushMode('unlock-dialog');
        await t.wait(400);
        Main.sessionMode.popMode('unlock-dialog');
        await t.wait(400);
    }
    check('back after the lock screen', [extensionManager.lookup(uuid).state, global.actionBar?.panels.length], [1, lm.monitors.length]);
    await same('after locking three times');
    await turn(true);
});
