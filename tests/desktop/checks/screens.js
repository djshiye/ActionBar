// Two screens (AB_SCREENS="1920x1080 1280x720"): a bar on each, each with its own windows.
t.checks(async check => {
    if (Main.layoutManager.monitors.length < 2)
        return;
    await t.closeAll();
    await t.move(960, 500);
    const {monitors} = Main.layoutManager;
    check('two bars', global.actionBar.panels.length, 2);
    const at = i => t.box(t.view(i).panelBox);
    check('each on its own screen', [0, 1].map(i => at(i)[0] === monitors[t.view(i).screen.index].x && at(i)[2] === monitors[t.view(i).screen.index].width), [true, true]);
    check('both leave room for windows', monitors.map((m, i) => m.height - Main.layoutManager.getWorkAreaForMonitor(i).height), [48, 48]);

    t.set('isolate-monitors', true);
    t.set('show-favorites-all-monitors', false);
    await t.open('One', 'a');
    await t.open('Two', 'b');
    t.window('a').move_to_monitor(0);
    t.window('b').move_to_monitor(1);
    await t.wait(600);
    const apps = i => t.view(i).taskbar.buttons.filter(b => b.windows.length).map(b => b.app.get_name());
    const first = t.view(0).screen.index === 0 ? 0 : 1;
    check('each bar shows its own windows', [apps(first), apps(1 - first)], [['One'], ['Two']]);
    t.window('b').move_to_monitor(0);
    await t.wait(700);
    check('a window that moves takes its button along', [apps(first).sort(), apps(1 - first)], [['One', 'Two'], []]);
    t.set('isolate-monitors', false);
    await t.wait(400);
    check('or both show everything', [apps(0).sort(), apps(1).sort()], [['One', 'Two'], ['One', 'Two']]);

    const second = t.view(1);
    const area = second.monitor;
    const {activities, ...menus} = second.panel.statusArea;
    await t.click(activities.container ?? activities);
    check('Activities opens the overview from the second screen', await t.until(() => Main.overview.visible, 1500));
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);
    for (const [name, button] of Object.entries(menus)) {
        await t.click(button.container ?? button);
        await t.wait(500);
        const open = Main.panel.statusArea[name === 'dateMenu' ? 'dateMenu' : 'quickSettings'].menu;
        const box = t.box(open.box);
        check(`${name} opens on the second screen`, [open.isOpen, box[0] >= area.x && box[0] + box[2] <= area.x + area.width, box[1] >= area.y && box[1] + box[3] <= at(1)[1]], [true, true, true]);
        await t.keys('Escape');
        await t.until(() => !Main.modalCount);
    }
    await t.over(t.app('One', 1));
    await t.until(() => t.bar.previews.popup.visible, 1500);
    await t.wait(400);
    const popup = t.box(t.bar.previews.popup);
    check('previews open on the second screen', popup[0] >= area.x && popup[0] + popup[2] <= area.x + area.width);
    await t.move(960, 500);

    t.set('multi-monitors', false);
    await t.wait(600);
    check('one bar only', [global.actionBar.panels.length, Main.layoutManager.getWorkAreaForMonitor(1).height], [1, monitors[1].height]);
    t.reset('multi-monitors');
    await t.wait(600);

    const other = JSON.parse(t.bar.options.get('panel-positions') || '{}');
    t.set('panel-positions', JSON.stringify({...other, [t.view(1).screen.id]: 'TOP'}));
    await t.wait(500);
    check('another edge on the second screen', [at(0)[1] > 0, at(1)[1]], [true, 0]);
    t.reset('panel-positions');
    for (const key of ['isolate-monitors', 'show-favorites-all-monitors'])
        t.reset(key);
    await t.closeAll();
});
