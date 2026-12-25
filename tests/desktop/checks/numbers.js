// Choosing a window with the number keys, numbers per app, badges, and the news they stand for.
t.checks(async check => {
    const {Gio, GLib} = imports.gi;
    const MessageTray = await import('resource:///org/gnome/shell/ui/messageTray.js');
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'a', 'b', 'c');
    await t.open('Two', 'd');
    const {previews, hotkeys} = t.bar;
    const at = name => String(t.view().taskbar.buttons.findIndex(b => b.app.get_name() === name) + 1);
    const key = names => t.keys(...names);
    t.set('hot-keys', true);
    t.set('shortcut-previews', true);
    await t.wait(300);

    const marked = () => previews.popup.list.get_children().filter(p => p.has_style_pseudo_class('chosen')).map(p => p.window.title);
    const seen = [];
    await t.hold(['Super_L'], async () => {
        for (let i = 0; i < 3; i++) {
            await key([at('One')]);
            await t.wait(250);
            seen.push(...marked(), t.focus());
        }
    });
    check('Super+number goes through the previews', seen.filter((_x, i) => i % 2 === 0).sort(), ['a', 'b', 'c']);
    check('while the window in front stays', seen.filter((_x, i) => i % 2), ['d', 'd', 'd']);
    await t.wait(400);
    check('letting go opens the marked one', [t.focus(), previews.button], [seen[4], null]);
    t.reset('shortcut-previews');

    t.set('group-apps', false);
    t.set('hotkeys-overlay-combo', 'ALWAYS');
    await t.wait(400);
    const numbers = () => hotkeys._labels.map(l => l.text);
    check('not grouped: a number for each app, not for each window', numbers().length,
        new Set(t.view().taskbar.buttons.map(b => b.app)).size);
    t.reset('hotkeys-overlay-combo');
    t.reset('group-apps');
    t.reset('hot-keys');
    await t.wait(300);

    // News: a badge until the person looks.
    t.window('d').activate(global.get_current_time());
    await t.wait(200);
    const {app} = t.app('One');
    const source = new MessageTray.Source({title: 'One', iconName: 'mail-unread-symbolic'});
    source.app = app;
    Main.messageTray.add(source);
    const tell = () => source.addNotification(new MessageTray.Notification({source, title: 'Hello', body: 'news'}));
    const badge = () => t.app('One')._badge?.text ?? null;
    tell();
    tell();
    await t.wait(300);
    check('two notifications', badge(), '2');
    t.window('a').activate(global.get_current_time());
    await t.wait(300);
    check('none once the app is in front', badge(), null);
    t.window('d').activate(global.get_current_time());
    await t.wait(300);
    check('nor after it', badge(), null);
    tell();
    await t.wait(300);
    check('a new one counts from one', badge(), '1');

    const owner = () => Gio.DBus.session.call_sync('org.freedesktop.DBus', '/', 'org.freedesktop.DBus', 'NameHasOwner',
        new GLib.Variant('(s)', ['com.canonical.Unity']), null, 0, -1, null).deepUnpack()[0];
    check('apps find someone who shows their numbers', owner());

    // The hidden bar and the same news.
    t.set('intellihide', true);
    t.set('intellihide-show-on-notification', true);
    t.set('intellihide-hide-from-windows', false);
    await t.move(960, 300);
    const {hiding} = t.view();
    check('the bar hides', await t.until(() => !hiding._shown, 4000));
    tell();
    await t.wait(300);
    check('one more notification brings it out', hiding._shown);
    hiding.release(4);
    await t.until(() => !hiding._shown, 4000);
    const gnome = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
    gnome.set_boolean('show-banners', false);
    await t.wait(200);
    tell();
    await t.wait(300);
    check('not while people don\'t want to be disturbed', hiding._shown, false);
    gnome.reset('show-banners');
    source.destroy();
    for (const name of ['intellihide', 'intellihide-show-on-notification', 'intellihide-hide-from-windows'])
        t.reset(name);
    await t.closeAll();
});
