// SPDX-License-Identifier: GPL-2.0-or-later
// Real Elite Dash to Panel settings dump verified ON SCREEN + features missed by
// tests/desktop/checks/ (ungrouped titles, Show Desktop click & hover peek, Show Apps &
// Escape override, overview click-to-exit, Unity LauncherEntry badges/progress, dynamic
// background opacity, one-time import idempotency, and hotkey-prefix-text=SuperAlt).
t.checks(async check => {
    const {Gio, GLib} = {Gio: imports.gi.Gio, GLib: imports.gi.GLib};
    const uuid = 'actionbar@djshiye.github.io';
    const {layoutManager: lm, panel, overview, extensionManager} = Main;

    const turn = async on => {
        extensionManager[on ? 'enableExtension' : 'disableExtension'](uuid);
        await t.until(() => {
            const st = extensionManager.lookup(uuid)?.state;
            return on ? (st === 1 && Boolean(global.actionBar)) : st !== 1;
        }, 5000);
        await t.wait(450);
    };

    const m0 = lm.monitors[0];
    const wa = i => (({x, y, width, height}) => [x, y, width, height])(lm.getWorkAreaForMonitor(i));

    global.settings.set_strv('favorite-apps', ['org.test.One.desktop', 'org.test.Two.desktop']);
    await t.closeAll();
    await t.move(500, 300);

    // ---- PART A: Verify Elite defaults.ini import ON SCREEN ----
    // As on a PC where Elite had set up Dash to Panel, and ActionBar starts for the first time.
    await turn(false);
    await t.run('sh', '-c', 'dconf reset -f /org/gnome/shell/extensions/actionbar/ && ' +
        'dconf load /org/gnome/shell/extensions/dash-to-panel/ < /src/tests/bar/fixtures/elite-dash-to-panel.ini');
    await turn(true);
    const importedList = t.bar.options.settings.get_strv('imported');
    const isEliteLoaded = t.bar.options.get('panel-size') === 44 &&
        t.bar.options.get('trans-bg-color') === '#1e2025';
    check('extension.js recorded bar in imported list', importedList.includes('bar'), true);

    check('Elite’s settings came over', isEliteLoaded);
    if (isEliteLoaded) {
        check('Elite on-screen: bar height is 44px on screen 0',
            t.box(t.view(0).panelBox), [m0.x, m0.y + m0.height - 44, m0.width, 44]);
        check('Elite on-screen: work area reflects 44px bar',
            wa(0), [m0.x, m0.y, m0.width, m0.height - 44]);
        check('Elite on-screen: showAppsButton and activitiesButton are hidden',
            [t.view(0).showApps.visible, panel.statusArea.activities.container.visible], [false, false]);
        check('Elite on-screen: desktopButton is 8px wide',
            t.box(t.view(0).desktopButton)[2], 8);
        const bg = panel.get_children().find(c => c.name === 'actionbar-background');
        check('Elite on-screen: custom #actionbar-background renders #1e2025 at opacity 0.121',
            Boolean(bg && bg.visible && bg.style?.includes('rgba(30,32,37,0.121)')), true);

        // taskbar-locked=true: dragging a pinned app must NOT reorder favorites
        const favBefore = global.settings.get_strv('favorite-apps');
        const [x0, y0] = t.center(t.app('One'));
        await t.drag(t.app('Two'), [x0 - 14, y0]);
        check('Elite on-screen: taskbar-locked prevents dragging pinned apps',
            global.settings.get_strv('favorite-apps'), favBefore);

        // scroll-panel-action='NOTHING': scrolling over empty bar does NOT switch workspace
        const wsBefore = global.workspace_manager.get_active_workspace_index();
        const [bx, by, bw, bh] = t.box(t.view(0).panel);
        await t.move(bx + Math.round(bw / 2), by + Math.round(bh / 2));
        await t.scroll(1);
        await t.wait(250);
        check('Elite on-screen: scroll-panel-action=NOTHING does not change workspace',
            global.workspace_manager.get_active_workspace_index(), wsBefore);

        if (lm.monitors.length >= 2) {
            const m1 = lm.monitors[1];
            check('Elite on-screen: screen 1 bar is 44px and shows 0 favorites (show-favorites-all-monitors=false)',
                [t.box(t.view(1).panelBox)[3], global.actionBar.panels[1].buttons.length], [44, 0]);
            check('Elite on-screen: screen 1 work area reflects 44px bar',
                wa(1), [m1.x, m1.y, m1.width, m1.height - 44]);
        }

        // One-time import idempotency: changing a setting, disabling & re-enabling does NOT re-import over it
        t.set('showdesktop-button-width', 20);
        await t.wait(250);
        await turn(false);
        await turn(true);
        check('one-time import: re-enabling ActionBar keeps user change (20px desktopButton) instead of re-importing Elite (8px)',
            [t.bar.options.get('showdesktop-button-width'), t.box(t.view(0).desktopButton)[2]], [20, 20]);

        // Reset all bar keys except internal 'imported' so Part B tests clean defaults
        const internal = new Set(['parts-off', 'parts-waiting', 'imported', 'replaced-extensions', 'changed-start-in-overview']);
        for (const k of t.bar.options.settings.settings_schema.list_keys()) {
            if (!internal.has(k))
                t.reset(k);
        }
        await t.wait(450);
    }

    // ---- PART B: Features missed by tests/desktop/checks/ ----

    // 1. Ungrouped windows (show-window-titles) show visible window titles & live title updates
    await t.open('One', 'FirstDoc', 'SecondDoc');
    t.set('show-window-titles', true);
    await t.wait(400);
    const oneBtns = global.actionBar.panels[0].buttons.filter(b => b.app.get_id() === 'org.test.One.desktop');
    const titleTexts = oneBtns.map(b => b._title?.visible ? b._title.text : null).sort();
    check('show-window-titles shows one button per window with visible window titles',
        [oneBtns.length, titleTexts], [2, ['FirstDoc', 'SecondDoc']]);

    t.set('group-apps-use-launchers', true);
    await t.wait(350);
    const withLauncher = global.actionBar.panels[0].buttons.filter(b => b.app.get_id() === 'org.test.One.desktop');
    check('group-apps-use-launchers=true keeps a launcher button plus 2 window buttons',
        [withLauncher.length, withLauncher.filter(b => b.launcher).length], [3, 1]);
    t.reset('group-apps-use-launchers');
    t.reset('show-window-titles');
    await t.wait(350);

    // 2. DesktopButton: click minimizes all windows, second click restores them
    await t.click(t.view(0).desktopButton);
    await t.wait(350);
    check('Show Desktop click minimizes all visible windows',
        t.windows().every(w => w.min), true);
    await t.click(t.view(0).desktopButton);
    await t.wait(350);
    check('second Show Desktop click restores all previously minimized windows',
        t.windows().every(w => !w.min), true);

    // DesktopButton hover peek fades windows to 0 and restores on pointer leave
    await t.move(500, 300);
    await t.wait(150);
    t.set('show-showdesktop-hover', true);
    t.set('show-showdesktop-delay', 40);
    t.set('show-showdesktop-time', 40);
    await t.over(t.view(0).desktopButton);
    await t.wait(220);
    const a1 = global.get_window_actors().find(a => a.meta_window.title === 'FirstDoc');
    check('show-showdesktop-hover fades visible window to opacity 0', a1?.opacity, 0);
    await t.move(500, 300);
    await t.wait(220);
    check('leaving Show Desktop button restores window opacity to 255', a1?.opacity, 255);
    t.reset('show-showdesktop-hover');
    t.reset('show-showdesktop-delay');
    t.reset('show-showdesktop-time');

    // 3. ShowApps button opens app grid; Escape returns straight to desktop when override is on
    t.set('show-apps-override-escape', true);
    await t.click(t.view(0).showApps);
    await t.until(() => overview.visible && overview.dash.showAppsButton.checked, 3000);
    await t.wait(250);
    check('Show Apps click opens app grid', [overview.visible, overview.dash.showAppsButton.checked], [true, true]);
    await t.keys('Escape');
    await t.until(() => !overview.visible, 3000);
    check('show-apps-override-escape: single Escape from app grid closes overview completely',
        overview.visible, false);

    // 4. overview-click-to-exit closes overview when clicking empty space
    t.set('overview-click-to-exit', true);
    overview.show();
    await t.until(() => overview.visible && !overview.animationInProgress, 3000);
    await t.wait(250);
    await t.move(30, Math.round(m0.height / 2));
    await t.press(1);
    await t.until(() => !overview.visible, 3000);
    check('overview-click-to-exit closes overview on empty-space click', overview.visible, false);
    t.reset('overview-click-to-exit');

    // 5. Unity LauncherEntry D-Bus badge count & progress bar rendered visibly on icon
    const conn = Gio.DBus.session;
    const emitBadge = props => {
        const dict = {};
        for (const [k, [sig, val]] of Object.entries(props))
            dict[k] = new GLib.Variant(sig, val);
        conn.emit_signal(null, '/com/test/launcher', 'com.canonical.Unity.LauncherEntry', 'Update',
            new GLib.Variant('(sa{sv})', ['application://org.test.One.desktop', dict]));
    };
    emitBadge({
        count: ['x', 5], 'count-visible': ['b', true],
        progress: ['d', 0.6], 'progress-visible': ['b', true],
    });
    await t.until(() => Boolean(t.app('One')._badge && t.app('One')._progress), 2000);
    check('Unity LauncherEntry Update displays visible count badge ("5") and progress bar (0.6)',
        [t.app('One')._badge?.text, t.app('One')._badge?.visible, t.app('One')._progress?.fraction],
        ['5', true, 0.6]);
    emitBadge({count: ['x', 150], 'count-visible': ['b', true]});
    await t.until(() => t.app('One')._badge?.text === '99+', 2000);
    check('Unity LauncherEntry caps badge text above 99 to "99+"', t.app('One')._badge?.text, '99+');
    emitBadge({'count-visible': ['b', false], 'progress-visible': ['b', false]});
    await t.until(() => !t.app('One')._badge && !t.app('One')._progress, 2000);
    check('Unity LauncherEntry clears badge and progress bar when hidden',
        [Boolean(t.app('One')._badge), Boolean(t.app('One')._progress)], [false, false]);

    // 6. Dynamic background opacity reacts when a window moves close to the bar
    t.set('trans-use-custom-bg', true);
    t.set('trans-bg-color', '#102030');
    t.set('trans-use-custom-opacity', true);
    t.set('trans-panel-opacity', 0.2);
    t.set('trans-use-dynamic-opacity', true);
    t.set('trans-dynamic-anim-target', 0.9);
    t.set('trans-dynamic-anim-time', 0);
    t.set('trans-dynamic-distance', 20);
    t.window('FirstDoc').move_resize_frame(true, 100, 100, 300, 200);
    t.window('SecondDoc').move_resize_frame(true, 450, 100, 300, 200);
    await t.wait(350);
    const farStyle = panel.get_children().find(c => c.name === 'actionbar-background')?.style ?? '';
    t.window('FirstDoc').move_resize_frame(true, 100, m0.height - 260, 300, 210);
    await t.wait(350);
    const nearStyle = panel.get_children().find(c => c.name === 'actionbar-background')?.style ?? '';
    check('dynamic opacity changes #actionbar-background from 0.2 (far) to 0.9 (near)',
        [farStyle.includes('rgba(16,32,48,0.2)'), nearStyle.includes('rgba(16,32,48,0.9)')],
        [true, true]);
    for (const k of ['trans-use-custom-bg', 'trans-bg-color', 'trans-use-custom-opacity',
        'trans-panel-opacity', 'trans-use-dynamic-opacity', 'trans-dynamic-anim-target',
        'trans-dynamic-anim-time', 'trans-dynamic-distance'])
        t.reset(k);
    await t.wait(250);

    // 7. hotkey-prefix-text='SuperAlt' should bind Super+Alt+1 instead of Super+1
    await t.closeAll();
    await t.open('One', 'hk1');
    await t.open('Two', 'hk2');
    t.window('hk2').activate(global.get_current_time());
    await t.wait(250);
    t.set('hot-keys', true);
    t.set('hotkey-prefix-text', 'SuperAlt');
    await t.wait(350);
    await t.keys('Super_L', 'Alt_L', '1');
    await t.wait(300);
    const afterSuperAlt1 = t.focus();
    check('hotkey-prefix-text=SuperAlt activates app 1 on Super+Alt+1',
        afterSuperAlt1, 'hk1');
    t.reset('hotkey-prefix-text');
    await t.wait(150);
    t.window('hk2').activate(global.get_current_time());
    await t.wait(150);
    await t.keys('Super_L', '1');
    check('and Super alone again after going back', await t.until(() => t.focus() === 'hk1', 1500));
    await t.closeAll();
    global.settings.reset('favorite-apps');
    await t.run('dconf', 'reset', '-f', '/org/gnome/shell/extensions/dash-to-panel/');
});
