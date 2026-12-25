// What a click on an app does, for every choice in the settings.
t.checks(async check => {
    await t.closeAll();
    await t.open('One', 'a', 'b', 'c');
    await t.open('Two', 'd');
    const one = () => t.app('One'), two = () => t.app('Two');
    const shown = () => t.windows().filter(w => !w.min).map(w => w.title).sort().join('');
    const click = async (which, button) => {
        await t.click(which, button);
        await t.wait(500);     // longer than a double click
    };
    const restore = async () => {
        for (const title of 'abcd')
            t.window(title).unminimize();
        for (const title of 'abcd')
            t.window(title).activate(global.get_current_time());
        await t.wait(400);
    };
    t.set('show-window-previews', false);

    t.set('click-action', 'CYCLE-MIN');
    await restore();
    await click(two());
    check('cycle-min: the only window in front is minimised', shown(), 'abc');
    await click(two());
    check('cycle-min: and comes back', t.focus(), 'd');
    const seen = [];
    for (let i = 0; i < 3; i++) {
        await click(one());
        seen.push(t.focus());
    }
    check('cycle-min: each window in turn', [...seen].sort().join(''), 'abc');
    await click(one());
    check('cycle-min: then all minimised', shown(), 'd');
    await restore();
    await click(two());
    await click(two());
    const only = t.window('d');
    t.window('a').activate(global.get_current_time());
    await t.wait(150);
    await click(two());
    check('cycle-min: comes forward again after another window was used', [t.focus(), only.minimized], ['d', false]);

    t.set('click-action', 'CYCLE');
    await restore();
    const round = [];
    for (let i = 0; i < 4; i++) {
        await click(one());
        round.push(t.focus());
    }
    check('cycle: goes round', [round.slice(0, 3).sort().join(''), round[3] === round[0], shown()], ['abc', true, 'abcd']);

    t.set('click-action', 'MINIMIZE');
    await restore();
    await click(one());
    check('minimise: a click brings all windows forward', [one().app.get_windows().includes(global.display.focus_window), shown()], [true, 'abcd']);
    await click(one());
    check('minimise: the next click minimises them all', shown(), 'd');

    t.set('click-action', 'RAISE');
    await restore();
    await click(one());
    await click(one());
    check('raise: never minimises', shown(), 'abcd');

    t.set('click-action', 'TOGGLE-CYCLE');
    await restore();
    await click(two());
    check('toggle-cycle: one window toggles', shown(), 'abc');

    t.set('click-action', 'TOGGLE-SPREAD');
    await restore();
    await click(one());
    await t.until(() => Main.overview.visible && !Main.overview.animationInProgress);
    const spread = Main.overview._overview._controls._workspacesDisplay._workspacesViews[0]._workspaces[0]._windows.length;
    check('toggle-spread: only that app in the overview', [Main.overview.visible, spread], [true, 3]);
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);

    t.set('click-action', 'TOGGLE-SHOWPREVIEW');
    t.set('show-window-previews', true);
    await restore();
    await click(two());
    check('toggle-showpreview: one window toggles', shown(), 'abc');
    t.reset('show-window-previews');
    await t.move(960, 300);

    t.set('middle-click-action', 'LAUNCH');
    await restore();
    const before = t.windows().length;
    await click(two(), 2);
    check('middle click: a new window', await t.until(() => t.windows().length === before + 1));
    t.set('middle-click-action', 'QUIT');
    await click(two(), 2);
    check('middle click: closes the app', await t.until(() => !t.windows().some(w => w.app.includes('Two'))));
    check('a closed app stays pinned, without a mark', [!!two(), two().windows.length], [true, 0]);
    for (const key of ['click-action', 'middle-click-action'])
        t.reset(key);
    await t.closeAll();
});
