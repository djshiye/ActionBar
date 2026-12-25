// SPDX-License-Identifier: GPL-2.0-or-later
// One tweak while it is applied. Everything it does to GNOME goes through here, and dispose() undoes it, last first.
import GObject from 'gi://GObject';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Scope} from '../shared/scope.js';

export class Tweak extends Scope {
    constructor(settings) {
        super();
        this.settings = settings;
    }

    isOn(key) {
        return this.settings.get_boolean(key);
    }

    number(key) {
        return this.settings.get_int(key);
    }

    /**
     * Keeps `actor` hidden while isHidden() is true, and returns a function to call when that may have changed.
     * GNOME goes on showing and hiding it, and how it wanted it last is how it gets it back. It only hears of a
     * second hide() through `wanted`, a function that says if GNOME wants it now.
     */
    hide(actor, {isHidden = () => true, wanted = null} = {}) {
        if (!actor)
            return () => {};
        let isWanted = actor.visible;
        let isOurs = false;
        let isGone = false;
        const sync = () => {
            isOurs = true;
            actor.visible = isWanted && !isHidden();
            isOurs = false;
        };
        this.connect(actor, 'notify::visible', () => {
            if (isOurs)
                return;
            isWanted = actor.visible;
            sync();
        }, 'destroy', () => {
            isGone = true;
        });
        this.add(() => {
            if (!isGone)
                actor.visible = wanted ? wanted() : isWanted;
        });
        sync();
        return sync;
    }

    /** Puts a style class on everything GNOME draws. The rules are in stylesheet.css. */
    look(name) {
        Main.uiGroup.add_style_class_name(name);
        this.add(() => Main.uiGroup.remove_style_class_name(name));
    }

    /** Sets a property for as long as the tweak is on. */
    set(object, property, value) {
        const before = object[property];
        object[property] = value;
        this.add(() => {
            object[property] = before;
        });
    }

    /** Puts another method in the place of one of GNOME's. make(original) returns it; `this` is as usual. */
    replace(object, name, make) {
        const own = Object.getOwnPropertyDescriptor(object, name);
        object[name] = make(object[name]);
        this.add(() => {
            if (own)
                Object.defineProperty(object, name, own);
            else
                delete object[name];
        });
    }

    /** GNOME's own answer to a signal waits. */
    silence(object, signalId) {
        const id = GObject.signal_handler_find(object, {signalId});
        if (!id)
            return;
        GObject.signal_handler_block(object, id);
        this.add(() => GObject.signal_handler_unblock(object, id));
    }
}
