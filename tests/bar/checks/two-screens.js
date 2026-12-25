// SPDX-License-Identifier: GPL-2.0-or-later
// Two screens (e.g. 1920x1080 + 1280x720) — placement, work areas,
// monitor isolation, mirrored clock/system menus, secondary previews, secondary-only
// intellihide, primary-monitor switching, keep-top-panel, mixed orientations, and restore.
t.checks(async check => {
    const uuid = 'actionbar@djshiye.github.io';
    const {layoutManager: lm, panel, extensionManager} = Main;
    check('precondition: at least 2 monitors are active', lm.monitors.length >= 2, true);
    if (lm.monitors.length < 2)
        return;

    const turn = async on => {
        extensionManager[on ? 'enableExtension' : 'disableExtension'](uuid);
        await t.until(() => {
            const st = extensionManager.lookup(uuid)?.state;
            return on ? (st === 1 && Boolean(global.actionBar)) : st !== 1;
        }, 5000);
        await t.wait(450);
    };

    const m0 = lm.monitors[0], m1 = lm.monitors[1];
    const wa = i => (({x, y, width, height}) => [x, y, width, height])(lm.getWorkAreaForMonitor(i));
    const insideMon = ([x, y, w, h], m) =>
        x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height && w > 0 && h > 0;
    const apart = ([ax, ay, aw, ah], [bx, by, bw, bh]) =>
        ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay;

    // Mutation self-check for geometry helpers
    check('mutation check: insideMon and apart detect off-screen and overlapping boxes',
        !insideMon([m1.x + m1.width - 10, m1.y, 100, 50], m1) &&
        !apart([0, 0, 100, 48], [0, 0, 100, 32]));

    await t.closeAll();
    if (extensionManager.lookup(uuid)?.state !== 1)
        await turn(true);

    // ---- 1. Both screens have bars at bottom and both reserve work areas ----
    check('two panels exist (one per screen)', global.actionBar.panels.length, 2);
    const pb0 = t.box(t.view(0).panelBox);
    const pb1 = t.box(t.view(1).panelBox);
    check('screen 0 bar at bottom', pb0, [m0.x, m0.y + m0.height - 48, m0.width, 48]);
    check('screen 1 bar at bottom', pb1, [m1.x, m1.y + m1.height - 48, m1.width, 48]);
    check('screen 0 work area leaves room for bar', wa(0), [m0.x, m0.y, m0.width, m0.height - 48]);
    check('screen 1 work area leaves room for bar', wa(1), [m1.x, m1.y, m1.width, m1.height - 48]);

    // ---- 2. multi-monitors=false removes bar on screen 1 and frees its work area ----
    t.set('multi-monitors', false);
    await t.wait(500);
    check('multi-monitors=false: only 1 bar exists', global.actionBar.panels.length, 1);
    check('multi-monitors=false: screen 1 gets full work area back', wa(1), [m1.x, m1.y, m1.width, m1.height]);
    t.reset('multi-monitors');
    await t.wait(500);
    check('multi-monitors=true: both bars back', global.actionBar.panels.length, 2);

    // ---- 3. isolate-monitors + show-favorites-all-monitors=false ----
    t.set('isolate-monitors', true);
    t.set('show-favorites-all-monitors', false);
    await t.wait(400);
    check('show-favorites-all-monitors=false: screen 1 starts with 0 buttons',
        global.actionBar.panels[1].buttons.length, 0);
    await t.open('Three', 'm2win');
    const win = t.window('m2win');
    win.move_to_monitor(1);
    await t.until(() => win.get_monitor() === 1, 3000);
    await t.wait(400);
    check('isolate-monitors: window on screen 1 shows on screen 1 bar only',
        [Boolean(t.app('Three', 0)), Boolean(t.app('Three', 1))], [false, true]);
    win.move_to_monitor(0);
    await t.until(() => win.get_monitor() === 0, 3000);
    await t.wait(400);
    check('isolate-monitors: moving window to screen 0 moves button to screen 0 bar only',
        [Boolean(t.app('Three', 0)), Boolean(t.app('Three', 1))], [true, false]);

    // ---- 4. Previews on screen 1 open inside screen 1 above screen 1's bar ----
    win.move_to_monitor(1);
    await t.until(() => win.get_monitor() === 1 && Boolean(t.app('Three', 1)), 3000);
    await t.wait(250);
    await t.move(m1.x + 200, m1.y + 200);
    await t.over(t.app('Three', 1));
    await t.until(() => t.bar.previews.popup.visible, 2000);
    await t.wait(300);
    const pop1 = t.box(t.bar.previews.popup);
    check('screen 1 preview popup opens inside screen 1 and apart from screen 1 bar',
        [insideMon(pop1, m1), apart(pop1, pb1)], [true, true]);
    await t.move(m1.x + 200, m1.y + 200);
    await t.until(() => !t.bar.previews.popup.visible, 2500);
    await t.closeAll();
    t.reset('isolate-monitors');
    t.reset('show-favorites-all-monitors');
    await t.wait(300);

    // ---- 5. Mirrored clock & quickSettings menus on screen 1 ----
    for (const [label, role] of [['clock', 'dateMenu'], ['quickSettings', 'quickSettings']]) {
        const mirror = global.actionBar.panels[1].statusArea[role];
        await t.click(mirror);
        await t.wait(400);
        const realMenu = panel.statusArea[role].menu;
        const mbox = t.box(realMenu._boxPointer ?? realMenu.actor);
        check(`screen 1 mirrored ${label} opens real menu on screen 1 apart from bar`,
            [realMenu.isOpen, insideMon(mbox, m1), apart(mbox, pb1)], [true, true, true]);
        realMenu.close({animate: false});
        await t.wait(250);
    }

    // ---- 6. Disable while mirrored clock menu is open on screen 1 ----
    await t.click(global.actionBar.panels[1].statusArea.dateMenu);
    await t.wait(350);
    await turn(false);
    check('disable while screen 1 mirrored clock open closes menu, restores sourceActor and work areas',
        [panel.statusArea.dateMenu.menu.isOpen,
            panel.statusArea.dateMenu.menu.sourceActor === panel.statusArea.dateMenu,
            wa(0), wa(1)],
        [false, true, [m0.x, m0.y + 32, m0.width, m0.height - 32], [m1.x, m1.y, m1.width, m1.height]]);
    await turn(true);

    // ---- 7. intellihide-only-secondary hides screen 1 only ----
    await t.move(m0.x + 400, m0.y + 300);
    t.set('intellihide', true);
    t.set('intellihide-only-secondary', true);
    t.set('intellihide-animation-time', 0);
    t.set('intellihide-close-delay', 0);
    t.set('intellihide-enable-start-delay', 0);
    await t.until(() => Math.round(t.view(1).panelBox.translation_y) >= 40, 3000);
    check('intellihide-only-secondary: screen 0 stays shown with work area, screen 1 hides with full work area',
        [t.view(0).panelBox.translation_y === 0, wa(0)[3] === m0.height - 48,
            Math.round(t.view(1).panelBox.translation_y) >= 40, wa(1)[3] === m1.height],
        [true, true, true, true]);
    for (const k of ['intellihide', 'intellihide-only-secondary', 'intellihide-animation-time',
        'intellihide-close-delay', 'intellihide-enable-start-delay'])
        t.reset(k);
    await t.wait(400);

    // ---- 8. primary-monitor switched to screen 1 and cleanly restored on disable ----
    const id0 = t.view(0).screen.id;
    const id1 = t.view(1).screen.id;
    t.set('primary-monitor', id1);
    await t.wait(500);
    check('primary-monitor=screen1 moves Main.panelBox onto screen 1',
        t.box(lm.panelBox), [m1.x, m1.y + m1.height - 48, m1.width, 48]);
    await turn(false);
    check('disable after primary-monitor=screen1 restores Main.panelBox to top of screen 0',
        [t.box(lm.panelBox), wa(0), wa(1)],
        [[m0.x, m0.y, m0.width, 32], [m0.x, m0.y + 32, m0.width, m0.height - 32], [m1.x, m1.y, m1.width, m1.height]]);
    await turn(true);
    t.reset('primary-monitor');
    await t.wait(400);

    // ---- 9. stockgs-keep-top-panel live toggle & TOP overlap ----
    t.set('stockgs-keep-top-panel', true);
    await t.wait(600);
    const stockTopLive = t.box(lm.panelBox);
    const abBarLive = t.box(t.view(0).panelBox);
    check('toggling stockgs-keep-top-panel=true live returns GNOME top panel to top of screen 0',
        [stockTopLive, apart(stockTopLive, abBarLive)],
        [[m0.x, m0.y, m0.width, 32], true]);

    // Also test fresh enable with stockgs-keep-top-panel=true + panel-position=TOP
    await turn(false);
    await turn(true);
    t.set('panel-position', 'TOP');
    await t.wait(500);
    check('stockgs-keep-top-panel=true with panel-position=TOP does not overlap GNOME top panel',
        apart(t.box(lm.panelBox), t.box(t.view(0).panel)), true);
    check('and windows start below both', wa(0)[1], m0.y + 32 + 48);
    t.reset('panel-position');
    t.reset('stockgs-keep-top-panel');
    await t.wait(400);

    // ---- 10. Mixed per-screen orientations (screen 0 BOTTOM, screen 1 LEFT) ----
    t.set('panel-positions', JSON.stringify({[id0]: 'BOTTOM', [id1]: 'LEFT'}));
    await t.wait(500);
    const clockOn = i => t.box(t.view(i).panel.statusArea.dateMenu.get_first_child());
    const clockText = () => t.view(1).panel.statusArea.dateMenu.get_first_child().text;
    const [cx, , cw, ch] = clockOn(1), [sx, , sw] = t.box(t.view(1).panel);
    check('a bar at the side of screen 1 has a clock that stands and fits, though screen 0 has one that lies',
        [ch > cw, cx >= sx && cx + cw <= sx + sw, clockText()?.split('\n').length > 2], [true, true, true]);
    t.set('panel-positions', JSON.stringify({[id0]: 'LEFT', [id1]: 'BOTTOM'}));
    await t.wait(500);
    check('and the other way round', [clockOn(1)[2] > clockOn(1)[3], clockText()?.includes('\n')], [true, false]);
    t.reset('panel-positions');
    await t.wait(400);

    // Final clean disable verification on 2 screens
    await turn(false);
    check('final 2-screen disable restores both monitors cleanly',
        [t.box(lm.panelBox), wa(0), wa(1)],
        [[m0.x, m0.y, m0.width, 32], [m0.x, m0.y + 32, m0.width, m0.height - 32], [m1.x, m1.y, m1.width, m1.height]]);
    await turn(true);
});
