// Loaded into the test desktop's GNOME Shell (desktop.sh does it after each start): a pointer and keyboard to
// drive, and short names for ActionBar's parts.
{
    const seat = global.stage.get_context().get_backend().get_default_seat();
    const {Clutter, GLib} = {Clutter: imports.gi.Clutter, GLib: imports.gi.GLib};
    const pointer = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const now = () => GLib.get_monotonic_time();
    globalThis.t = {
        wait,
        get bar() {
            return global.actionBar.panels[0].view.bar;
        },
        view: (i = 0) => global.actionBar.panels[i].view,
        button: (i, screen = 0) => global.actionBar.panels[screen].buttons[i],
        set: (key, value) => {
            const {settings} = t.bar.options;
            const type = settings.settings_schema.get_key(key).get_value_type().dup_string();
            settings.set_value(key, new GLib.Variant(type, value));
        },
        reset: key => t.bar.options.settings.reset(key),
        async move(x, y) {
            const [fx, fy] = global.get_pointer();
            for (let i = 1; i <= 6; i++) {
                pointer.notify_absolute_motion(now(), fx + (x - fx) * i / 6, fy + (y - fy) * i / 6);
                await wait(12);
            }
        },
        center: actor => {
            const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
            return [x + w / 2, y + h / 2];
        },
        over: actor => t.move(...t.center(actor)),
        async press(button = 1) {
            pointer.notify_button(now(), button, Clutter.ButtonState.PRESSED);
            await wait(30);
            pointer.notify_button(now(), button, Clutter.ButtonState.RELEASED);
            await wait(60);
        },
        async click(actor, button = 1) {
            await t.over(actor);
            await t.press(button);
        },
        async drag(from, to) {
            await t.over(from);
            pointer.notify_button(now(), 1, Clutter.ButtonState.PRESSED);
            await wait(260);
            await t.move(...to);
            await wait(200);
            await t.move(to[0] + 1, to[1]);
            await wait(100);
            pointer.notify_button(now(), 1, Clutter.ButtonState.RELEASED);
            await wait(400);
        },
        async scroll(step) {
            pointer.notify_discrete_scroll(now(), step < 0 ? Clutter.ScrollDirection.UP : Clutter.ScrollDirection.DOWN,
                Clutter.ScrollSource.WHEEL);
            await wait(80);
        },
        async keys(...names) {
            const vals = names.map(n => Clutter[`KEY_${n}`]);
            for (const k of vals)
                keyboard.notify_keyval(now(), k, Clutter.KeyState.PRESSED);
            await wait(40);
            for (const k of vals.reverse())
                keyboard.notify_keyval(now(), k, Clutter.KeyState.RELEASED);
            await wait(80);
        },
        box: actor => {
            const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
            return [x, y, w, h].map(Math.round);
        },
        windows: () => global.get_window_actors().map(a => a.meta_window).filter(w => !w.skip_taskbar)
            .map(w => ({title: w.title, app: imports.gi.Shell.WindowTracker.get_default().get_window_app(w)?.get_id(),
                min: w.minimized, focus: w.has_focus(), rect: (r => [r.x, r.y, r.width, r.height])(w.get_frame_rect())})),
    };
}
'loaded';
