// SPDX-License-Identifier: GPL-2.0-or-later
// Check 00: ActionBar starts cleanly and renders a visible bar on stock GNOME Shell 51.2
// (without patching org.gnome.shell to add a start-in-overview key).
// Run via tests/bar/run_all.sh (stock session) or tests/desktop/desktop.sh run tests/bar/checks/00-stock-startup.js
t.checks(async check => {
    const uuid = 'actionbar@djshiye.github.io';
    const hasStartKey = global.settings.settings_schema.has_key('start-in-overview');

    Main.extensionManager.enableExtension(uuid);
    await t.until(() => Main.extensionManager.lookup(uuid)?.state === 1, 5000);
    await t.wait(600);

    const ext = Main.extensionManager.lookup(uuid);
    check('extension reaches ACTIVE state', ext?.state, 1);

    // [KNOWN BUG BUG-1] On stock Fedora 45 / GNOME Shell 51.2, org.gnome.shell has no
    // start-in-overview key, so bar/overview.js:84 throws and Bar never starts.
    const started = Boolean(global.actionBar && global.actionBar.panels.length > 0);
    check('[KNOWN BUG BUG-1] bar starts and creates visible panel(s) on stock GNOME 51.2' +
        ` (org.gnome.shell has start-in-overview=${hasStartKey})`, started, true);

    if (started) {
        const panelBox = global.actionBar.panels[0].panelBox;
        const [x, y, w, h] = t.box(panelBox);
        const mon = Main.layoutManager.primaryMonitor;
        check('bar is visibly placed at bottom of primary monitor',
            [panelBox.visible, x, y, w, h],
            [true, mon.x, mon.y + mon.height - 48, mon.width, 48]);
    }
});
