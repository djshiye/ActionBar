// Previews: their size, workspaces, the window menu, closing one, many of them, and a window opened meanwhile.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'a', 'b', 'c');
    const {previews} = t.bar, {popup} = previews;
    const items = () => popup.list.get_children().filter(p => !p.leaving);
    const show = async () => {
        await t.move(960, 300);
        await t.until(() => !popup.visible, 3000);
        await t.over(t.app('One'));
        await t.until(() => popup.visible, 3000);
        await t.wait(400);
    };
    t.set('window-preview-size', 120);
    await show();
    const pictures = () => items().map(p => t.box(p._picture));
    check('the size is the height of the pictures', pictures().every(([, , , h]) => Math.abs(h - 120) <= 1));
    t.set('panel-position', 'LEFT');
    await t.wait(700);
    await show();
    check('with the bar at the side, the width', pictures().every(([, , w, h]) => w <= 120 && Math.abs(h - 120 * 9 / 16) <= 1));
    t.reset('panel-position');
    t.reset('window-preview-size');
    await t.wait(700);

    await show();
    const numbers = () => items().map(p => (p._workspace.visible ? p._workspace.text : ''));
    check('no numbers while all windows are here', numbers(), ['', '', '']);
    const manager = global.workspace_manager;
    t.window('b').change_workspace_by_index(1, false);
    await t.wait(300);
    check('with one elsewhere the pictures say where', numbers(), ['1', '2', '1']);

    const [px, py] = t.center(items()[1]);
    await t.move(px, py);
    await t.press(3);
    await t.wait(400);
    const menu = () => Main.wm._windowMenuManager._manager.activeMenu;
    check('its menu brings it here', menu()?._getMenuItems()[0].label.text, 'Move to Current Workspace');
    await t.move(960, 200);
    await t.wait(900);
    check('the pictures stay while the menu is open', popup.visible);
    menu()._getMenuItems()[0].activate(null);
    menu()?.close();
    await t.wait(300);
    check('and it is here', t.window('b').get_workspace() === manager.get_active_workspace());
    check('then they go', await t.until(() => !popup.visible, 3000));

    await show();
    await t.open('One', 'd');
    check('a window opened meanwhile joins them', await t.until(() => items().length === 4, 2000));
    await t.over(items()[0]);
    await t.click(items()[0]._close);
    check('a closed one leaves', await t.until(() => popup.list.get_n_children() === 3, 3000));
    await t.wait(300);
    const [x, , w] = t.box(popup), [lx, , lw] = t.box(popup.list);
    check('and the pop-up fits the rest', [lx >= x, lx + lw <= x + w], [true, true]);

    await t.open('One', ...Array.from({length: 7}, (_, i) => `more ${i}`));
    await show();
    check('too many for the screen: the ends fade', popup.scroll.has_style_class_name('overflows'));
    await t.closeAll();
});
