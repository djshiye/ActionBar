// Window previews: opening, moving along the bar, the live look at a window, closing.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'a', 'b');
    await t.open('Two', 'c');
    const before = t.windows().map(w => [w.title, w.min]);
    const {previews} = t.bar, {popup} = previews;
    const items = () => popup.list.get_children();
    const inside = actor => {
        const [x, y, w, h] = t.box(actor), m = Main.layoutManager.primaryMonitor;
        return x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height;
    };

    await t.over(t.app('One'));
    check('not at once', popup.visible, false);
    check('opens after the delay', await t.until(() => popup.visible, 1500));
    await t.wait(400);
    check('one preview for each window', items().length, 2);
    check('above the bar, on the screen', [inside(popup), t.box(popup)[1] + t.box(popup)[3] <= t.box(t.view().panelBox)[1]], [true, true]);

    await t.over(t.app('Two'));
    await t.wait(400);
    check('follows the pointer to the next app', [previews.button === t.app('Two'), items().length], [true, 1]);

    await t.over(items()[0]);
    await t.wait(900);
    check('stays open under the pointer', popup.visible);
    check('peek shows the window', previews.peek.window?.title, 'c');
    await t.move(960, 300);
    check('closes when the pointer leaves', await t.until(() => !popup.visible, 2500));
    check('and the peek with it', previews.peek.window ?? null, null);
    check('the windows are as they were', t.windows().map(w => [w.title, w.min]), before);

    await t.over(t.app('One'));
    await t.until(() => popup.visible);
    await t.wait(400);
    await t.click(items()[0]);
    await t.wait(300);
    check('a click brings the window to the front', ['a', 'b'].includes(t.focus()));
    check('and closes the previews', await t.until(() => !popup.visible, 1500));

    await t.move(960, 300);
    await t.over(t.app('One'));
    await t.until(() => popup.visible);
    await t.wait(400);
    await t.over(items()[1]);
    await t.press(2);
    check('the middle button closes a window', await t.until(() => t.windows().length === 2, 2500));
    check('its preview goes too', await t.until(() => items().length === 1, 1500));
    await t.move(960, 300);
    await t.until(() => !popup.visible, 2500);

    t.set('isolate-workspaces', false);
    await t.click(t.app('One'), 3);
    await t.wait(400);
    check('no previews behind a menu', popup.visible, false);
    await t.keys('Escape');
    await t.wait(400);
    t.reset('isolate-workspaces');
    await t.closeAll();
});
