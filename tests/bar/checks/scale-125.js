// SPDX-License-Identifier: GPL-2.0-or-later
// 125% fractional scaling (AB_SCALE=1.25) on screen(s) — verifies actual on-screen coordinates
// for all 4 edges, floating/auto-length bars, menus, previews, intellihide edge reveal,
// second screen (when present), and exact restoration on disable.
t.checks(async check => {
    const uuid = 'actionbar@djshiye.github.io';
    const {layoutManager: lm, panel, extensionManager} = Main;

    const turn = async on => {
        extensionManager[on ? 'enableExtension' : 'disableExtension'](uuid);
        await t.until(() => {
            const st = extensionManager.lookup(uuid)?.state;
            return on ? (st === 1 && Boolean(global.actionBar)) : st !== 1;
        }, 5000);
        await t.wait(450);
    };

    const m0 = lm.monitors[0];
    check('precondition: primary monitor is at 125% fractional scaling',
        Math.abs(m0.geometry_scale - 1.25) < 0.01, true);

    const W = m0.width, H = m0.height;
    const wa = i => (({x, y, width, height}) => [x, y, width, height])(lm.getWorkAreaForMonitor(i));
    const inside = ([x, y, w, h], m = m0) =>
        x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height && w > 0 && h > 0;
    const apart = ([ax, ay, aw, ah], [bx, by, bw, bh]) =>
        ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay;

    await t.closeAll();
    if (extensionManager.lookup(uuid)?.state !== 1)
        await turn(true);
    await t.move(m0.x + Math.round(W / 2), m0.y + Math.round(H / 2));
    await t.open('One', 'sc1', 'sc2');

    // ---- 1. All four edges at 125% scaling ----
    const size = 48;
    const expected = {
        TOP: [[0, 0, W, size], [0, size, W, H - size]],
        BOTTOM: [[0, H - size, W, size], [0, 0, W, H - size]],
        LEFT: [[0, 0, size, H], [size, 0, W - size, H]],
        RIGHT: [[W - size, 0, size, H], [0, 0, W - size, H]],
    };

    for (const [edge, [barBox, room]] of Object.entries(expected)) {
        t.set('panel-position', edge);
        await t.wait(450);
        const {panelBox} = t.view(0);
        check(`125% ${edge}: bar box`, t.box(panelBox), barBox);
        check(`125% ${edge}: work area`, wa(0), room);

        const visibleItems = panel.get_children()
            .filter(c => c.visible && c.width > 1 && c.height > 1 && c.name !== 'actionbar-background')
            .map(t.box);
        check(`125% ${edge}: all visible bar items stay inside bar`,
            visibleItems.filter(b => apart(b, barBox) || !inside(b)), []);

        const clock = panel.statusArea.dateMenu;
        const qs = panel.statusArea.quickSettings;
        check(`125% ${edge}: clock and quickSettings do not overlap`,
            apart(t.box(clock.container), t.box(qs.container)), true);

        for (const [label, btn] of [['clock', clock], ['system', qs]]) {
            btn.menu.open({animate: false});
            await t.wait(300);
            const mb = t.box(btn.menu._boxPointer ?? btn.menu.actor);
            check(`125% ${edge}: ${label} menu inside logical screen and apart from bar`,
                [inside(mb), apart(mb, barBox)], [true, true]);
            btn.menu.close({animate: false});
            await t.wait(200);
        }

        await t.move(Math.round(W / 2), Math.round(H / 2));
        await t.over(t.app('One'));
        await t.until(() => t.bar.previews.popup.visible, 1500);
        await t.wait(300);
        const pop = t.box(t.bar.previews.popup);
        check(`125% ${edge}: preview popup inside logical screen and apart from bar`,
            [inside(pop), apart(pop, barBox)], [true, true]);
        await t.move(Math.round(W / 2), Math.round(H / 2));
        await t.until(() => !t.bar.previews.popup.visible, 2000);
    }
    t.reset('panel-position');
    await t.wait(350);

    // ---- 2. Floating margins and fit-to-content at 125% ----
    t.set('panel-side-margins', 20);
    t.set('panel-top-bottom-margins', 8);
    await t.wait(400);
    check('125% floating bar geometry and work area',
        [t.box(t.view(0).panel), wa(0)[3]],
        [[20, H - size - 8, W - 40, size], H - size - 16]);
    t.reset('panel-side-margins');
    t.reset('panel-top-bottom-margins');
    await t.wait(300);

    const id0 = t.view(0).screen.id;
    t.set('panel-lengths', JSON.stringify({[id0]: -1}));
    await t.wait(400);
    const fitBox = t.box(t.view(0).panel);
    check('125% auto-length bar fits content inside logical width',
        inside(fitBox) && fitBox[2] > 180 && fitBox[2] < W - 100, true);
    t.reset('panel-lengths');
    await t.wait(300);

    // ---- 3. Intellihide edge reveal at 125% logical bottom edge ----
    await t.move(Math.round(W / 2), Math.round(H / 2));
    t.set('intellihide', true);
    t.set('intellihide-animation-time', 0);
    t.set('intellihide-close-delay', 0);
    t.set('intellihide-enable-start-delay', 0);
    await t.until(() => Math.round(t.view(0).panelBox.translation_y) >= 40, 3000);
    check('125% intellihide hides and gives full logical height',
        [Math.round(t.view(0).panelBox.translation_y) >= 40, wa(0)[3]], [true, H]);
    await t.move(Math.round(W / 2), H - 1);
    check('125% intellihide reveals when pointer hits logical bottom edge (H-1)',
        await t.until(() => t.view(0).panelBox.translation_y === 0, 2000), true);
    for (const k of ['intellihide', 'intellihide-animation-time', 'intellihide-close-delay', 'intellihide-enable-start-delay'])
        t.reset(k);
    await t.wait(350);

    // ---- 4. Second monitor at 125% scaling (when present) ----
    if (lm.monitors.length >= 2) {
        const m1 = lm.monitors[1];
        const pb1 = t.box(t.view(1).panelBox);
        check('125% screen 1 bar at bottom of logical monitor 1',
            pb1, [m1.x, m1.y + m1.height - size, m1.width, size]);
        check('125% screen 1 work area',
            wa(1), [m1.x, m1.y, m1.width, m1.height - size]);
        await t.click(global.actionBar.panels[1].statusArea.dateMenu);
        await t.wait(350);
        const mbox1 = t.box(panel.statusArea.dateMenu.menu._boxPointer ?? panel.statusArea.dateMenu.menu.actor);
        check('125% screen 1 mirrored clock menu inside logical monitor 1 and apart from bar',
            [panel.statusArea.dateMenu.menu.isOpen, inside(mbox1, m1), apart(mbox1, pb1)],
            [true, true, true]);
        panel.statusArea.dateMenu.menu.close({animate: false});
        await t.wait(200);
    }

    await t.closeAll();

    // ---- 5. Restore at 125% scaling ----
    await turn(false);
    check('125% disable restores top panel and work area on screen 0',
        [t.box(lm.panelBox), wa(0)],
        [[0, 0, W, 32], [0, 32, W, H - 32]]);
    if (lm.monitors.length >= 2) {
        const m1 = lm.monitors[1];
        check('125% disable restores full work area on screen 1',
            wa(1), [m1.x, m1.y, m1.width, m1.height]);
    }
    await turn(true);
});
