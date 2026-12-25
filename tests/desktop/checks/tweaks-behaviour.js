// Desktop tweaks: windows, switchers, pop-ups and workspaces.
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

    const {Gio, Meta, St} = imports.gi;
    const {AppSwitcherPopup, WindowSwitcherPopup} = await import('resource:///org/gnome/shell/ui/altTab.js');
    await t.closeAll();
    await one('animation', 5, () => Math.abs(St.Settings.get().slow_down_factor - 0.75) < 0.01);
    // GNOME draws without a graphics card here, and turns animations off for that.
    St.Settings.get().uninhibit_animations();
    await one('animation', 0, () => !St.Settings.get().enable_animations, 'animation off');
    await one('ripple-box', false, () => {
        const {_ripples: ripples} = Main.layoutManager.hotCorners.find(Boolean);
        ripples.playAnimation(300, 300);
        const none = !ripples._ripple1.visible;
        ripples._ripple1.hide();
        return none;
    });
    St.Settings.get().inhibit_animations();

    await t.open('One', 'w1');
    await t.open('Two', 'w2');
    await one('window-demands-attention-focus', true, async () => {
        t.window('w2').activate(global.get_current_time());
        await t.wait(200);
        global.display.emit('window-demands-attention', t.window('w1'));
        await t.wait(300);
        const messages = Main.messageTray.getSources().length;
        Main.messageTray.getSources().forEach(source => source.destroy());
        return t.focus() === 'w1' && messages === 0;
    });
    const switcher = async (Popup, find) => {
        const popup = new Popup();
        popup.show(false, 'switch-applications', 0);
        await t.wait(60);
        const result = find(popup);
        popup.destroy();
        await t.wait(100);
        return result;
    };
    await one('alt-tab-icon-size', 128, () => switcher(AppSwitcherPopup, popup => Math.round(popup._items[0]._iconBin.width) === 128));
    await one('alt-tab-window-preview-size', 256, () => switcher(WindowSwitcherPopup, popup => {
        const {width, height} = popup._items[0]._icon.get_first_child();
        const {width: w, height: h} = popup._items[0].window.get_buffer_rect();
        return popup._items[0]._icon.width === 256 && Math.round(width) === 256 && Math.abs(width / height - w / h) < 0.02;
    }));
    await one('alt-tab-small-icon-size', 64, () => switcher(WindowSwitcherPopup, popup =>
        Math.round(popup._items[0]._icon.get_last_child().width) === 64));
    await one('switcher-popup-delay', false, () => switcher(AppSwitcherPopup, popup => popup.opacity === 255));
    await one('window-menu', false, async () => {
        Main.wm._windowMenuManager.showWindowMenuForWindow(t.window('w1'), 0, {x: 800, y: 400, width: 0, height: 0});
        await t.wait(250);
        const none = Main.modalCount === 0;
        await t.keys('Escape');
        await t.until(() => Main.modalCount === 0);
        return none;
    });
    await one('window-menu-take-screenshot-button', false, async () => {
        const {WindowMenu} = await import('resource:///org/gnome/shell/ui/windowMenu.js');
        const menu = new WindowMenu(t.window('w1'), Main.uiGroup);
        const first = menu._getMenuItems()[0].label.text;
        menu.destroy();
        return first === 'Hide';
    });
    await t.closeAll();
    await one('background-menu', false, async () => {
        await t.move(300, 700);
        await t.press(3);
        await t.wait(250);
        const none = Main.modalCount === 0;
        await t.keys('Escape');
        await t.until(() => Main.modalCount === 0);
        return none;
    });
    const {osdWindowManager} = Main;
    const osd = async () => {
        osdWindowManager.showAll(new Gio.ThemedIcon({name: 'audio-volume-high-symbolic'}), null, 0.5, 1);
        await t.wait(250);
        const [osdWindow] = osdWindowManager._osdWindows;
        const result = osdWindow.visible && t.box(osdWindow);
        osdWindowManager.hideAll();
        await t.until(() => !osdWindow.visible);
        return result;
    };
    await one('osd', false, async () => !await osd());
    const isTopLeft = ([x, y]) => x < 300 && y < 300;
    await one('osd-position', 1, async () => isTopLeft(await osd()));
    const count = Main.layoutManager.monitors.length;
    set('osd-position', 1);
    osdWindowManager._osdWindows.pop().destroy();
    osdWindowManager._monitorsChanged();
    Main.layoutManager.emit('monitors-changed');
    check('osd-position: also on a new screen', osdWindowManager._osdWindows.map(w => w.y_align), Array(count).fill(1));
    s.reset('osd-position');
    check('osd-position: and back on all', osdWindowManager._osdWindows.map(w => w.y_align), Array(count).fill(3));
    await one('notification-banner-position', 5, async () => {
        Main.notify('Hello', 'There');
        await t.until(() => Main.messageTray._banner, 2000);
        const start = Main.messageTray._bannerBin.y;
        await t.wait(700);
        const [x, y, w, h] = t.box(Main.messageTray._banner);
        Main.messageTray.getSources().forEach(source => source.destroy());
        await t.until(() => !Main.messageTray._banner, 2000);
        const {primaryMonitor: screen} = Main.layoutManager;
        return x > screen.width / 2 && y > screen.height / 2 && x + w <= screen.width && y + h <= screen.height && start >= 0;
    });
    const manager = global.workspace_manager;
    await one('workspace-wrap-around', true, () => {
        const first = manager.get_workspace_by_index(0);
        const last = manager.get_workspace_by_index(manager.n_workspaces - 1);
        return last !== first && last.get_neighbor(Meta.MotionDirection.RIGHT) === first && first.get_neighbor(Meta.MotionDirection.LEFT) === last;
    });
    await one('workspace-popup', false, async () => {
        await t.keys('Control_L', 'Alt_L', 'Right');
        await t.wait(200);
        const none = !Main.wm._workspaceSwitcherPopup?.visible;
        manager.get_workspace_by_index(0).activate(global.get_current_time());
        await t.until(() => !Main.wm._workspaceSwitcherPopup?.visible, 2000);
        return none;
    });
    await one('looking-glass-width', 5, () => {
        const glass = Main.createLookingGlass();
        glass._resize();
        return Math.round(glass.width) === Math.round(Main.layoutManager.primaryMonitor.width / 2);
    });
    await one('accent-color-icon', true, () => {
        const icon = Main.panel.statusArea.quickSettings._indicators.get_children().flatMap(c => c.get_children()).find(c => c instanceof St.Icon);
        const {red, green, blue} = icon.get_theme_node().get_foreground_color();
        const theme = St.ThemeContext.get_for_stage(global.stage).get_accent_color()[0];
        return [red, green, blue].join() === [theme.red, theme.green, theme.blue].join();
    });
});
