// What testers found. With two screens beside each other also what is between them.
t.checks(async check => {
    const {Clutter, Gio} = imports.gi;
    const {overview} = Main;
    const controls = overview._overview._controls;
    const {monitors, primaryMonitor: m} = Main.layoutManager;
    const next = monitors.find(n => n.x === m.x + m.width);
    const shown = async () => {
        await t.until(() => overview.visible && !overview.animationInProgress);
        await t.wait(300);
    };
    const hide = async () => {
        overview.hide();
        await t.until(() => !overview.visible);
        await t.wait(200);
    };
    const view = () => t.view(0);
    const away = [m.x + 960, m.y + 500];
    await t.closeAll();
    await t.move(...away);

    // A wide bar at the side that hides: the overview keeps clear of it, and the desktop in it fits in between.
    t.set('show-window-titles', true);
    for (const edge of ['LEFT', 'RIGHT']) {
        t.set('panel-position', edge);
        t.set('intellihide', true);
        await t.wait(700);
        overview.show();
        await shown();
        const [x, , w] = t.box(controls._workspacesDisplay._workspacesViews[Main.layoutManager.primaryIndex]._workspaces[0]);
        const wide = t.box(view().panelBox)[2];
        const [from, to] = edge === 'LEFT' ? [m.x + wide, m.x + m.width] : [m.x, m.x + m.width - wide];
        check(`${edge}: the desktop in the overview is beside the bar`, x > from && x + w < to);
        await hide();
    }
    t.reset('show-window-titles');

    // Too narrow for the time: a little smaller, but still a time.
    t.set('panel-size', 44);
    await t.wait(700);
    const clock = view()._clock._own;
    check('a narrow bar keeps the colon in the time', [/^\d+:\d+$/.test(clock.text.split('\n').at(-1)),
        clock.get_preferred_width(-1)[1] <= view().clockRoom], [true, true]);
    t.reset('panel-size');

    // Pushing at the edge brings the bar out, also with another screen behind it.
    t.set('intellihide-hide-from-windows', false);
    t.set('intellihide-use-pressure', true);
    for (const [edge, from, by] of [['BOTTOM', [m.x + 800, m.y + m.height - 80], [0, 15]], ['RIGHT', [m.x + m.width - 80, m.y + 400], [15, 0]]]) {
        t.set('panel-position', edge);
        await t.wait(700);
        await t.until(() => !view().hiding._shown, 4000);
        await t.move(...from);
        await t.push(...by, 8);
        check(`${edge}: a small push doesn't bring it out`, view().hiding._shown, false);
        await t.push(...by, 14);
        check(`${edge}: a push does`, await t.until(() => view().hiding._shown, 1000));
        const beyond = () => global.get_pointer()[0] >= m.x + m.width;
        if (edge === 'RIGHT' && next) {
            check('the pointer is still on its screen', beyond(), false);
            await t.wait(500);
            await t.push(...by, 8);
            check('and can go on to the next one', beyond());
            await t.move(...away);
            await t.until(() => !view().hiding._shown, 4000);
            let out = null;
            await t.carry(from, [], async () => {
                await t.push(...by, 8);
                out = [beyond(), view().hiding._shown];
            });
            check('something dragged goes there without the bar', out, [true, false]);
        }
        await t.move(...away);
        if (edge !== 'RIGHT' || !next)
            continue;
        // Wherever the bar can't come, the way to the next screen is free.
        const goesOn = async (y = from[1]) => {
            await t.until(() => !view().hiding._shown, 4000);
            await t.move(from[0], y);
            await t.push(...by, 8);
            const is = [beyond(), view().hiding._shown];
            await t.move(...away);
            return is;
        };
        t.set('intellihide-use-pointer-limit-size', true);
        t.set('panel-lengths', '{"0":50}');
        await t.wait(700);
        check('beside a short bar the pointer goes on', await goesOn(m.y + 80), [true, false]);
        check('at the bar it does not', await goesOn(), [false, false]);
        t.reset('panel-lengths');
        t.reset('intellihide-use-pointer-limit-size');
        await t.open('One', 'full');
        t.window('full').make_fullscreen();
        t.set('intellihide-show-in-fullscreen', false);
        await t.until(() => m.inFullscreen || Main.layoutManager.primaryMonitor.inFullscreen);
        await t.wait(500);
        check('with a game on the screen it goes on', await goesOn(), [true, false]);
        t.reset('intellihide-show-in-fullscreen');
        await t.closeAll();
        const {menu} = t.view(1).panel.statusArea.dateMenu.source;
        t.view(1).panel.statusArea.dateMenu._activate();
        await t.wait(500);
        check('and with a menu open', [menu.isOpen, ...await goesOn()], [true, true, false]);
        menu.close();
        await t.wait(300);
    }
    for (const key of ['intellihide', 'intellihide-hide-from-windows', 'intellihide-use-pressure', 'panel-position'])
        t.reset(key);
    await t.wait(700);

    // Show Apps with the overview open on another screen.
    if (next) {
        const second = t.view(1);
        overview.show();
        await shown();
        await t.click(second.showApps);
        await t.until(() => t.bar.overview.screen === second.screen.index && overview.visible);
        await shown();
        check('Show Apps takes the overview to its screen', [t.box(overview._overview)[0], overview.dash.showAppsButton.checked],
            [monitors[second.screen.index].x, true]);
        await t.click(second.showApps);
        check('and closes it there', await t.until(() => !overview.visible));
        await t.wait(300);
    }

    // Dropped on the empty bar after the last app.
    global.settings.set_strv('favorite-apps', ['org.gnome.Nautilus', 'org.test.One', 'org.test.Two'].map(id => `${id}.desktop`));
    await t.open('Three', 'three');
    await t.wait(300);
    const pinned = () => global.settings.get_strv('favorite-apps').map(id => id.split('.').at(-2));
    const names = () => view().taskbar.buttons.map(b => b.app.get_id().split('.').at(-2));
    const [last, y] = t.center(t.app('Three'));
    await t.carry(t.center(t.app('Two')), [[last + 14, y], [last + 60, y], [last + 90, y]]);
    check('a pinned app dropped on the empty bar is unpinned', [pinned(), names()], [['Nautilus', 'One'], ['Nautilus', 'One', 'Three']]);
    await t.carry(t.center(t.app('One')), [[last, y - 300], [last + 5, y - 300]]);
    check('dropped away from the bar it goes back', [pinned(), names()], [['Nautilus', 'One'], ['Nautilus', 'One', 'Three']]);
    check('nothing stays behind of the dragging', Main.uiGroup.get_children().filter(a => a.constructor.name === 'St_Icon').length, 0);
    // From Show Apps onto the empty bar.
    global.settings.set_strv('favorite-apps', ['org.gnome.Nautilus.desktop', 'org.test.One.desktop']);
    await t.click(view().showApps);
    await shown();
    const inGrid = overview._overview._controls.appDisplay._items.get('org.test.Two.desktop');
    await t.carry(t.center(inGrid.icon), [[last, y - 200], [last + 200, y], [last + 220, y]]);
    check('an app from Show Apps dropped on the empty bar is pinned', pinned(), ['Nautilus', 'One', 'Two']);
    check('and its place in the row is gone', view().taskbar._gap ?? null, null);
    await hide();
    global.settings.reset('favorite-apps');

    // Titles from right to left, and a bar too full for them.
    t.set('show-window-titles', true);
    await t.wait(400);
    const turn = (actor, to) => {
        actor.set_text_direction(to);
        actor.get_children().forEach(child => turn(child, to));
    };
    turn(view().taskbar, Clutter.TextDirection.RTL);
    await t.wait(300);
    const three = t.app('Three');
    // Its style is read again, as it is when a session starts in such a language.
    three._title.add_style_class_name('turned');
    await t.wait(200);
    const [textX, , textWidth] = t.box(three._title.clutter_text);
    check('right to left: a gap between title and icon', t.box(three._iconContainer)[0] - textX - textWidth, 8);
    turn(view().taskbar, Clutter.TextDirection.LTR);
    await t.open('One', ...Array.from({length: 26}, (_, i) => `Window ${i}`));
    await t.wait(500);
    const middle = actor => t.center(actor)[0];
    check('no room for titles: icons in the middle', t.view().taskbar.buttons.filter(b => b._title)
        .every(b => b._title.clutter_text.opacity === 0 && Math.abs(middle(b._iconContainer) - middle(b._container)) <= 1));
    t.reset('show-window-titles');
    await t.closeAll();

    // Previews: one line for all scripts, and nothing where a title would be.
    await t.open('One', 'Latin', 'مرحبا بالعالم');
    const popup = async () => {
        await t.move(...away);
        await t.until(() => !t.bar.previews.popup.visible, 3000);
        await t.over(t.app('One'));
        await t.until(() => t.bar.previews.popup.visible && t.bar.previews.popup.list.get_n_children() === 2);
        await t.wait(500);
        return t.bar.previews.popup.list.get_children();
    };
    const tops = list => new Set(list.map(p => t.box(p._picture)[1])).size;
    check('pictures start on one line', tops(await popup()), 1);
    t.set('window-preview-title-position', 'BOTTOM');
    const [below] = await popup();
    check('a title below keeps off the picture', t.box(below._title)[1] - t.box(below._picture)[1] - t.box(below._picture)[3] >= 7);
    t.set('window-preview-show-title', false);
    const [picture] = await popup();
    check('no title, no strip', [picture._header.visible, Math.round(t.box(picture)[3] - t.box(picture._picture)[3]) <= 20], [false, true]);
    await t.over(picture._close);
    await t.wait(300);
    check('its close button turns red', picture._close.get_theme_node().get_background_color().to_string(), '#c0392bff');
    await t.click(picture._close);
    check('its close button works', await t.until(() => t.windows().length === 1));
    t.reset('window-preview-show-title');
    t.reset('window-preview-title-position');

    // "Quit" for the windows that are here, and for all of them.
    await t.open('One', 'here');
    t.window('here').change_workspace_by_index(1, false);
    t.set('isolate-workspaces', true);
    await t.wait(500);
    await t.move(...away);
    await t.click(t.app('One'), 3);
    await t.wait(500);
    const {_menu: menu} = t.app('One')._menu;
    check('windows elsewhere get an item of their own', [menu._closeItem, menu._closeAllItem].map(i => [i.visible, i.label.text]),
        [[true, 'Quit'], [true, 'Quit 2 Windows']]);
    menu.close();
    t.reset('isolate-workspaces');
    await t.wait(400);
    await t.closeAll();

    // The volume, on a stand-in for a sound card.
    const {getMixerControl} = await import('resource:///org/gnome/shell/ui/status/volume.js');
    const control = getMixerControl();
    const sound = new Gio.Settings({schema_id: 'org.gnome.desktop.sound'});
    const full = control.get_vol_max_norm();
    const sink = {volume: 0, is_muted: false, push_volume() {}, change_is_muted(on) {
        this.is_muted = on;
    }};
    control.get_default_sink = () => sink;
    const scroll = (percent, step) => {
        sink.volume = full * percent / 100;
        t.bar.actions.scrollVolume(step, m.index);
        return Math.round(sink.volume / full * 100);
    };
    const step = new Gio.Settings({schema_id: 'org.gnome.settings-daemon.plugins.media-keys'}).get_int('volume-step');
    check('volume: as far as the keys go', [scroll(50, 1), scroll(50, -1)], [50 + step, 50 - step]);
    check('100 % is the end', scroll(99, 1), 100);
    check('up is never down', scroll(120, 1), 120);
    sound.set_boolean('allow-volume-above-100-percent', true);
    check('above 100 %, where GNOME allows it', scroll(120, 1), 120 + step);
    sound.reset('allow-volume-above-100-percent');
    check('at nothing it is muted', [scroll(2, -1), sink.is_muted], [0, true]);
    check('and up again it isn\'t', [scroll(0, 1), sink.is_muted], [step, false]);
    delete control.get_default_sink;
    await t.move(...away);
});
