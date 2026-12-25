// SPDX-License-Identifier: GPL-2.0-or-later
// Deep restore & lifecycle check (10+ on/off cycles, lock/unlock, signals,
// timers, keyboard shortcuts, user GNOME settings, edge/hide/peek disable states,
// plus built-in mutation self-checks proving assertions catch broken restoration).
t.checks(async check => {
    const {GLib, Meta, St} = {GLib: imports.gi.GLib, Meta: imports.gi.Meta, St: imports.gi.St};
    const uuid = 'actionbar@djshiye.github.io';
    const {layoutManager: lm, panel, overview, extensionManager, uiGroup} = Main;
    const controls = overview._overview._controls;
    const Workspace = (await import('resource:///org/gnome/shell/ui/workspace.js')).Workspace;

    global.settings.set_strv('favorite-apps', ['org.test.One.desktop', 'org.test.Two.desktop']);
    await t.closeAll();
    await t.move(500, 300);

    const turn = async on => {
        extensionManager[on ? 'enableExtension' : 'disableExtension'](uuid);
        await t.until(() => {
            const st = extensionManager.lookup(uuid)?.state;
            return on ? (st === 1 && Boolean(global.actionBar)) : st !== 1;
        }, 5000);
        await t.wait(450);
    };

    // Start from disabled to capture pristine GNOME Shell baseline.
    if (extensionManager.lookup(uuid)?.state === 1)
        await turn(false);
    Main.overview.hide();
    await t.until(() => !overview.visible, 3000);
    await t.wait(250);

    const settingsSchema = extensionManager.lookup(uuid).dir.get_child('schemas');
    const schemaSrc = imports.gi.Gio.SettingsSchemaSource.new_from_directory(
        settingsSchema.get_path(), imports.gi.Gio.SettingsSchemaSource.get_default(), false);
    const abSettings = new imports.gi.Gio.Settings({
        settings_schema: schemaSrc.lookup('org.gnome.shell.extensions.actionbar', false),
    });
    const setKey = (k, v) => {
        const type = abSettings.settings_schema.get_key(k).get_value_type().dup_string();
        abSettings.set_value(k, new GLib.Variant(type, v));
    };

    const name = a => a?.name ?? a?.style_class?.split(' ')[0] ?? a?.constructor?.name ?? 'null';
    const own = (o, ...keys) => keys.filter(k => Object.hasOwn(o, k));
    const boxes = () => Object.fromEntries(['_leftBox', '_centerBox', '_rightBox'].map(b => [b, [
        panel[b].get_children().map(c => [name(c), name(c.get_first_child() ?? c), c.visible]),
        panel[b].orientation, panel[b].visible, panel[b].style_class,
    ]]));
    const functions = [
        [Object.getPrototypeOf(lm), '_updateBoxes'],
        [Object.getPrototypeOf(lm), '_updatePanelBarrier'],
        [Object.getPrototypeOf(panel), 'vfunc_allocate'],
        [Object.getPrototypeOf(panel.statusArea.dateMenu.menu), 'open'],
        [Object.getPrototypeOf(panel.statusArea.dateMenu.menu), 'close'],
        [Workspace.prototype, '_isOverviewWindow'],
    ];
    const origFn = new Map(functions.map(([o, k]) => [k, o[k]]));

    const snapshot = () => {
        controls.dash._redisplay();
        const pbTracked = lm._trackedActors.find(x => x.actor === lm.panelBox);
        const dm = panel.statusArea.dateMenu;
        const qs = panel.statusArea.quickSettings;
        const gnomeSwitchKeys = Array.from({length: 9}, (_, i) => Main.wm._allowedKeybindings[`switch-to-application-${i + 1}`]);
        const gnomeNewWinKeys = Array.from({length: 9}, (_, i) => Main.wm._allowedKeybindings[`open-new-window-application-${i + 1}`]);
        const abBindings = Object.entries(Main.wm._allowedKeybindings)
            .filter(([k, mode]) => mode !== 0 && (k.startsWith('app-') || k === 'intellihide-key-toggle' || k === 'shortcut'))
            .map(([k]) => k);
        return {
            panelBox: t.box(lm.panelBox),
            panelRect: t.box(panel),
            panelStyle: [panel.style, panel.style_class],
            panelMargins: [panel.margin_left, panel.margin_top, panel.margin_right, panel.margin_bottom],
            panelBoxProps: [lm.panelBox.style, lm.panelBox.visible, lm.panelBox.has_clip,
                lm.panelBox.translation_x, lm.panelBox.translation_y, lm.panelBox.opacity],
            panelBoxTracked: pbTracked ? [pbTracked.affectsStruts, pbTracked.trackFullscreen] : null,
            panelClickGesture: panel._clickGesture
                ? [panel._clickGesture.get_enabled(), panel._clickGesture.get_required_button()] : null,
            menuManagerOwnChange: Object.hasOwn(panel.menuManager, '_changeMenu'),
            panelChildren: panel.get_children().map(name),
            boxes: boxes(),
            statusArea: Object.entries(panel.statusArea).map(([k, v]) => [k, v.container.visible, name(v.container.get_parent())]),
            clockDisplayVis: dm?._clockDisplay?.visible ?? null,
            clockVerticalClass: dm?._clockDisplay?.get_parent()?.has_style_class_name('actionbar-vertical') ?? false,
            dateMenuArrow: dm?.menu?._boxPointer?._userArrowSide ?? null,
            dateMenuSourceIsReal: dm?.menu?.sourceActor === dm,
            qsArrow: qs?.menu?._boxPointer?._userArrowSide ?? null,
            qsSourceIsReal: qs?.menu?.sourceActor === qs,
            workAreas: lm.monitors.map((_, i) => {
                const a = lm.getWorkAreaForMonitor(i);
                return [a.x, a.y, a.width, a.height];
            }),
            dash: [controls.dash._box.get_n_children(), controls.dash.visible, controls.dash.height,
                own(controls.dash, '_queueRedisplay', '_adjustIconSize')],
            controlsStyle: controls.style,
            hotCorners: lm.hotCorners.map(c => c && [c._x, c._y, own(c, 'setBarrierSize', 'actionbar')]),
            overviewActions: lm.overviewGroup.get_actions?.().length ?? null,
            uiGroupNames: uiGroup.get_children().map(name).filter(n => n !== 'cursor' && !n.includes('notification')).sort(),
            trackedCount: lm._trackedActors.length,
            strutsCount: lm._trackedActors.filter(x => x.affectsStruts).length,
            windowGroupOverlays: global.window_group.get_children().filter(c =>
                !(c.meta_window || c instanceof Meta.BackgroundGroup)).length,
            patchedOwn: [own(panel, 'vfunc_allocate'), own(lm, '_updateBoxes', '_updatePanelBarrier')],
            protoRestored: functions.map(([o, k]) => o[k] === origFn.get(k)),
            gnomeSwitchKeys,
            gnomeNewWinKeys,
            abBindings,
            // Ubuntu's GNOME has this setting, Fedora's doesn't.
            startInOverviewUser: global.settings.settings_schema.has_key('start-in-overview')
                ? (global.settings.get_user_value('start-in-overview')?.print(true) ?? null) : 'NO_KEY',
            startInOverviewBool: global.settings.settings_schema.has_key('start-in-overview')
                ? global.settings.get_boolean('start-in-overview') : 'NO_KEY',
            favorites: global.settings.get_strv('favorite-apps'),
            globals: ['actionBar', 'dashToPanel'].filter(k => Boolean(global[k])),
        };
    };

    const compareBaseline = (label, base, cur) => {
        const diffs = [];
        for (const key of Object.keys(base)) {
            if (JSON.stringify(base[key]) !== JSON.stringify(cur[key]))
                diffs.push(`${key}: got ${JSON.stringify(cur[key])}, want ${JSON.stringify(base[key])}`);
        }
        return diffs;
    };

    const baseline = snapshot();

    // ---- Mutation self-check: prove compareBaseline fails on broken restoration ----
    const brokenPanel = {...baseline, panelBox: [0, 1032, 1920, 48]};
    const brokenKeys = {...baseline, abBindings: ['app-hotkey-1']};
    const brokenSettings = {...baseline, favorites: ['org.test.Three.desktop']};
    check('mutation check: baseline comparator catches misplaced panel, leftover keybinding, and changed GNOME setting',
        compareBaseline('m1', baseline, brokenPanel).length === 1 &&
        compareBaseline('m2', baseline, brokenKeys).length === 1 &&
        compareBaseline('m3', baseline, brokenSettings).length === 1);

    // ---- Instrument GLib timers, Meta.Laters, and PopupMenu destroy signal handlers ----
    const activeTimeouts = new Map();     // id -> who asked for it
    const origTimeoutAdd = GLib.timeout_add;
    const origSourceRemove = GLib.source_remove;
    GLib.timeout_add = function (prio, ms, cb) {
        let id = 0;
        id = origTimeoutAdd.call(GLib, prio, ms, () => {
            const ret = cb();
            if (!ret)
                activeTimeouts.delete(id);
            return ret;
        });
        activeTimeouts.set(id, new Error().stack);
        return id;
    };
    GLib.source_remove = function (id) {
        activeTimeouts.delete(id);
        return origSourceRemove.call(GLib, id);
    };

    const laters = global.compositor.get_laters();
    const activeLaters = new Set();
    const origLaterAdd = laters.add.bind(laters);
    const origLaterRemove = laters.remove.bind(laters);
    laters.add = function (type, cb) {
        let id = 0;
        id = origLaterAdd(type, () => {
            const ret = cb();
            if (!ret)
                activeLaters.delete(id);
            return ret;
        });
        activeLaters.add(id);
        return id;
    };
    laters.remove = function (id) {
        activeLaters.delete(id);
        return origLaterRemove(id);
    };

    const trackMenuDestroy = menu => {
        const ids = new Set();
        const origC = menu.connect;
        const origD = menu.disconnect;
        menu.connect = function (sig, cb) {
            const id = origC.call(this, sig, cb);
            if (sig === 'destroy')
                ids.add(id);
            return id;
        };
        menu.disconnect = function (id) {
            ids.delete(id);
            return origD.call(this, id);
        };
        return {
            leaked: () => ids.size,
            restore: () => {
                menu.connect = origC;
                menu.disconnect = origD;
            },
        };
    };
    const dmTrack = trackMenuDestroy(panel.statusArea.dateMenu.menu);
    const qsTrack = trackMenuDestroy(panel.statusArea.quickSettings.menu);

    try {
        // ---- 10 full enable -> use -> disable cycles ----
        const cycleDiffs = [];
        for (let i = 1; i <= 10; i++) {
            await turn(true);
            // Exercise menus, edges, styles, click-only, and right-click OwnMenu during cycles
            panel.statusArea.dateMenu.menu.open(false);
            await t.wait(80);
            panel.statusArea.dateMenu.menu.close(false);
            panel.statusArea.quickSettings.menu.open(false);
            await t.wait(80);
            panel.statusArea.quickSettings.menu.close(false);
            if (i === 2) {
                setKey('panel-position', 'LEFT');
                setKey('stockgs-panelbtn-click-only', true);
                setKey('overview-click-to-exit', true);
                setKey('trans-use-custom-bg', true);
                setKey('tray-padding', 10);
                await t.wait(300);
            }
            if (i === 3) {
                // Disable while barMenu 400ms OwnMenu destroy timer is still pending
                const [bx, by, bw, bh] = t.box(t.view(0).panel);
                await t.move(bx + bw / 2, by + bh / 2);
                await t.press(3);
                await t.wait(120);
                await t.keys('Escape');
                await t.wait(60);
            }
            if (i === 4) {
                // Disable while intellihide is actively hidden (translation != 0, clipped)
                setKey('panel-position', 'BOTTOM');
                setKey('intellihide', true);
                setKey('intellihide-animation-time', 0);
                setKey('intellihide-close-delay', 0);
                setKey('intellihide-enable-start-delay', 0);
                await t.move(500, 300);
                await t.until(() => Math.round(lm.panelBox.translation_y) >= 40, 3000);
            }
            await turn(false);
            if (i === 4) {
                for (const k of ['panel-position', 'stockgs-panelbtn-click-only', 'overview-click-to-exit',
                    'trans-use-custom-bg', 'tray-padding', 'intellihide', 'intellihide-animation-time',
                    'intellihide-close-delay', 'intellihide-enable-start-delay'])
                    abSettings.reset(k);
            }
            const diffs = compareBaseline(`cycle-${i}`, baseline, snapshot());
            if (diffs.length)
                cycleDiffs.push({cycle: i, diffs});
        }
        check('10 full enable/use/disable cycles restore exact GNOME baseline every cycle', cycleDiffs, []);

        // ---- Lock/unlock 3 times, then disable and verify baseline ----
        await turn(true);
        for (let i = 0; i < 3; i++) {
            Main.sessionMode.pushMode('unlock-dialog');
            await t.wait(350);
            Main.sessionMode.popMode('unlock-dialog');
            await t.wait(350);
        }
        check('bar survives 3 lock/unlock transitions with panels on all monitors',
            [extensionManager.lookup(uuid).state, global.actionBar?.panels.length],
            [1, lm.monitors.length]);
        await turn(false);
        check('baseline exact after 3 lock/unlock cycles and disable',
            compareBaseline('after-lock', baseline, snapshot()), []);

        // ---- Disable while previews + peek + show-showdesktop-hover faded window are active ----
        await turn(true);
        await t.open('One', 'r1', 'r2');
        await t.open('Two', 'r3');
        setKey('enter-peek-mode-timeout', 40);
        setKey('show-showdesktop-hover', true);
        setKey('show-showdesktop-delay', 40);
        setKey('show-showdesktop-time', 40);
        await t.over(t.app('One'));
        await t.until(() => t.bar.previews.popup.visible, 1500);
        await t.wait(300);
        await t.over(t.bar.previews.popup.list.get_children()[0]);
        check('precondition: a window is being peeked at', await t.until(() => uiGroup.get_children().some(c => c.name === 'actionbar-peek'), 1500));
        await turn(false);
        const peekLeft = uiGroup.get_children().some(c => c.name === 'actionbar-peek');
        const previewsLeft = uiGroup.get_children().some(c => c.name === 'actionbarPreviews');
        check('disable while previews+peek open removes peek sheet and previews popup',
            [peekLeft, previewsLeft], [false, false]);

        // Check window icon_geometry left behind after disable!
        const winR1 = t.window('r1');
        const [hasGeom, geomRect] = winR1.get_icon_geometry();
        const mon0 = lm.monitors[0];
        const staleBottomGeom = hasGeom && geomRect.y > mon0.height / 2;
        check('open window icon_geometry does not remain pointing at vanished bottom bar after disable',
            staleBottomGeom, false);

        // Verify GNOME's own Super+1 shortcut actually switches apps after disable!
        t.window('r3').activate(global.get_current_time());
        await t.wait(250);
        check('precondition before Super+1: Two (r3) is focused', t.focus(), 'r3');
        await t.keys('Super_L', '1');
        await t.wait(350);
        check('GNOME Super+1 actually activates first favorite (One) after ActionBar is disabled',
            ['r1', 'r2'].includes(t.focus()), true);

        // Disable while show-showdesktop-hover faded windows to opacity 0
        await turn(true);
        await t.over(t.view(0).desktopButton);
        await t.wait(250);
        const winActor = global.get_window_actors().find(a => a.meta_window === winR1);
        const fadedOp = winActor?.opacity;
        await turn(false);
        await t.wait(150);
        check('disable while Show Desktop hover-peek faded windows restores full window opacity',
            [fadedOp, winActor?.opacity], [0, 255]);
        for (const k of ['enter-peek-mode-timeout', 'show-showdesktop-hover', 'show-showdesktop-delay', 'show-showdesktop-time'])
            abSettings.reset(k);
        await t.closeAll();

        // ---- User's own GNOME setting: start-in-overview=false must NOT be reset to true ----
        if (global.settings.settings_schema.has_key('start-in-overview')) {
            global.settings.set_boolean('start-in-overview', false);
            await turn(true);
            await turn(false);
            check('user choice start-in-overview=false is preserved after enable/disable',
                global.settings.get_boolean('start-in-overview'), false);
            global.settings.reset('start-in-overview');
        }

        // ---- Leftover timers & laters ----
        await t.wait(200);
        // GNOME has timers of its own running.
        check('zero leftover GLib timers after disable', [...activeTimeouts.values()].filter(who => who.includes(uuid)), []);
        check('zero leftover Meta.Laters after disable', activeLaters.size, 0);

        // ---- Leftover PopupMenu destroy signal handlers ----
        check('zero leaked destroy signal handlers on dateMenu.menu after 10 cycles',
            dmTrack.leaked(), 0);
        check('zero leaked destroy signal handlers on quickSettings.menu after 10 cycles',
            qsTrack.leaked(), 0);
    } finally {
        GLib.timeout_add = origTimeoutAdd;
        GLib.source_remove = origSourceRemove;
        laters.add = origLaterAdd;
        laters.remove = origLaterRemove;
        dmTrack.restore();
        qsTrack.restore();
        await t.closeAll();
        global.settings.reset('favorite-apps');
        await turn(true);
    }
});
