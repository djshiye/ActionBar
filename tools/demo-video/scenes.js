// SPDX-License-Identifier: GPL-2.0-or-later
// What the demo video shows. make.sh loads this into the test desktop's GNOME Shell and plays one scene at a time:
// `demo.play('previews')` answers with when the scene began and ended and where it clicked.
//
// Everything runs SLOW times slower than in the video, because GNOME has to paint each picture without a graphics
// card. Times below are the video's.
{
    const {Clutter, GLib, Meta, St} = imports.gi;
    const SLOW = 6;
    const pointer = global.stage.get_context().get_backend().get_default_seat()
        .create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const now = () => GLib.get_monotonic_time();
    const wait = seconds => t.wait(seconds * 1000 * SLOW);
    let clicks = [];

    /** Moves the pointer the way a hand does: off gently, there gently. */
    const move = async (x, y, seconds = 0.6) => {
        const [fromX, fromY] = global.get_pointer(), start = now(), length = seconds * SLOW * 1e6;
        for (let part = 0; part < 1;) {
            part = Math.min(1, (now() - start) / length);
            const eased = part * part * part * (part * (6 * part - 15) + 10);
            pointer.notify_absolute_motion(now(), fromX + (x - fromX) * eased, fromY + (y - fromY) * eased);
            await t.wait(12);
        }
    };
    const over = (actor, seconds) => move(...t.center(actor), seconds);
    const button = down => pointer.notify_button(now(), 1, Clutter.ButtonState[down ? 'PRESSED' : 'RELEASED']);
    const press = async () => {
        clicks.push([now(), ...global.get_pointer().slice(0, 2)]);
        button(true);
        await wait(0.07);
        button(false);
    };
    const app = id => global.actionBar.panels[0].buttons.find(b => b.app.get_id() === `${id}.desktop`);
    const windowsOf = id => app(id).app.get_windows();
    const FILES = 'org.gnome.Nautilus', TERMINAL = 'org.gnome.Ptyxis';
    const place = (window, x, y, w, h) => {
        window.unmaximize();
        window.move_resize_frame(true, x, y, w, h);
    };
    const SETTINGS = 'ActionBar';
    const [TOP, BOTTOM, LEFT, RIGHT] = [484, 539, 594, 642];     // its buttons for the bar's edge
    /** Where in the settings window something is, from its left upper corner. */
    const inSettings = (x, y) => {
        const r = t.window(SETTINGS).get_frame_rect();
        return [r.x + x, r.y + y];
    };
    const show = (...wanted) => {
        for (const {title} of t.windows()) {
            const window = t.window(title);
            wanted.includes(title) ? window.unminimize() : window.minimize();
        }
        wanted.forEach(title => t.window(title).activate(global.get_current_time()));
    };

    // How the desktop is before each scene. Not in the video. The captions go above the windows.
    const before = {
        previews() {
            place(t.window('Pictures'), 440, 205, 680, 420);
            place(t.window('Home'), 130, 110, 680, 400);
            show('Pictures', 'Home');
            pointer.notify_absolute_motion(now(), 900, 560);
        },
        order() {},
        extensions() {
            pointer.notify_absolute_motion(now(), 900, 660);
        },
        async edges() {
            t.extension.openPreferences();
            await t.until(() => t.window(SETTINGS));
            await t.wait(1500);
            place(t.window(SETTINGS), 240, 110, 800, 548);
            show(SETTINGS);
            pointer.notify_absolute_motion(now(), 1130, 560);
        },
        dock() {},
        async memory() {
            t.window(SETTINGS)?.delete(global.get_current_time());
            await t.until(() => !t.window(SETTINGS));
            place(t.window('Pictures'), 90, 110, 640, 420);
            place(t.window('Terminal'), 750, 210, 470, 330);
            show('Pictures', 'Terminal');
            pointer.notify_absolute_motion(now(), 640, 590);
        },
    };

    const scenes = {
        async previews() {
            await wait(0.7);
            await over(app(FILES), 0.8);
            await wait(1.3);
            const [first, second] = t.bar.previews.popup.list.get_children();
            await over(first, 0.5);
            await wait(1.0);
            await over(second, 0.5);
            await wait(1.1);
            await press();
            await wait(0.9);
        },
        async order() {
            await wait(0.3);
            const from = app(TERMINAL), to = app('org.gnome.SystemMonitor');
            const [x, y] = t.center(to);
            await over(from, 0.6);
            await wait(0.15);
            button(true);
            const [fromX, fromY] = global.get_pointer();
            await move(fromX + 14, fromY, 0.06);         // or holding the button opens the menu
            await move(x + 14, y, 1.1);
            await wait(0.3);
            button(false);
            await wait(0.9);
        },
        async extensions() {
            const button = Main.panel.statusArea['actionbar-extensions'];
            await wait(0.3);
            await over(button, 0.7);
            await press();
            await t.until(() => button.menu.isOpen);
            await wait(0.8);
            const places = button._list.get_children().find(row => row.label.text.startsWith('Places'));
            await over(places._switch, 0.6);
            for (let i = 0; i < 2; i++) {       // on: it comes to the bar's left side, and off
                await press();
                await wait(1.2);
            }
            await over(button, 0.5);
            await press();
            await wait(0.5);
        },
        async edges() {
            await wait(0.4);
            for (const x of [LEFT, TOP, RIGHT, BOTTOM]) {
                await move(...inSettings(x, 346), 0.45);
                await press();
                await wait(0.95);
            }
        },
        async dock() {
            await wait(0.3);
            await move(...inSettings(647, 461), 0.6);
            await press();
            await wait(0.7);
            t.set('panel-top-bottom-margins', 8);
            t.set('global-border-radius', 3);
            await wait(1.5);
        },
        async memory() {
            await wait(0.4);
            const [window] = windowsOf(TERMINAL);
            const r = window.get_frame_rect();
            await move(r.x + r.width - 24, r.y + 23, 0.7);
            await press();
            await wait(0.8);
            await over(app(TERMINAL), 0.7);
            await press();
            await t.until(() => windowsOf(TERMINAL).length, 20000);
            await wait(1.8);
        },
    };

    globalThis.demo = {
        SLOW,
        scenes: Object.keys(scenes),
        /** For the pictures: the settings window, and where it is. */
        async showSettings() {
            St.Settings.get().slow_down_factor = 1;
            await before.edges();
            place(t.window(SETTINGS), 210, 6, 860, 660);
            await t.wait(2500);
            const {x, y, width, height} = t.window(SETTINGS).get_frame_rect();
            return JSON.stringify([x, y, width, height]);
        },
        /** For the pictures: the desktop with the previews of an app open. */
        async showPreviews() {
            t.window(SETTINGS)?.delete(global.get_current_time());
            await t.until(() => !t.window(SETTINGS));
            await before.previews();
            await t.wait(800);
            await t.over(app(FILES));
            await t.until(() => t.bar.previews.popup.visible);
            await t.wait(1200);
        },
        async ready(name) {
            const settings = St.Settings.get();
            settings.slow_down_factor = 1;
            await before[name]();
            await t.wait(1200);
            settings.slow_down_factor = SLOW;
        },
        async play(name) {
            clicks = [];
            const start = now();
            await scenes[name]();
            return JSON.stringify({name, slow: SLOW, start, end: now(), clicks});
        },
        /** Once, before the first scene. */
        async prepare() {
            const settings = St.Settings.get();
            if (!settings.enable_animations)
                settings.uninhibit_animations();        // GNOME leaves them out without a graphics card
            // Not part of a normal desktop: the sign that this one lets tests drive it.
            const {quickSettings, screenRecording, screenSharing} = Main.panel.statusArea;
            quickSettings._unsafeMode?.hide();
            // Nor is the mark for this recording. It would come back each time by itself.
            for (const mark of [screenRecording, screenSharing].filter(Boolean))
                mark.container.opacity = mark.container.width = 0;
            // GNOME's own extensions are left out of the list at first. They are all there is here.
            t.settingsOf('extension-menu').set_strv('ignore-list', []);
            // How long the bar waits is in real time.
            t.set('leave-timeout', 100 * SLOW);
            t.set('enter-peek-mode-timeout', 500 * SLOW);
            // The scenes take minutes, the video doesn't.
            const clock = Main.panel.statusArea.dateMenu._clockDisplay;
            const still = () => clock.text !== demo.time && (clock.text = demo.time);
            clock.connect('notify::text', still);
            still();
        },
        time: 'Dec 25  10:24',
    };
}
'loaded';
