// The bar gets out of the way, and comes back when it is wanted.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    const {hiding, panelBox} = t.view();
    const full = Main.layoutManager.primaryMonitor;
    const area = () => Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex).height;
    // Where a person sees it, whatever way it was moved.
    const out = () => Math.round(panelBox.translation_y) >= 40;
    const hidden = (ms = 3000) => t.until(out, ms), shown = (ms = 3000) => t.until(() => panelBox.translation_y === 0, ms);
    const away = async () => {
        await t.move(960, 300);
        return hidden();
    };

    t.set('intellihide', true);
    check('hides by itself', await hidden(5000));
    check('and leaves its place to windows', area(), full.height);
    await t.move(960, full.height - 1);
    check('comes back at the edge', await shown());
    await t.move(960, full.height - 20);
    await t.wait(700);
    check('stays under the pointer', !out());
    check('goes when the pointer does', await away());
    await t.move(960, full.height - 30);
    await t.wait(500);
    check('near the edge is not the edge', out());

    await t.move(960, full.height - 1);
    await shown();
    await t.click(t.button(0), 3);
    await t.wait(400);
    await t.move(960, 300);
    await t.wait(900);
    check('stays while a menu is open', !out());
    await t.keys('Escape');
    check('and hides after it', await hidden());

    Main.overview.show();
    check('shows in the overview', await shown());
    Main.overview.hide();
    check('hides again after it', await hidden(4000));

    hiding.revealAndHold(1);
    check('another extension can hold it', await shown());
    hiding.release(1);
    check('and let it go', await hidden());
    await t.keys('Super_L', 'i');
    check('the shortcut keeps it', await shown());
    await t.keys('Super_L', 'i');
    check('and hides it again', await hidden());

    t.set('intellihide-hide-from-windows', true);
    check('no window near: it shows', await shown(4000));
    await t.open('One', 'a');
    t.window('a').move_resize_frame(true, 200, 200, 500, 300);
    await t.wait(900);
    check('a window far away changes nothing', !out());
    t.window('a').move_resize_frame(true, 200, full.height - 320, 500, 300);
    check('a window over its place: it hides', await hidden());
    t.window('a').minimize();
    check('minimised: it is back', await shown());
    await t.closeAll();

    t.reset('intellihide-hide-from-windows');
    t.set('intellihide-use-pressure', true);
    await t.move(960, 300);
    await hidden();
    await t.move(960, full.height - 1);
    await t.wait(400);
    check('with pressure a touch is not enough', out());
    for (const key of ['intellihide-use-pressure', 'intellihide', 'intellihide-persisted-state'])
        t.reset(key);
    await t.move(960, 300);
    check('off: always there', [await shown(), area()], [true, full.height - panelBox.height]);
});
