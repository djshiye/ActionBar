// What the rest of the session needs from ActionBar: nothing that can hang GNOME, and word when the bar comes or goes.
t.checks(async check => {
    const uuid = 'actionbar@djshiye.github.io';
    // GNOME Shell can hang when a settings object is dropped while a setting changes, so they are kept.
    const first = t.bar.options.settings;
    await Main.extensionManager.disableExtension(uuid);
    await t.until(() => !global.actionBar);
    await Main.extensionManager.enableExtension(uuid);
    await t.until(() => global.actionBar?.panels.length);
    check('the same settings after off and on', t.bar.options.settings === first);

    // Everglass and Spawn look for bars when GNOME says that an extension changed.
    const told = [];
    const id = Main.extensionManager.connect('extension-state-changed',
        (_m, ext) => told.push(`${ext.uuid} ${global.actionBar?.panels.length > 0}`));
    first.set_strv('parts-off', ['bar']);
    await t.wait(300);
    first.set_strv('parts-off', ['bar', 'window-memory']);
    await t.wait(300);
    first.reset('parts-off');
    await t.wait(300);
    Main.extensionManager.disconnect(id);
    check('others hear that the bar goes and comes back', told, [`${uuid} false`, `${uuid} true`]);
});
