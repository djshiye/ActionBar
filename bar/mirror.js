// SPDX-License-Identifier: GPL-2.0-or-later
// GNOME has one clock, one system menu and one Activities button. On the other screens the bar shows a live
// picture of them; a click opens the one real menu, right there.
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

export const MirrorButton = GObject.registerClass(class ActionBarMirror extends PanelMenu.Button {
    _init(view, source, element) {
        super._init(0.5, source.accessible_name ?? '', true);
        this.view = view;
        this.source = source;
        this.add_style_class_name('actionbar-mirror');
        if (element === 'dateMenu')
            this.add_style_class_name('clock-display');
        // The picture is only drawn again when the real one changes.
        this.add_child(new Clutter.Clone({
            source: source.get_first_child(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        }));

        const click = new Clutter.ClickGesture({recognize_on_press: element !== 'activitiesButton'});
        click.connect('recognize', () => this._activate());
        this.add_action(click);
        this.connect('scroll-event', (_a, event) => source.event(event, false));

        if (element === 'activitiesButton') {
            Main.overview.connectObject(
                'showing', () => this.add_style_pseudo_class('checked'),
                'hiding', () => this.remove_style_pseudo_class('checked'), this);
        }
        // The arrow follows the button the menu was opened from, and GNOME's own one gets it back.
        source.menu?.connectObject?.('open-state-changed', (_m, open) => {
            const here = open && source.menu.sourceActor === this;
            this[here ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('active');
            if (!open && source.menu.sourceActor === this)
                source.menu.sourceActor = source;
        }, this);
        this.connect('destroy', () => {
            if (source.menu?.sourceActor === this) {
                source.menu.close({animate: false});
                source.menu.sourceActor = source;
            }
        });
    }

    _activate() {
        const {source} = this;
        if (!(source.menu && 'sourceActor' in source.menu) || source.menu.constructor.name === 'PopupDummyMenu') {
            Main.overview.toggle();
            return;
        }
        const {menu} = source;
        if (menu.isOpen) {
            const here = menu.sourceActor === this;
            menu.close();
            if (here)
                return;
        }
        menu.sourceActor = this;
        menu.open();
    }

    vfunc_get_preferred_width(forHeight) {
        return this.source?.container ? this.source.get_preferred_width(forHeight) : super.vfunc_get_preferred_width(forHeight);
    }
});

/** Whether a menu's button is on `view`. */
export const isOn = (view, actor) => actor instanceof St.Widget && view.panel.contains(actor);
