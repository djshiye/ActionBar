// SPDX-License-Identifier: GPL-2.0-or-later
// Reversible state trackers for Desktop Tweaks so turning any tweak off or
// calling disable() restores GNOME Shell exactly as it was.

import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';

/**
 * Hides Clutter actors while continuing to observe external show()/hide() calls,
 * so restoring an actor puts it back to GNOME's actual desired visibility instead
 * of blindly forcing hidden-by-default indicators visible.
 */
export class ActorHider {
    constructor() {
        this._entries = new Map();
    }

    hide(actor) {
        if (!actor || this._entries.has(actor))
            return;

        const entry = {
            wantedVisible: Boolean(actor.visible),
            ownHides: 0,
            notifyId: 0,
            destroyId: 0,
        };

        if (actor.visible)
            actor.hide();

        entry.notifyId = actor.connect('notify::visible', () => {
            if (!actor.visible) {
                if (entry.ownHides > 0) {
                    entry.ownHides--;
                    return;
                }
                entry.wantedVisible = false;
                return;
            }
            entry.wantedVisible = true;
            entry.ownHides++;
            actor.hide();
        });

        entry.destroyId = actor.connect('destroy', () => {
            this._entries.delete(actor);
        });

        this._entries.set(actor, entry);
    }

    restore(actor) {
        const entry = this._entries.get(actor);
        if (!entry)
            return;
        this._entries.delete(actor);

        try {
            if (entry.notifyId)
                actor.disconnect(entry.notifyId);
        } catch {
            // Actor may already be disposed.
        }
        try {
            if (entry.destroyId)
                actor.disconnect(entry.destroyId);
        } catch {
            // Actor may already be disposed.
        }

        try {
            actor.visible = entry.wantedVisible;
        } catch {
            // Actor may already be disposed.
        }
    }

    restoreMany(actors) {
        for (const actor of actors)
            this.restore(actor);
    }

    isHidden(actor) {
        return this._entries.has(actor);
    }

    restoreAll() {
        for (const actor of [...this._entries.keys()])
            this.restore(actor);
    }
}

/**
 * Tracks style classes added to actors so each class or mutually exclusive
 * class group can be cleanly reverted.
 */
export class StyleClassTracker {
    constructor() {
        this._groups = new Map();
        this._classes = new Map();
    }

    set(actor, className, active) {
        if (!actor || !className)
            return;
        let set = this._classes.get(actor);
        if (!set) {
            set = new Set();
            this._classes.set(actor, set);
        }

        if (active) {
            if (!set.has(className)) {
                actor.add_style_class_name(className);
                set.add(className);
            }
        } else if (set.has(className)) {
            try {
                actor.remove_style_class_name(className);
            } catch {
                // Ignore disposed actors.
            }
            set.delete(className);
        }
    }

    replaceGroup(actor, groupKey, nextClass) {
        if (!actor)
            return;
        const mapKey = `${groupKey}`;
        let actorGroups = this._groups.get(actor);
        if (!actorGroups) {
            actorGroups = new Map();
            this._groups.set(actor, actorGroups);
        }

        const prev = actorGroups.get(mapKey) ?? null;
        if (prev === nextClass)
            return;
        if (prev)
            this.set(actor, prev, false);
        if (nextClass) {
            this.set(actor, nextClass, true);
            actorGroups.set(mapKey, nextClass);
        } else {
            actorGroups.delete(mapKey);
        }
    }

    restoreAll() {
        for (const [actor, set] of this._classes) {
            for (const className of set) {
                try {
                    actor.remove_style_class_name(className);
                } catch {
                    // Ignore disposed actors.
                }
            }
        }
        this._classes.clear();
        this._groups.clear();
    }
}

/**
 * Saves an actor's original inline style string before applying overrides and
 * restores it verbatim on revert.
 */
export class InlineStyleManager {
    constructor() {
        this._saved = new Map();
    }

    set(actor, styleText) {
        if (!actor)
            return;
        if (!this._saved.has(actor))
            this._saved.set(actor, actor.get_style());
        const base = this._saved.get(actor);
        actor.set_style(base ? `${base}; ${styleText}` : styleText);
    }

    restore(actor) {
        if (!actor || !this._saved.has(actor))
            return;
        const original = this._saved.get(actor);
        this._saved.delete(actor);
        try {
            actor.set_style(original);
        } catch {
            // Ignore disposed actors.
        }
    }

    restoreAll() {
        for (const actor of [...this._saved.keys()])
            this.restore(actor);
    }
}

/**
 * Groups signal connections by logical tweak key so individual tweaks can
 * cleanly disconnect/reconnect their own listeners.
 */
export class SignalTracker {
    constructor() {
        this._groups = new Map();
    }

    connect(groupKey, obj, signal, handler) {
        if (!obj)
            return;
        const id = obj.connect(signal, handler);
        let list = this._groups.get(groupKey);
        if (!list) {
            list = [];
            this._groups.set(groupKey, list);
        }
        list.push([obj, id]);
    }

    disconnectGroup(groupKey) {
        const list = this._groups.get(groupKey);
        if (!list)
            return;
        this._groups.delete(groupKey);
        for (const [obj, id] of list) {
            try {
                obj.disconnect(id);
            } catch {
                // Ignore disposed objects.
            }
        }
    }

    disconnectAll() {
        for (const key of [...this._groups.keys()])
            this.disconnectGroup(key);
    }
}

/**
 * Wraps GNOME Shell's InjectionManager with per-tweak grouping so turning one
 * tweak off restores only its own method overrides.
 */
export class PatchTracker {
    constructor() {
        this._injection = new InjectionManager();
        this._groups = new Map();
    }

    override(groupKey, prototype, methodName, factory) {
        if (!prototype || typeof prototype[methodName] !== 'function')
            return;
        this.restoreMethod(groupKey, prototype, methodName);
        this._injection.overrideMethod(prototype, methodName, factory);
        let list = this._groups.get(groupKey);
        if (!list) {
            list = [];
            this._groups.set(groupKey, list);
        }
        list.push([prototype, methodName]);
    }

    restoreMethod(groupKey, prototype, methodName) {
        const list = this._groups.get(groupKey);
        if (!list)
            return;
        const idx = list.findIndex(([p, m]) => p === prototype && m === methodName);
        if (idx === -1)
            return;
        list.splice(idx, 1);
        this._injection.restoreMethod(prototype, methodName);
        if (list.length === 0)
            this._groups.delete(groupKey);
    }

    restoreGroup(groupKey) {
        const list = this._groups.get(groupKey);
        if (!list)
            return;
        this._groups.delete(groupKey);
        for (const [prototype, methodName] of list) {
            try {
                this._injection.restoreMethod(prototype, methodName);
            } catch {
                // Prototype method may already be restored.
            }
        }
    }

    restoreAll() {
        this._groups.clear();
        this._injection.clear();
    }
}
