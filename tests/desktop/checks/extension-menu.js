// The extension menu: what it lists, what its clicks and keys do, and that it stays open while extensions come and go.
t.checks(async check => {
    const {Gio, GLib} = imports.gi;
    const manager = Main.extensionManager;
    await t.until(() => t.extension);
    const s = t.settingsOf('extension-menu');
    const folder = `${GLib.get_user_data_dir()}/gnome-shell/extensions`;
    const button = () => Main.panel.statusArea['actionbar-extensions'];
    const menu = () => button().menu;
    const rows = () => button()._list.get_children().filter(row => row.visible);
    const names = () => rows().map(row => row.label.text).filter(name => name.startsWith('Test'));
    const row = name => rows().find(r => r.label.text === name);
    const tool = key => button()._toolOf[key];
    const isOn = uuid => manager.lookup(uuid)?.state === 1;
    const focus = () => global.stage.key_focus;
    const settle = () => t.wait(250);
    const open = async () => {
        if (!menu().isOpen)
            await t.click(button());
        await t.until(() => menu().isOpen);
        await t.wait(400);
    };

    const make = async (id, name, more = {}, code = '') => {
        const uuid = `${id}@test`;
        const dir = Gio.File.new_for_path(`${folder}/${uuid}`);
        GLib.mkdir_with_parents(dir.get_path(), 0o755);
        const metadata = {uuid, name, 'description': 'x', 'shell-version': ['51'], 'url': 'https://example.org', ...more};
        GLib.file_set_contents(`${dir.get_path()}/metadata.json`, JSON.stringify(metadata));
        GLib.file_set_contents(`${dir.get_path()}/extension.js`, `export default class {enable() {${code}} disable() {}}`);
        if (id !== 'b')
            GLib.file_set_contents(`${dir.get_path()}/prefs.js`, '');
        await manager.loadExtension(manager.createExtensionObject(uuid, dir, id === 'sys' ? 1 : 2));
    };
    const all = ['a', 'b', 'late', 'bad', 'sys', 'old'].map(id => `${id}@test`);
    for (const uuid of all)
        manager.disableExtension(uuid);
    await make('a', 'Test Apple');
    await make('b', 'Test Berry', {url: 'file:///etc/passwd'});
    await make('bad', 'Test Broken', {}, 'throw new Error("on purpose");');
    await make('sys', 'Test System');
    s.set_strv('ignore-list', ['b@test']);

    // ---- the list
    await open();
    check('it opens with a click', menu().isOpen);
    check('by name, without the hidden one', names(), ['Test Apple', 'Test Broken', 'Test System']);
    check('the search box has the keyboard', button()._entry.contains(focus()));

    await t.click(row('Test Apple').label);
    await t.until(() => isOn('a@test'));
    await settle();
    check('a click turns it on, and the menu stays', [isOn('a@test'), row('Test Apple').state, menu().isOpen], [true, true, true]);
    await t.click(row('Test Broken')._switch);
    await settle();
    check('one with an error says so', [row('Test Broken')._note.text, row('Test Broken').state], ['Error', true]);
    await t.click(row('Test Broken')._switch);
    await settle();
    check('and can be turned off', manager.lookup('bad@test').enabled, false);

    await make('late', 'Test Late');
    await settle();
    check('a new one shows up while the menu is open', names().includes('Test Late'));
    manager.lookup('late@test').hasUpdate = true;
    manager.emit('extension-state-changed', manager.lookup('late@test'));
    await settle();
    check('an update is named', row('Test Late')._note.text, 'Update ready');

    // ---- the tools
    await t.over(tool('remove-button'));
    await t.wait(700);
    const tip = () => Main.layoutManager.uiGroup.get_children().find(c => c.text === 'Remove extensions');
    check('a tool’s name shows', !!tip());
    s.set_boolean('enable-tooltip', false);
    await t.move(960, 300);
    await t.over(tool('remove-button'));
    await t.wait(700);
    check('unless that is off', !!tip(), false);
    s.reset('enable-tooltip');

    await t.click(tool('filter-button'));
    check('the hidden ones show', [names().includes('Test Berry'), row('Test Berry').label.opacity], [true, 140]);
    await t.click(tool('filter-button'));
    check('and hide', names().includes('Test Berry'), false);

    await t.click(tool('ignore-button'));
    check('choosing: all, without switches', [names().includes('Test Berry'), row('Test Apple')._switch.mapped], [true, false]);
    await t.click(row('Test Apple').label);
    await t.click(row('Test Berry').button);
    await settle();
    check('a click hides or lists', s.get_strv('ignore-list'), ['a@test']);
    check('and turns nothing off', isOn('a@test'));
    menu().close();
    await settle();
    await open();
    check('after closing it lists as usual', [names().includes('Test Apple'), row('Test Berry')._switch.mapped], [false, true]);
    s.set_strv('ignore-list', []);
    await settle();
    check('nothing hidden, no tool for it', tool('filter-button').visible, false);

    await t.click(tool('remove-button'));
    await settle();
    check('bins, but not for the system’s own', [row('Test Apple').button.child.icon_name, row('Test System').button.reactive,
        row('Test System')._note.text], ['user-trash-symbolic', false, 'System']);
    await t.click(row('Test Late').button);
    await t.wait(500);
    const dialog = () => button()?._dialog;
    check('it asks first', [!!dialog(), menu().isOpen, !!manager.lookup('late@test')], [true, false, true]);
    await t.keys('Escape');
    await t.until(() => !dialog());
    check('Esc keeps it', !!manager.lookup('late@test'));
    await open();
    await t.click(row('Test Late').button);
    await t.wait(500);
    await t.click(dialog().buttonLayout.get_children()[1]);
    await t.until(() => !manager.lookup('late@test'));
    await t.until(() => Main.modalCount === 0);
    check('Remove removes it', [!!manager.lookup('late@test'), GLib.file_test(`${folder}/late@test`, GLib.FileTest.EXISTS)], [false, false]);

    s.set_boolean('homepage-button', true);
    await open();
    await t.click(tool('homepage-button'));
    await settle();
    check('websites, if it is one', [row('Test Apple').button.reactive, row('Test Berry').button.reactive], [true, false]);
    await t.click(tool('homepage-button'));
    check('and back to settings', [s.get_uint('button-icon'), row('Test Apple').button.reactive, row('Test Berry').button.reactive], [0, true, false]);

    // ---- one that this GNOME won't run
    await make('old', 'Test Old With Quite A Long Name', {'shell-version': ['45']});
    await settle();
    const old = () => row('Test Old With Quite A Long Name');
    await t.click(old().label);
    await settle();
    check('one for another GNOME can’t be turned on', [manager.lookup('old@test').enabled, old().state, menu().isOpen], [false, false, true]);
    check('its badge can be read', [old()._note.text, old()._note.clutter_text.get_layout().is_ellipsized(),
        old().label.clutter_text.get_layout().is_ellipsized()], ['Not for this GNOME', false, true]);

    // ---- the keyboard
    await t.over(tool('remove-button'));
    await t.until(() => tip(), 1500);
    await t.keys('a');
    check('typing takes a tool’s name away', !!tip(), false);
    await t.keys('Escape');
    await settle();
    row('Test Apple').grab_key_focus();
    await t.keys('Right');
    check('Right goes to the button in the row', [row('Test Apple').button.has_key_focus(), menu().isOpen], [true, true]);
    await t.keys('Right');
    check('and no further', [row('Test Apple').button.has_key_focus(), menu().isOpen], [true, true]);
    await t.keys('Left');
    check('Left goes back', row('Test Apple').has_key_focus());
    await t.keys('Tab');
    check('Tab goes there too', row('Test Apple').button.has_key_focus());
    await t.keys('Down');
    check('Down goes on to the next row', rows()[rows().indexOf(row('Test Apple')) + 1].contains(focus()));
    row('Test Berry').grab_key_focus();
    await t.keys('Right');
    await settle();
    check('Right on a row without a button stays there', [row('Test Berry').has_key_focus(), menu().isOpen], [true, true]);
    button()._entry.grab_key_focus();
    await t.keys('b');
    await t.keys('e');
    await t.keys('r');
    await settle();
    check('typing searches', [button()._entry.text, names()], ['ber', ['Test Berry']]);
    await t.keys('Return');
    await t.until(() => isOn('b@test'));
    check('Enter turns the first one on', isOn('b@test'));
    await t.keys('Escape');
    await settle();
    check('Esc clears the search first', [button()._entry.text, menu().isOpen], ['', true]);
    await t.keys('Down');
    check('Down goes to the list', rows()[0].has_key_focus());
    await t.keys('a');
    await t.keys('p');
    check('typing goes on from there', [button()._entry.text, button()._entry.contains(focus())], ['ap', true]);
    await t.keys('BackSpace');
    await t.keys('BackSpace');
    await t.hold(['Shift_R'], () => t.keys('b'));
    await settle();
    check('a capital letter is just that', [button()._entry.text.toLowerCase(), button()._withHidden], ['b', false]);
    await t.keys('Shift_R');
    check('right Shift shows the hidden ones', button()._withHidden);
    await t.keys('Control_R');
    check('right Ctrl chooses', button()._isChoosing);
    await t.keys('Control_R');
    await t.keys('Escape');
    await t.hold(['Alt_L'], () => t.keys('2'));
    await settle();
    check('Alt+2 presses the second tool', s.get_uint('button-icon'), 1);
    s.reset('button-icon');
    for (const key of ['t', 'e', 's', 't', 'Control_L'])
        await t.keys(key);
    await settle();
    check('left Ctrl presses the button beside it', menu().isOpen, false);

    // ---- others that come and go
    const uuid = 'actionbar@djshiye.github.io';
    const order = manager._extensionOrder;
    order.splice(order.indexOf('b@test'), 1);
    order.unshift('b@test');
    await open();
    await t.keys('t');
    await t.keys('e');
    await settle();
    const before = button();
    await t.click(row('Test Berry').label);
    await t.until(() => !isOn('b@test') && button() !== before && menu().isOpen);
    await t.wait(400);
    check('GNOME restarted ActionBar', button() !== before);
    check('the menu is open again, as it was', [menu().isOpen, button()._entry.text, row('Test Berry').state], [true, 'te', false]);
    menu().close();
    await settle();

    const main = t.bar.options.settings;
    main.set_strv('parts-off', ['extension-menu']);
    await settle();
    check('its switch takes it off the bar', [!!button(), !!global.actionBar], [false, true]);
    main.reset('parts-off');
    await settle();
    check('and puts it back, closed', [!!button(), menu().isOpen], [true, false]);
    main.set_string('panel-positions', '{"0":"LEFT"}');
    await t.wait(500);
    await open();
    const [x, y, w, h] = t.box(menu().actor);
    check('it fits beside a bar at the side', x >= 0 && y >= 0 && x + w <= global.screen_width && y + h <= global.screen_height);
    check('its button there is as high as on GNOME’s own bar', t.box(button())[3] >= 32);
    main.reset('panel-positions');
    await t.wait(500);
    check('it closes when the bar goes to another edge', menu().isOpen, false);
    await settle();

    manager.disableExtension(uuid);
    await t.until(() => !global.actionBar);
    await t.wait(300);
    check('nothing is left when ActionBar is off', [!!button(), Main.layoutManager.uiGroup.get_children()
        .some(c => c.has_style_class_name?.('actionbar-extensions'))], [false, false]);
    manager.enableExtension(uuid);
    await t.until(() => global.actionBar?.panels.length && button());

    for (const key of s.settings_schema.list_keys())
        s.reset(key);
    for (const id of all) {
        manager.disableExtension(id);
        await t.wait(100);
        const extension = manager.lookup(id);
        if (extension)
            await manager.unloadExtension(extension);
        await t.run('rm', '-rf', `${folder}/${id}`);
    }
});
