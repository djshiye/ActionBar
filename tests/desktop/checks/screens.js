// Two screens (AB_SCREENS="1920x1080 1280x720"): a bar on each, each with its own windows.
t.checks(async check => {
    if (Main.layoutManager.monitors.length < 2)
        return;
    await t.closeAll();
    await t.move(960, 500);
    const {monitors} = Main.layoutManager;
    check('two bars', global.everbar.panels.length, 2);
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
    t.set('panel-element-positions', JSON.stringify({[second.screen.id]: [{element: 'activitiesButton', visible: true, position: 'stackedTL'}]}));
    await t.wait(300);
    const {activities, ...menus} = second.panel.statusArea;
    const nameOf = button => button.label_actor?.text ?? button.accessible_name;
    check('all of them have a name for a screen reader', [nameOf(activities), ...Object.values(menus).map(nameOf)].every(Boolean));
    check('the clock’s is what it says', nameOf(menus.dateMenu), Main.panel.statusArea.dateMenu._clockDisplay.text);
    await t.click(activities);
    check('Activities opens the overview from the second screen', await t.until(() => Main.overview.visible, 1500));
    Main.overview.hide();
    await t.until(() => !Main.overview.visible);
    t.reset('panel-element-positions');
    await t.wait(300);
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
    check('one bar only', [global.everbar.panels.length, Main.layoutManager.getWorkAreaForMonitor(1).height], [1, monitors[1].height]);
    t.reset('multi-monitors');
    await t.wait(600);

    const other = JSON.parse(t.bar.options.get('panel-positions') || '{}');
    t.set('panel-positions', JSON.stringify({...other, [t.view(1).screen.id]: 'TOP'}));
    await t.wait(500);
    check('another edge on the second screen', [at(0)[1] > 0, at(1)[1]], [true, 0]);
    t.reset('panel-positions');
    await t.wait(500);

    // GNOME's own bar stays where it is, and Everbar's bars take the clock and the menus as pictures of it.
    const gnome = Main.layoutManager.panelBox;
    t.set('stockgs-keep-top-panel', true);
    await t.wait(700);
    check('GNOME’s bar stays at the top', [gnome.visible, gnome.y - Main.layoutManager.primaryMonitor.y, t.view(0).panel !== Main.panel], [true, 0, true]);
    check('with Everbar’s below on both', [0, 1].map(i => at(i)[1] > 0), [true, true]);
    check('both leave room for windows', Main.layoutManager.primaryMonitor.height -
        Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex).height > 60);
    t.reset('stockgs-keep-top-panel');
    await t.wait(700);
    check('GNOME’s bar is Everbar’s again', t.view(0).panel === Main.panel || t.view(1).panel === Main.panel);

    // The main bar, with the clock, on the other screen.
    const wasOn = t.view(0).screen.id;
    t.set('primary-monitor', t.view(1).screen.id);
    await t.wait(700);
    const main = global.everbar.panels.map(p => p.view).find(v => v.isPrimary);
    check('the main bar moves to the chosen screen', [main.screen.id !== wasOn, main.panel === Main.panel,
        t.box(main.panelBox)[0] === main.monitor.x], [true, true, true]);
    await t.click(Main.panel.statusArea.dateMenu.container);
    await t.wait(500);
    const opened = t.box(Main.panel.statusArea.dateMenu.menu.box);
    check('and its menus with it', opened[0] >= main.monitor.x && opened[0] + opened[2] <= main.monitor.x + main.monitor.width);
    await t.keys('Escape');
    t.reset('primary-monitor');
    await t.wait(700);
    for (const key of ['isolate-monitors', 'show-favorites-all-monitors'])
        t.reset(key);
    await t.closeAll();
});
