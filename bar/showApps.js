// SPDX-License-Identifier: GPL-2.0-or-later
// The button that opens the app grid.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Scope} from '../shared/scope.js';
import {showAppsMenu} from './menus.js';

export const ShowApps = GObject.registerClass(class ActionBarShowApps extends St.Button {
    _init(view) {
        super._init({
            name: 'actionbarShowApps', style_class: 'actionbar-task actionbar-show-apps', accessible_name: _('Show Apps'),
            can_focus: true, track_hover: true, reactive: true, y_expand: true,
        });
        this.view = view;
        this.scope = new Scope();
        this._container = new St.Widget({
            style_class: 'actionbar-tile', layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true,
        });
        this._icon = new St.Icon({
            style_class: 'actionbar-show-apps-icon', x_expand: true, y_expand: true,
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
        });
        this._container.add_child(this._icon);
        this.set_child(this._container);
        this.connect('clicked', () => this._toggle());
        const right = new Clutter.ClickGesture({required_button: Clutter.BUTTON_SECONDARY, recognize_on_press: true});
        right.connect('recognize', () => showAppsMenu(view, this).open());
        this.add_action(right);
        this.connect('destroy', () => this.scope.dispose());
        this.scope.connect(Main.overview.dash.showAppsButton, 'notify::checked', () => this._updateOn());
        this.scope.connect(Main.overview, 'hidden', () => this._updateOn());
        view.options.watch(this.scope, ['show-apps-icon-file', 'show-apps-icon-side-padding', 'appicon-padding'],
            () => this.configure());
    }

    get _open() {
        return Main.overview.visible && Main.overview.dash.showAppsButton.checked;
    }

    _updateOn() {
        this[this._open ? 'add_style_class_name' : 'remove_style_class_name']('focused');
    }

    _toggle() {
        this.view.bar.previews.close(true);
        if (this._open)
            Main.overview.hide();
        else
            Main.overview.showApps();
    }

    configure() {
        const {options: o, vertical, size, scale: s} = this.view;
        const file = o.get('show-apps-icon-file');
        const own = file ? Gio.File.new_for_path(file.replace(/^file:\/\//, '')) : null;
        this._icon.gicon = own?.query_exists(null)
            ? new Gio.FileIcon({file: own}) : new Gio.ThemedIcon({name: 'view-app-grid-symbolic'});
        this._icon.icon_size = own ? Math.max(12, size - 2 * o.get('appicon-padding')) : Math.round(size * 0.42);
        const inset = size >= 40 ? 3 : 2;
        const side = o.get('show-apps-icon-side-padding') / 2;
        this._container.style = vertical ? `margin: ${side}px ${inset}px;` : `margin: ${inset}px ${side}px;`;
        const tile = (size - 2 * inset) * s;
        this._container.set_size(tile, tile);
    }
});
