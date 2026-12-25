// SPDX-License-Identifier: GPL-2.0-or-later
// A slider shows what is saved: gjs -m tests/prefs/slider.gjs.js (needs a running Wayland or X session)
import Adw from 'gi://Adw?version=1';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

import {sliderRow} from '../../prefs/rows.js';

Adw.init();
let failed = 0;
const check = (what, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    print(`${ok ? 'ok' : `NOT OK (${JSON.stringify(got)})`} - ${what}`);
    failed += ok ? 0 : 1;
};
function scaleIn(widget) {
    if (widget instanceof Gtk.Scale)
        return widget;
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling()) {
        const found = scaleIn(child);
        if (found)
            return found;
    }
    return null;
}

const saved = [];
const {row, set} = sliderRow({title: 'Length', min: 20, max: 100, step: 5}, value => {
    saved.push(value);
    set(value);
});
const scale = scaleIn(row);
// What GTK asks for when the thumb is dragged or an arrow key is pressed.
const go = to => {
    scale.emit('change-value', Gtk.ScrollType.JUMP, to);
    return [scale.get_value(), saved.at(-1)];
};
set(100);
check('showing a value saves nothing', saved, []);
check('dragged in between, it is where the setting is', go(72), [70, 70]);
check('an arrow key goes one step', go(75), [75, 75]);
check('it reaches the end', go(98), [100, 100]);
set(70);
set(71);
check('a value between the steps is shown', scale.get_value(), 71);
set(70);
check('and a small change back too', scale.get_value(), 70);
System.exit(failed ? 1 : 0);
