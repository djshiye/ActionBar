// A bar that hides: a window dragged to its edge, room in the overview and on the desktop, notifications, and dragging
// a maximised window off the bar.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 500);
    const view = () => t.view(0);
    const m = Main.layoutManager.primaryMonitor;
    const uuid = '130cbc66-235c-4bd6-8571-98d2d8bba5e2';
    const told = [];
    // Stands in for an extension that draws icons on the desktop.
    const {_extensions: known} = Main.extensionManager;
    known.set('icons@test', {uuid: 'icons@test', state: 1, stateObj: {DesktopIconsUsableArea: {
        uuid, setMarginsForExtension: (from, margins) => told.push([from, margins]),
    }}});
    t.set('intellihide', true);
    t.set('intellihide-hide-from-windows', false);
    const {hiding} = view();
    check('hides', await t.until(() => !hiding._shown, 4000));
    await t.wait(400);
    check('desktop icons keep clear of it', told.at(-1), ['actionbar@djshiye.github.io',
        Object.fromEntries(t.bar.views.map(v => [v.screen.index, {top: 0, bottom: 48, left: 0, right: 0}]))]);

    const edge = [m.x + 700, m.y + m.height - 1];
    let out = null;
    await t.carry([m.x + 700, 600], [[...edge, 700]], () => (out = hiding._shown));
    check('something dragged to the edge doesn\'t bring it out', out, false);
    await t.move(m.x + 700, 500);
    await t.move(...edge);
    check('the pointer alone does', await t.until(() => hiding._shown, 2000));
    await t.move(m.x + 700, 500);
    await t.until(() => !hiding._shown, 3000);

    t.set('panel-position', 'TOP');
    await t.wait(700);
    await t.until(() => !view().hiding._shown, 4000);
    await t.wait(300);
    check('a hidden top bar leaves notifications where they are', Main.messageTray.translation_y, 0);
    view().hiding.revealAndHold(1, true);
    check('one that is out moves them below it', Main.messageTray.translation_y, 48);
    view().hiding.release(1);
    Main.overview.show();
    await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
    await t.wait(300);
    const search = t.box(Main.overview._overview._controls._searchEntry)[1];
    check('in the overview the search is below the bar', search >= m.y + 48);
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);
    for (const key of ['intellihide', 'intellihide-hide-from-windows', 'panel-position'])
        t.reset(key);
    await t.wait(700);
    check('a bar that stays tells them nothing', told.at(-1)[1], {});
    known.delete('icons@test');
    check('and leaves notifications alone', Main.messageTray.translation_y, 0);

    for (const edgeName of ['BOTTOM', 'LEFT']) {
        t.set('panel-position', edgeName);
        await t.wait(600);
        await t.open('One', '--maximized', 'big');
        await t.wait(300);
        const [x, y, w, h] = t.box(view().panel);
        const from = view().vertical ? [x + w / 2, y + h * 0.6] : [x + w * 0.6, y + h / 2];
        await t.carry(from, [[m.x + 900, m.y + 500, 300]]);
        check(`${edgeName}: pulling at the bar takes the maximised window off`, t.window('big').is_maximized(), false);
        await t.closeAll();
    }
    t.reset('panel-position');
    await t.wait(500);
});
