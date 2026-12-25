// What other extensions put into the bar (Everglass: a gliding highlight, a pane of glass under the previews) gets its place.
t.checks(async check => {
    const St = imports.gi.St;
    await t.closeAll();
    await t.open('One', 'a');
    const guest = (x, y, width, height) => {
        const actor = new St.Widget({reactive: false, width, height});
        if (x || y)
            actor.set_position(x, y);
        return actor;
    };
    const taskbar = global.actionBar.panels[0];
    const highlight = guest(0, 0, 30, 20);
    taskbar.insert_child_at_index(highlight, 0);
    await t.wait(150);
    const [x, y] = t.box(taskbar);
    check('a guest among the apps starts at the corner', t.box(highlight), [x, y, 30, 20]);
    highlight.translation_x = 48;
    check('and can be moved from there', t.box(highlight)[0], x + 48);
    highlight.destroy();

    const popup = Main.layoutManager.uiGroup.get_children().find(c => c.name === 'actionbarPreviews');
    const pane = guest(-10, -10, 400, 300);
    popup.insert_child_below(pane, popup.menu);
    await t.move(960, 300);
    await t.over(t.app('One'));
    await t.until(() => popup.mapped, 3000);
    await t.wait(700);
    const [px, py, pw, ph] = t.box(popup.menu);
    check('a guest under the previews is where it was put', t.box(pane), [px - 10, py - 10, 400, 300]);
    check('and leaves their size alone', [pw, ph], t.box(popup).slice(2));

    // A bar that floats while they are open takes them along.
    const barTop = () => t.box(taskbar.panel)[1];
    const gap = barTop() - (py + ph);
    t.set('panel-top-bottom-margins', 12);
    await t.wait(500);
    const [, y2, , h2] = t.box(popup.menu);
    check('the previews keep their distance to a bar that moves', barTop() - (y2 + h2), gap);
    t.reset('panel-top-bottom-margins');
    pane.destroy();
    await t.closeAll();
});
