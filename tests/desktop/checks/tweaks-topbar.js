// Desktop tweaks: GNOME's own top bar, for a desktop without ActionBar's bar.
t.checks(async check => {
    const s = t.settingsOf('desktop-tweaks');
    const set = (key, value) => typeof value === 'boolean' ? s.set_boolean(key, value) : s.set_int(key, value);
    /** Changes a setting: `test` is true while it is changed, and not before and after. */
    const one = async (key, value, test, name = key) => {
        const ask = async () => {
            try {
                return await test();
            } catch (e) {
                return `threw ${e}`;
            }
        };
        check(`${name}: not yet`, await ask(), false);
        set(key, value);
        await t.wait(250);
        check(name, await ask());
        s.reset(key);
        await t.wait(250);
        check(`${name}: and back`, await ask(), false);
    };

    const {St} = imports.gi;
    const {layoutManager, panel} = Main;
    const area = () => Object.values((({x, y, width, height}) => ({x, y, width, height}))(
        layoutManager.getWorkAreaForMonitor(layoutManager.primaryIndex)));
    const a = panel.statusArea;
    const closeOverview = async () => {
        Main.overview.hide();
        await t.until(() => !Main.overview.visible, 2500);
    };
    t.bar.options.settings.set_strv('parts-off', ['bar']);
    await t.closeAll();
    await closeOverview();
    await t.wait(400);
    const screen = layoutManager.primaryMonitor;
    const before = area();
    const icon = () => a.quickSettings._indicators.get_children().flatMap(c => c.get_children()).find(c => c instanceof St.Icon && c.mapped);

    await one('panel', false, () => !layoutManager.panelBox.visible && area()[1] === 0);
    set('panel', false);
    await t.wait(250);
    Main.overview.show();
    await t.until(() => Main.overview.visible && !Main.overview.animationInProgress, 2500);
    check('no bar on the desktop, but in the overview', [layoutManager.panelBox.visible, area()[1]], [true, 0]);
    await closeOverview();
    check('and gone again', layoutManager.panelBox.visible, false);
    s.reset('panel');
    await one('panel-in-overview', false, async () => {
        Main.overview.show();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress, 2500);
        const hidden = !layoutManager.panelBox.visible && area()[1] === before[1];
        await closeOverview();
        return hidden && layoutManager.panelBox.visible;
    });
    await one('top-panel-position', 1, () => t.box(layoutManager.panelBox)[1] + panel.height === screen.height &&
        area()[1] === 0 && area()[3] === screen.height - panel.height);
    set('top-panel-position', 1);
    await t.wait(250);
    layoutManager.emit('monitors-changed');
    layoutManager._updateBoxes();
    check('at the bottom after the screens change', t.box(layoutManager.panelBox)[1] > 500);
    a.dateMenu.menu.open();
    await t.wait(400);
    const [, y, , h] = t.box(a.dateMenu.menu.actor);
    check('at the bottom, the clock’s menu is on the screen', y >= 0 && y + h <= screen.height);
    a.dateMenu.menu.close();
    await t.wait(300);
    s.reset('top-panel-position');
    await one('panel-size', 44, () => panel.height === 44 && area()[1] === 44);
    await one('panel-icon-size', 28, () => Math.round(icon().get_theme_node().get_length('icon-size')) === 28);
    await one('panel-button-padding-size', 31, () => a.dateMenu.get_theme_node().get_length('-natural-hpadding') === 30);
    await one('panel-indicator-padding-size', 21, () => icon().get_theme_node().get_horizontal_padding() === 40);
    await one('activities-button', false, () => !a.activities.mapped);
    await one('clock-menu', false, () => !a.dateMenu.mapped);
    await one('clock-menu-position', 2, () => panel._leftBox.contains(a.dateMenu));
    await one('clock-menu-position', 1, () => panel._rightBox.contains(a.dateMenu), 'clock at the right');
    await one('quick-settings', false, () => !a.quickSettings.mapped);
    check('the free area is as it was', area(), before);
    const order = () => ['_leftBox', '_centerBox', '_rightBox'].map(b => panel[b].get_children().map(c => c.get_first_child()?.constructor.name).join());
    const was = order();
    set('clock-menu-position', 2);
    set('clock-menu-position-offset', 1);
    await t.wait(200);
    check('the clock in second place', panel._leftBox.get_children().indexOf(a.dateMenu.container), 1);
    s.reset('clock-menu-position');
    s.reset('clock-menu-position-offset');
    check('everything in its old order', order(), was);

    // Start on the desktop: Ubuntu's own setting, which Fedora doesn't have, is only borrowed.
    if (global.settings.settings_schema.has_key('start-in-overview')) {
        check('starts on the desktop', global.settings.get_boolean('start-in-overview'), false);
        set('startup-status', 1);
        await t.wait(150);
        check('starts in the overview, the system’s setting is given back', global.settings.get_user_value('start-in-overview'), null);
        s.reset('startup-status');
    }

    // The bar comes back: what it takes care of itself is left alone.
    set('panel', false);
    set('panel-size', 60);
    await t.wait(200);
    t.extension.getSettings().reset('parts-off');
    await t.wait(700);
    check('with ActionBar’s bar on, the top bar’s settings do nothing',
        [layoutManager.panelBox.visible, t.view().bar.views.length > 0, area()[3] === screen.height - t.box(global.actionBar.panels[0])[3]], [true, true, true]);
    s.reset('panel');
    s.reset('panel-size');
});
