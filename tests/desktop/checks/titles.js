// A button for each window: titles on a full bar, on a bar at the side, with larger text, and dialogs.
t.checks(async check => {
    await t.closeAll();
    await t.move(960, 300);
    await t.open('One', 'Icon only', 'Icon too');
    check('out of the box: just icons', t.view().taskbar.buttons.map(b => b._title ?? null).every(title => title === null));
    t.set('group-apps', false);
    await t.wait(400);
    check('also with an icon for each window', t.view().taskbar.buttons.filter(b => b.window).map(b => b._title ?? null), [null, null]);
    t.reset('group-apps');
    await t.closeAll();

    let reads = 0;
    const count = () => reads++;
    t.bar.apps._listeners.add(count);
    await t.open('One', 'Early', '--late');
    await t.wait(300);
    check('a new window: the bar looks at its apps again', reads > 0);
    reads = 0;
    await t.until(() => t.window('Late'));
    await t.wait(300);
    check('another title is no reason to', [t.window('Late')?.title, reads], ['Late', 0]);
    t.window('Late').notify('wm-class');
    await t.wait(200);
    check('a window that now says it is of another app is', reads > 0);
    t.bar.apps._listeners.delete(count);
    await t.closeAll();
    t.set('show-window-titles', true);
    await t.open('One', 'Short', 'A title that is far too long to fit on any button of the bar');
    await t.wait(300);
    const buttons = () => t.view().taskbar.buttons.filter(b => b.window);
    const width = b => t.box(b)[2];
    check('with room, fixed width', buttons().map(width).every(w => w === width(buttons()[0])));
    t.set('group-apps-use-fixed-width', false);
    await t.wait(300);
    check('or as wide as the title', width(buttons()[0]) < width(buttons()[1]));
    t.reset('group-apps-use-fixed-width');

    await t.open('Two', ...Array.from({length: 14}, (_, i) => `Another long window title ${i}`));
    await t.wait(400);
    const {taskbar} = t.view();
    check('a full bar: every window still has its button in sight', [taskbar.overflows, buttons().length], [false, 16]);
    check('and all inside the taskbar', buttons().every(b =>
        t.box(b)[0] >= t.box(taskbar)[0] && t.box(b)[0] + t.box(b)[2] <= t.box(taskbar)[0] + t.box(taskbar)[2] + 1));
    check('icons keep their size', new Set(buttons().map(b => t.box(b._iconContainer)[2])).size, 1);
    await t.closeAll();

    await t.open('One', 'Alpha', 'Beta');
    t.set('panel-position', 'LEFT');
    await t.wait(600);
    const label = t.bar.options.get('group-apps-label-max-width');
    check('at the side the bar makes room for titles', t.box(t.view().panelBox)[2], 48 + label + 8);
    check('and shows them', buttons().map(b => b._title?.text), ['Alpha', 'Beta']);
    const x = b => t.box(b._iconContainer)[0];
    check('icons in one column', new Set(taskbar.buttons.map(x)).size, 1);
    check('the clock is on one line', t.view()._clock._own.text.split('\n').length, 1);
    t.set('show-window-titles', false);
    await t.wait(600);
    check('grouped, it is narrow again', t.box(t.view().panelBox)[2], 48);
    check('with the time on one line', t.view()._clock._own.text.split('\n').at(-1).length, 5);
    t.reset('panel-position');
    t.set('show-window-titles', true);
    await t.wait(600);

    const {Gio} = imports.gi;
    const gnome = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const high = () => buttons()[0]._title.clutter_text.get_preferred_height(-1)[1];
    const before = high();
    gnome.set_double('text-scaling-factor', 1.5);
    await t.wait(500);
    check('titles follow GNOME\'s text size', high() > before * 1.3);
    gnome.reset('text-scaling-factor');
    await t.wait(400);
    check('and back', high(), before);

    await t.open('One', '--dialog', 'Question');
    await t.wait(300);
    check('the dialog has the keyboard', t.focus(), 'Question');
    const parent = t.window('Question').get_transient_for()?.title;
    check('and its window\'s button shows as the one in front', buttons().filter(b => b.focused).map(b => b.window.title), [parent]);
    t.set('click-action', 'CYCLE-MIN');
    t.set('show-window-previews', false);
    await t.click(buttons().find(b => b.window.title === parent));
    await t.wait(500);
    check('a click minimises the two', t.window(parent).minimized);
    for (const key of ['click-action', 'show-window-previews', 'show-window-titles'])
        t.reset(key);
    await t.closeAll();
});
