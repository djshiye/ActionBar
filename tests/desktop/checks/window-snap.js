// Window snapping: corners, zones, keys, and GNOME's own halves beside them.
t.checks(async check => {
    const s = t.settingsOf('window-snap');
    const reset = () => s.settings_schema.list_keys().forEach(k => s.reset(k));
    reset();
    await t.closeAll();
    await t.open('One', 'w');
    const w = () => t.window('w');
    const start = async () => {
        if (w().get_maximize_flags())
            w().unmaximize();
        await t.wait(400);
        w().move_resize_frame(true, 700, 300, 520, 360);
        await t.wait(500);
    };
    const title = () => {
        const [x, y, width] = t.rect('w');
        return [x + width / 2 - 100, y + 16];
    };
    const area = Main.layoutManager.getWorkAreaForMonitor(0);
    const right = area.x + area.width, bottom = area.y + area.height;
    const half = [area.width / 2, area.height / 2];
    const preview = () => Main.wm._tilePreview?._showing ? [Main.wm._tilePreview._rect.width, Main.wm._tilePreview._rect.height] : null;

    const corners = [['top left', 3, 3, 0, 0], ['top right', right - 3, 3, 1, 0], ['bottom left', 3, 1077, 0, 1], ['bottom right', right - 3, 1077, 1, 1]];
    for (const [name, x, y, i, j] of corners) {
        await start();
        let shown = null;
        await t.carry(title(), [[960, 500], [x, y, 700]], () => (shown = preview()));
        await t.wait(500);
        check(`${name}: shown before`, shown, half);
        check(`${name}`, t.rect('w'), [area.x + i * half[0], area.y + j * half[1], ...half]);
        check(`${name}: nothing left over`, preview(), null);
    }
    // Pulled out again: its old size, under the pointer.
    await t.carry(title(), [[900, 400, 300]]);
    await t.wait(500);
    check('pulled out: its old size', t.rect('w').slice(2), [520, 360]);
    const [x] = t.rect('w');
    check('under the pointer', x < 900 && x + 520 > 900);

    // GNOME's own.
    await start();
    await t.carry(title(), [[960, 500], [2, 540, 700]]);
    await t.wait(500);
    check('the side is GNOME’s half', t.rect('w'), [area.x, area.y, half[0], area.height]);
    await start();
    await t.carry(title(), [[960, 500], [960, 0, 700]]);
    await t.wait(500);
    check('the top is GNOME’s full size', w().is_maximized());
    await start();
    s.set_boolean('corners', false);
    await t.carry(title(), [[960, 500], [right - 3, 1077, 500]]);
    await t.wait(400);
    check('no corners if they are off', t.rect('w').slice(2).join() !== half.join());
    s.reset('corners');

    // Straight from full size into a corner.
    w().maximize();
    await t.wait(400);
    await t.carry([700, 16], [[960, 500], [3, 3, 700]]);
    await t.wait(500);
    check('from full size into a corner', t.rect('w'), [area.x, area.y, ...half]);

    // Zones.
    s.set_string('layout', 'thirds');
    s.set_int('gap', 12);
    await start();
    let zones = 0;
    const count = () => global.window_group.get_children().flatMap(c => c.get_children()).filter(c => c.style_class === 'everbar-zone').length;
    await t.hold(['Control_L'], () => t.carry(title(), [[1000, 500], [1600, 600, 400]], () => (zones = count())));
    await t.wait(500);
    check('zones while Ctrl is down', zones, 3);
    check('dropped in the third', t.rect('w'), [12 + 2 * 636, area.y + 12, 624, area.height - 24]);
    check('zones are gone', count(), 0);

    // Escape.
    await start();
    const before = t.rect('w');
    await t.carry(title(), [[960, 500], [3, 3, 500]], () => t.keys('Escape'));
    await t.wait(500);
    check('Escape: back where it was', t.rect('w'), before);

    // Keys.
    w().activate(global.get_current_time());
    await t.keys('Super_L', 'Control_L', 'Right');
    await t.wait(400);
    check('next zone', t.rect('w')[0], 12);
    await t.keys('Super_L', 'Control_L', 'Right');
    await t.wait(400);
    check('and the next', t.rect('w')[0], 12 + 636);
    await t.keys('Super_L', 'Control_L', 'Left');
    await t.wait(400);
    check('and back', t.rect('w')[0], 12);
    s.reset('gap');
    w().maximize();
    await t.wait(400);
    await t.keys('Super_L', 'Control_L', 'k');
    await t.wait(500);
    check('a quarter with keys, from full size', [t.rect('w'), w().is_maximized()], [[...half, ...half].map((n, i) => i === 1 ? area.y + n : n), false]);
    reset();
    await t.closeAll();
});
