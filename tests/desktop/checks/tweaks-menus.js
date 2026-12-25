// Desktop tweaks: what is in the clock's menu and the quick settings.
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

    // With ActionBar's bar on.
    const a = Main.panel.statusArea;
    const inMenu = (menu, actor) => async () => {
        menu.open();
        await t.wait(350);
        const hidden = !actor().mapped;
        menu.close();
        await t.until(() => Main.modalCount === 0);
        return hidden;
    };
    const {menu: clock} = a.dateMenu;
    const {menu: quick} = a.quickSettings;
    await t.closeAll();
    await one('power-icon', false, () => !a.quickSettings._system.mapped);
    await one('calendar', false, inMenu(clock, () => a.dateMenu._calendar));
    // Without a calendar, clocks, weather and a real screen GNOME leaves these out by itself.
    for (const [key, actor] of [['world-clock', a.dateMenu._clocksItem], ['weather', a.dateMenu._weatherItem],
        ['events-button', a.dateMenu._eventsItem], ['quick-settings-night-light', a.quickSettings._nightLight.quickSettingsItems[0]],
        ['quick-settings-backlight', a.quickSettings._backlight.quickSettingsItems[0]],
        ['quick-settings-airplane-mode', a.quickSettings._rfkill.quickSettingsItems[0]]]) {
        const {visible} = actor;
        actor.visible = true;
        await one(key, false, () => !actor.visible);
        actor.visible = visible;
    }
    const y = actor => t.box(actor)[1];
    await one('invert-calendar-column-items', true, async () => {
        clock.open();
        await t.wait(350);
        const turned = y(a.dateMenu._calendar) < y(a.dateMenu._date);
        clock.close();
        await t.until(() => Main.modalCount === 0);
        return turned;
    });
    for (const [key, name] of [['dark-mode', '_darkMode'], ['do-not-disturb', '_doNotDisturb']])
        await one(`quick-settings-${key}`, false, inMenu(quick, () => a.quickSettings[name].quickSettingsItems[0]));
    const {_indicator: dot} = a.dateMenu;
    dot.visible = false;
    set('panel-notification-icon', false);
    await t.wait(150);
    dot.visible = true;
    check('GNOME shows it, and it stays hidden', dot.visible, false);
    s.reset('panel-notification-icon');
    await t.wait(150);
    check('it is there when the tweak goes', dot.visible);
    dot.visible = false;
    await one('accessibility-menu', false, () => !a.a11y.container.visible);
    await one('keyboard-layout', false, () => !a.keyboard.container.visible);
});
