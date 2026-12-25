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

    // The bar waits for Dash to Panel, but not for one that GNOME doesn't run.
    const {Gio, GLib} = imports.gi;
    const manager = Main.extensionManager;
    const others = ['dash-to-panel@jderose9.github.com', 'aztaskbar@aztaskbar.gitlab.com'];
    const folderOf = uuid => `${GLib.get_user_data_dir()}/gnome-shell/extensions/${uuid}`;
    const install = async (other, version, code = '') => {
        const folder = folderOf(other);
        GLib.mkdir_with_parents(folder, 0o755);
        GLib.file_set_contents(`${folder}/metadata.json`,
            JSON.stringify({'uuid': other, 'name': 'Stand-in', 'description': 'x', 'shell-version': [version]}));
        GLib.file_set_contents(`${folder}/extension.js`, `export default class {enable() {${code}} disable() {}}`);
        await manager.loadExtension(manager.createExtensionObject(other, Gio.File.new_for_path(folder), 2));
        await t.wait(500);
        return [manager.lookup(other).state, Boolean(global.actionBar)];
    };
    const remove = async other => {
        await manager.unloadExtension(manager.lookup(other));
        await t.run('rm', '-rf', folderOf(other));
        await t.wait(300);
    };
    const enabled = global.settings.get_strv('enabled-extensions');
    global.settings.set_strv('enabled-extensions', [...enabled, ...others]);
    check('one for an older GNOME: the bar is there', await install(others[0], '45'), [4, true]);
    await remove(others[0]);
    check('one that fails: the bar is there', await install(others[1], '51', 'throw new Error("on purpose");'), [3, true]);
    await remove(others[1]);
    check('one that runs: the bar waits', await install(others[0], '51'), [1, false]);
    await remove(others[0]);
    check('and is back when that is gone', Boolean(global.actionBar));
    global.settings.set_strv('enabled-extensions', enabled);
});
