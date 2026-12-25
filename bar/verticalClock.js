// SPDX-License-Identifier: GPL-2.0-or-later
// On a bar at the side of the screen, "Fri 25 Dec 14:05" doesn't fit next to itself: one part per line.
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {clockLayouts} from './clockText.js';

/** Writes `text` on `label` in as few lines as fit on a bar `room` stage pixels wide. */
export function writeClock(label, text, room) {
    const key = `${text}/${room}`;
    if (label._written === key || !label.get_stage())
        return;
    label._written = key;
    const layouts = clockLayouts(text).map(lines => lines.join('\n'));
    for (const lines of layouts) {
        label.text = lines;
        if (label.get_preferred_width(-1)[1] <= room)
            return;
    }
}

export class VerticalClock {
    constructor(statusArea, view) {
        this._view = view;
        const menu = statusArea.dateMenu;
        this._label = menu?._clockDisplay;
        this._boxes = [];
        const indicators = statusArea.quickSettings?._indicators;
        if (indicators)
            this._stand(indicators);
        const box = this._label?.get_parent();
        if (!box)
            return;
        this._stand(box);
        this._own = new St.Label({style_class: 'clock actionbar-vertical-clock', x_align: Clutter.ActorAlign.CENTER});
        this._own.clutter_text.set({
            line_alignment: Pango.Alignment.CENTER, ellipsize: Pango.EllipsizeMode.NONE,
        });
        box.insert_child_above(this._own, this._label);
        this._label.hide();
        this._id = this._label.connect('notify::text', () => this.update());
        this._own.connect('style-changed', () => {
            this._own._written = null;
            this.update();
        });
        this._gone = this._label.connect('destroy', () => {
            this._label = null;
            this._own = null;
        });
        this.update();
    }

    _stand(box) {
        box.orientation = Clutter.Orientation.VERTICAL;
        box.add_style_class_name('actionbar-vertical');
        this._boxes.push(box);
        for (const child of box.get_children()) {
            if (child instanceof St.BoxLayout)
                this._stand(child);
        }
    }

    update() {
        if (this._own)
            writeClock(this._own, this._label.text, this._view.clockRoom);
    }

    destroy() {
        for (const box of this._boxes) {
            box.orientation = Clutter.Orientation.HORIZONTAL;
            box.remove_style_class_name('actionbar-vertical');
        }
        if (this._own) {
            this._label.disconnect(this._id);
            this._label.disconnect(this._gone);
            this._own.destroy();
            this._label.show();
        }
        return null;
    }
}
