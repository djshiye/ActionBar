// The bar on all four edges, shorter bars, floating bars, and what opens from them.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 500);
    await t.open('One', 'a', 'b');
    const screen = Main.layoutManager.primaryMonitor;
    const {width: W, height: H} = screen;
    const area = () => (({x, y, width, height}) => [x, y, width, height])(Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex));
    const inside = ([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= W && y + h <= H && w > 0 && h > 0;
    const apart = ([ax, ay, aw, ah], [bx, by, bw, bh]) => ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay;
    const size = 48;
    const places = {
        TOP: [[0, 0, W, size], [0, size, W, H - size]], BOTTOM: [[0, H - size, W, size], [0, 0, W, H - size]],
        LEFT: [[0, 0, size, H], [size, 0, W - size, H]], RIGHT: [[W - size, 0, size, H], [0, 0, W - size, H]],
    };
    // From the start, before anything has changed.
    const corner = () => Main.layoutManager.hotCorners[Main.layoutManager.primaryIndex]._y;
    const part = t.extension._running.get('bar');
    part.disable();
    check('the hot corner without the bar', corner(), 0);
    part.enable();
    check('the hot corner is where the bar is', corner(), H);
    await t.wait(500);
    for (const [edge, [bar, left]] of Object.entries(places)) {
        t.set('panel-position', edge);
        await t.wait(500);
        const {panelBox, panel} = t.view();
        check(`${edge}: the bar`, t.box(panelBox), bar);
        check(`${edge}: the hot corner`, corner(), edge === 'BOTTOM' ? H : 0);
        check(`${edge}: room for windows`, area(), left);
        const items = panel.get_children().filter(c => c.visible && c.width > 1 && c.height > 1 && c.name !== 'actionbar-background').map(t.box);
        check(`${edge}: everything is on the bar`, items.filter(b => apart(b, bar) || !inside(b)), []);
        const clock = panel.statusArea.dateMenu, system = panel.statusArea.quickSettings;
        check(`${edge}: the clock isn't on the system icons`, apart(t.box(clock.container), t.box(system.container)));
        for (const [name, button] of [['clock', clock], ['system', system]]) {
            button.menu.open();
            await t.wait(400);
            const box = t.box(button.menu.box);
            check(`${edge}: the ${name} menu`, [inside(box), apart(box, bar)], [true, true]);
            button.menu.close();
            await t.until(() => !Main.modalCount);
        }
        await t.click(t.app('One'), 3);
        await t.wait(400);
        const menu = t.box(t.app('One')._menu.actor);
        check(`${edge}: the app menu`, [inside(menu), apart(menu, bar)], [true, true]);
        await t.keys('Escape');
        await t.until(() => !Main.modalCount);
        await t.move(960, 500);
        await t.over(t.app('One'));
        await t.until(() => t.bar.previews.popup.visible, 1500);
        await t.wait(400);
        const popup = t.box(t.bar.previews.popup);
        check(`${edge}: the previews`, [inside(popup), apart(popup, bar)], [true, true]);
        await t.move(960, 500);
        await t.until(() => !t.bar.previews.popup.visible, 2000);
    }
    t.reset('panel-position');

    const id = t.view().screen.id;
    for (const [anchor, x] of [['START', 0], ['MIDDLE', W / 4], ['END', W / 2]]) {
        t.set('panel-lengths', JSON.stringify({[id]: 50}));
        t.set('panel-anchors', JSON.stringify({[id]: anchor}));
        await t.wait(400);
        check(`half as long, ${anchor}`, t.box(t.view().panel).slice(0, 3), [x, H - size, W / 2]);
    }
    t.set('panel-lengths', JSON.stringify({[id]: -1}));
    await t.wait(500);
    const short = t.box(t.view().panel);
    check('as long as what is on it', short[2] < 800 && short[2] > 200);
    await t.open('Two', 'c');
    await t.open('Three', 'd');
    await t.wait(500);
    check('and longer with one app more', t.box(t.view().panel)[2] > short[2]);
    for (const key of ['panel-lengths', 'panel-anchors'])
        t.reset(key);

    t.set('panel-side-margins', 20);
    t.set('panel-top-bottom-margins', 8);
    await t.wait(400);
    check('floating', [t.box(t.view().panel), area()[3]], [[20, H - size - 8, W - 40, size], H - size - 16]);
    for (const key of ['panel-side-margins', 'panel-top-bottom-margins'])
        t.reset(key);
    await t.wait(300);
    check('and back', t.box(t.view().panel), [0, H - size, W, size]);
    await t.closeAll();
});
