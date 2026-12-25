// SPDX-License-Identifier: GPL-2.0-or-later
// The number and the progress bar on an app's icon: unread notifications, and what apps tell the desktop over
// D-Bus (com.canonical.Unity.LauncherEntry, which Files, Firefox, Telegram and others use).
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Scope} from '../shared/scope.js';
import {appIdOf, badgeText, readUpdate} from './launcherEntry.js';

const IFACE = 'com.canonical.Unity.LauncherEntry';
const MAX_APPS = 64;

const Progress = GObject.registerClass(class ActionBarProgress extends St.Widget {
    _init() {
        super._init({
            style_class: 'actionbar-progress', x_expand: true, y_expand: true,
            x_align: Clutter.ActorAlign.FILL, y_align: Clutter.ActorAlign.END,
        });
        this._fill = new St.Widget({style_class: 'actionbar-progress-fill'});
        this.add_child(this._fill);
        this.fraction = 0;
    }

    vfunc_allocate(box) {
        this.set_allocation(box);
        const width = (box.x2 - box.x1) * this.fraction;
        this._fill.allocate(new Clutter.ActorBox({x1: 0, y1: 0, x2: Math.max(box.y2 - box.y1, width), y2: box.y2 - box.y1}));
    }

    set(fraction) {
        if (fraction === this.fraction)
            return;
        this.fraction = fraction;
        this.queue_relayout();
    }
});

export class Badges {
    constructor(options) {
        this.options = options;
        this.scope = new Scope();
        this._listeners = new Set();
        this._entries = new Map();      // app id -> {sender, count, progress, urgent}
        this._watches = new Map();      // sender -> bus watch id
        this._changed = this.scope.beforeRedraw(() => {
            for (const l of [...this._listeners])
                l();
        });

        const {messageTray} = Main;
        this.scope.connect(messageTray, 'source-added', (_t, source) => this._followSource(source),
            'source-removed', (_t, source) => {
                this.scope.release(source);
                this._changed();
            });
        for (const source of messageTray.getSources())
            this._followSource(source);

        const bus = Gio.DBus.session;
        const id = bus.signal_subscribe(null, IFACE, 'Update', null, null, Gio.DBusSignalFlags.NONE,
            (_c, sender, _path, _iface, _signal, params) => this._onUpdate(sender, params));
        this.scope.add(() => bus.signal_unsubscribe(id));
        options.watch(this.scope, ['progress-show-bar', 'progress-show-count'], this._changed);
    }

    onChanged(scope, fn) {
        this._listeners.add(fn);
        scope.add(() => this._listeners.delete(fn));
    }

    _followSource(source) {
        this.scope.connect(source, 'notify::count', this._changed);
        this._changed();
    }

    // What an app sends is only ever a number, a fraction and a yes or no; anything else is dropped.
    _onUpdate(sender, params) {
        const update = readUpdate(params.recursiveUnpack());
        if (!update)
            return;
        const {id, ...values} = update;
        if (!this._entries.has(id) && this._entries.size >= MAX_APPS)
            return;
        this._entries.set(id, {...this._entries.get(id), ...values, sender});
        if (!this._watches.has(sender)) {
            // The app is gone: so is its badge.
            this._watches.set(sender, Gio.bus_watch_name_on_connection(Gio.DBus.session, sender,
                Gio.BusNameWatcherFlags.NONE, null, () => this._forget(sender)));
        }
        this._changed();
    }

    _forget(sender) {
        const watch = this._watches.get(sender);
        if (watch)
            Gio.bus_unwatch_name(watch);
        this._watches.delete(sender);
        for (const [id, entry] of [...this._entries]) {
            if (entry.sender === sender)
                this._entries.delete(id);
        }
        if (this.scope.alive)
            this._changed();
    }

    _notifications(app) {
        let n = 0;
        for (const source of Main.messageTray.getSources()) {
            const from = source.app ?? source._app;
            if (from === app || (source._appId && `${source._appId}.desktop` === app.get_id()))
                n += source.count;
        }
        return n;
    }

    /** Puts the badge and progress on a button. visible: false for an app's second button. */
    show(button, visible) {
        const entry = this._entries.get(appIdOf(button.app.get_id()));
        const count = visible && this.options.get('progress-show-count')
            ? entry?.count ?? this._notifications(button.app) : 0;
        const progress = visible && this.options.get('progress-show-bar') ? entry?.progress ?? null : null;

        if (count > 0) {
            if (!button._badge) {
                button._badge = new St.Label({
                    style_class: 'actionbar-badge', x_expand: true, y_expand: true,
                    x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.START,
                });
                button._container.add_child(button._badge);
            }
            button._badge.text = badgeText(count);
        } else if (button._badge) {
            button._badge.destroy();
            button._badge = null;
        }

        if (progress !== null) {
            if (!button._progress) {
                button._progress = new Progress();
                button._container.add_child(button._progress);
            }
            button._progress.set(progress);
        } else if (button._progress) {
            button._progress.destroy();
            button._progress = null;
        }
        if (entry?.urgent)
            button.add_style_class_name('urgent');
        else if (!button.urgent)
            button.remove_style_class_name('urgent');
    }

    destroy() {
        this.scope.dispose();
        for (const sender of [...this._watches.keys()])
            this._forget(sender);
        this._listeners.clear();
    }
}
