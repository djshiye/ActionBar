// Loaded into the test desktop's GNOME Shell (desktop.sh does it after each start): a pointer and keyboard to
// drive, and short names for Everbar's parts.
{
    const seat = global.stage.get_context().get_backend().get_default_seat();
    const {Clutter, GLib} = {Clutter: imports.gi.Clutter, GLib: imports.gi.GLib};
    const pointer = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const screen = seat.create_virtual_device(Clutter.InputDeviceType.TOUCHSCREEN_DEVICE);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const now = () => GLib.get_monotonic_time();
    const settings = {};
    globalThis.t = {
        wait,
        get bar() {
            return global.everbar.panels[0].view.bar;
        },
        view: (i = 0) => global.everbar.panels[i].view,
        button: (i, screen = 0) => global.everbar.panels[screen].buttons[i],
        set: (key, value) => {
            const {settings} = t.bar.options;
            const type = settings.settings_schema.get_key(key).get_value_type().dup_string();
            settings.set_value(key, new GLib.Variant(type, value));
        },
        reset: key => t.bar.options.settings.reset(key),
        get extension() {
            return Main.extensionManager.lookup('everbar@djshiye.github.io').stateObj;
        },
        /** The settings of another part: 'window-memory', 'desktop-tweaks' or 'extension-menu'. */
        settingsOf: part => (settings[part] ??= t.extension.getSettings(`org.gnome.shell.extensions.everbar.${part}`)),
        /** Runs a program in the session and waits for it. */
        run: (...args) => new Promise(r => imports.gi.Gio.Subprocess.new(args, 0).wait_async(null, r)),
        async move(x, y) {
            const [fx, fy] = global.get_pointer();
            for (let i = 1; i <= 6; i++) {
                pointer.notify_absolute_motion(now(), fx + (x - fx) * i / 6, fy + (y - fy) * i / 6);
                await wait(12);
            }
        },
        /** Pushes the pointer on by [dx, dy], `times` times, as a hand does that doesn't stop at the edge. */
        async push(dx, dy, times) {
            for (let i = 0; i < times; i++) {
                pointer.notify_relative_motion(now(), dx, dy);
                await wait(16);
            }
        },
        center: actor => {
            const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
            return [x + w / 2, y + h / 2];
        },
        async over(actor) {
            await t.until(() => t.box(actor).every(Number.isFinite), 1000);     // not placed yet
            await t.move(...t.center(actor));
        },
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
        /** Presses the main button on `from`, goes to each of `stops` ([x, y, wait]), and runs `there` before letting go. */
        async carry(from, stops, there = null) {
            await t.move(...from);
            pointer.notify_button(now(), 1, Clutter.ButtonState.PRESSED);
            await wait(260);
            for (const [x, y, ms = 150] of stops) {
                await t.move(x, y);
                await wait(ms);
            }
            await there?.();
            pointer.notify_button(now(), 1, Clutter.ButtonState.RELEASED);
            await wait(400);
        },
        /** Puts a finger down on `from` for `hold` milliseconds, slides it to each of `stops`, and lifts it. */
        async touch(from, stops = [], hold = 60) {
            let [x, y] = from;
            screen.notify_touch_down(now(), 0, x, y);
            await wait(hold);
            for (const [toX, toY] of stops) {
                for (let i = 1; i <= 10; i++) {
                    screen.notify_touch_motion(now(), 0, x + (toX - x) * i / 10, y + (toY - y) * i / 10);
                    await wait(20);
                }
                [x, y] = [toX, toY];
                await wait(150);
            }
            screen.notify_touch_up(now(), 0);
            await wait(400);
        },
        /** Holds keys down while `body` runs. */
        async hold(names, body) {
            const vals = names.map(n => Clutter[`KEY_${n}`]);
            for (const k of vals)
                keyboard.notify_keyval(now(), k, Clutter.KeyState.PRESSED);
            await wait(40);
            await body();
            for (const k of vals.reverse())
                keyboard.notify_keyval(now(), k, Clutter.KeyState.RELEASED);
            await wait(80);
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
        /** Opens windows of a test app (One, Two or Three) and waits for them. */
        async open(app, ...titles) {
            const id = `org.test.${app}`;
            const count = () => global.get_window_actors().filter(a =>
                a.meta_window.gtk_application_id === id && a.meta_window.get_frame_rect().width > 0).length;
            const want = count() + titles.filter(title => !title.startsWith('--')).length;
            GLib.spawn_async(null, ['gjs', '-m', '/src/tests/desktop/container/window.js', id, ...titles], null, GLib.SpawnFlags.SEARCH_PATH, null);
            await t.until(() => count() >= want);
            await wait(250);
        },
        async closeAll() {
            global.get_window_actors().forEach(a => a.meta_window.delete(global.get_current_time()));
            await t.until(() => !t.windows().length);
            await wait(250);
        },
        async until(ready, ms = 6000) {
            for (const end = Date.now() + ms; Date.now() < end; await wait(30)) {
                if (ready())
                    return true;
            }
            return false;
        },
        rect: title => (r => [r.x, r.y, r.width, r.height])(t.window(title).get_frame_rect()),
        window: title => global.get_window_actors().map(a => a.meta_window).find(w => w.title === title),
        focus: () => global.display.focus_window?.title ?? null,
        /** The button of an app (One…) on a screen. */
        app: (name, screen = 0) => global.everbar.panels[screen].buttons.find(b => b.app.get_id() === `org.test.${name}.desktop`),
        /** Runs `body(check)`; answers with the checks that failed, or how many passed. */
        async checks(body) {
            const bad = [];
            let good = 0;
            const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
            const check = (name, got, want = true) => same(got, want) ? good++
                : bad.push(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
            try {
                await body(check);
            } catch (e) {
                bad.push(`${e}\n${e.stack}`);
            }
            return bad.length ? {passed: good, FAILED: bad} : {passed: good};
        },
        windows: () => global.get_window_actors().map(a => a.meta_window).filter(w => !w.skip_taskbar)
            .map(w => ({title: w.title, app: imports.gi.Shell.WindowTracker.get_default().get_window_app(w)?.get_id(),
                min: w.minimized, focus: w.has_focus(), rect: (r => [r.x, r.y, r.width, r.height])(w.get_frame_rect())})),
    };
}
'loaded';
