// SPDX-License-Identifier: GPL-2.0-or-later
// On a bar at the side of the screen, "Fri 25 Dec 14:05" doesn't fit next to itself: one part per line.
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

/** 'Dec 25  14:05' -> ['Dec', '25', '14', '05']: no more than a few letters on a line. */
export function clockLines(text) {
    return text.split(/[\s\u2002-\u200a:∶]+/u).filter(Boolean);
}

export class VerticalClock {
    constructor(statusArea) {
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
        this._id = this._label.connect('notify::text', () => this._update());
        this._gone = this._label.connect('destroy', () => {
            this._label = null;
            this._own = null;
        });
        this._update();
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

    _update() {
        this._own.text = clockLines(this._label.text).join('\n');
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
