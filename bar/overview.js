// SPDX-License-Identifier: GPL-2.0-or-later
// GNOME's overview with a bar at the edge: no second row of apps in it, room for the bar, the desktop instead of
// the overview at login, and the hot corner where the bar is.
import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Workspace} from 'resource:///org/gnome/shell/ui/workspace.js';

import {Scope} from '../shared/scope.js';

const START_KEY = 'start-in-overview';
const CHANGED_KEY = 'changed-start-in-overview';   // ours: it was ActionBar that turned GNOME's key off
let firstTime = true;     // since GNOME Shell started

export class Overview {
    constructor(bar) {
        this.bar = bar;
        this.options = bar.options;
        this.scope = new Scope();
        this._inject = new InjectionManager();
        const {scope, options} = this;

        this._controls = Main.overview._overview._controls;
        this._style = this._controls.style;
        this._startOnDesktop();
        options.watch(scope, ['stockgs-keep-dash'], () => this.update());
        options.watch(scope, ['overview-click-to-exit'], () => this._setClickToExit());
        this._setClickToExit();
        this._isolate();
        this._setEscape();
        scope.connect(Main.overview, 'hidden', () => (this._only = null));
    }

    // ---- the row of apps, and room for the bar ----------------------------

    update() {
        this._showDash(this.options.get('stockgs-keep-dash'));
        // GNOME leaves room for a bar at the top by itself, but not for one at the bottom.
        const view = this.bar.views.find(v => v.screen.index === Main.layoutManager.primaryIndex);
        // As a style: GNOME sets an actor's margins from its style each time that changes.
        this._controls.style = view?.edge === 'BOTTOM'
            ? `${this._style ?? ''} margin-bottom: ${view.geometry.strip.height / view.scale}px;` : this._style;
    }

    // GNOME's row of apps stays out of sight, and stands still while it does: it would otherwise build icons for
    // every app that starts, and trip over the ones that were never drawn.
    _showDash(show) {
        const {dash} = this._controls;
        dash.visible = show;
        dash.set_height(show ? -1 : 0);
        if (!show) {
            dash._queueRedisplay = dash._adjustIconSize = () => {};
        } else if (Object.hasOwn(dash, '_queueRedisplay')) {
            delete dash._queueRedisplay;
            delete dash._adjustIconSize;
            for (const {child} of dash._box.get_children()) {
                const icon = child?._delegate?.icon;
                if (icon && !icon.icon)
                    icon._createIconTexture(dash.iconSize);
            }
            dash._queueRedisplay();
        }
    }

    // ---- login ------------------------------------------------------------

    // GNOME has a setting of its own for this, which it reads before any extension runs. Left at "overview", the
    // overview would open and close again at every login.
    _startOnDesktop() {
        const {options, scope} = this;
        const update = () => {
            const want = options.get('hide-overview-on-startup');
            if (!want)
                this._giveBackStart();
            else if (global.settings.get_boolean(START_KEY)) {
                // Someone who had already chosen the desktop keeps that choice: then there is nothing to give back.
                options.settings.set_boolean(CHANGED_KEY, true);
                global.settings.set_boolean(START_KEY, false);
            }
        };
        // The first login with ActionBar on: GNOME opens the overview, or has already done so.
        if (options.get('hide-overview-on-startup') && firstTime && global.settings.get_boolean(START_KEY))
            this._leaveStart();
        firstTime = false;
        update();
        options.watch(scope, ['hide-overview-on-startup'], update);
    }

    // GNOME waits for its overview to be drawn before the login is over, with everything under a cover until then.
    // Closing it earlier would leave the cover there for good.
    _leaveStart() {
        const {overview, layoutManager} = Main;
        const hide = () => overview.visible && overview.hide();
        if (!layoutManager._startingUp) {
            hide();
            return;
        }
        if (!overview.visible)
            overview.runStartupAnimation = async () => {};
        const done = () => delete overview.runStartupAnimation;
        this.scope.add(done).connect(layoutManager, 'startup-complete', () => {
            done();
            hide();
        });
    }

    _giveBackStart() {
        const {settings} = this.options;
        if (!settings.get_boolean(CHANGED_KEY))
            return;
        settings.reset(CHANGED_KEY);
        global.settings.reset(START_KEY);
    }

    // ---- all windows of one app -------------------------------------------

    /** Shows only `app`'s windows in the overview, spread out. */
    spread(app, windows) {
        this._only = Main.overview.visible && this._only?.app === app ? null : {app, windows: new Set(windows)};
        if (!this._only) {
            Main.overview.hide();
            return;
        }
        if (Main.overview.visible) {
            Main.overview.connectObject('hidden', () => {
                Main.overview.disconnectObject(this);
                this._only = {app, windows: new Set(windows)};
                Main.overview.show();
            }, this);
            Main.overview.hide();
            return;
        }
        Main.overview.show();
    }

    _isolate() {
        const overview = this;
        this._inject.overrideMethod(Workspace.prototype, '_isOverviewWindow', original => function (window) {
            const {_only} = overview;
            return original.call(this, window) && (!_only || _only.windows.has(window));
        });
        this.scope.add(() => Main.overview.disconnectObject(this));
    }

    // ---- small habits -----------------------------------------------------

    /** Escape in the app grid opened from the bar goes back to the desktop, not to the windows first. */
    _setEscape() {
        const controller = Main.overview._overview._controls._searchController;
        if (!controller)
            return;
        const {options} = this;
        this.scope.connect(global.stage, 'captured-event', (_s, event) => {
            if (event.type() !== Clutter.EventType.KEY_PRESS || event.get_key_symbol() !== Clutter.KEY_Escape ||
                !options.get('show-apps-override-escape') || !Main.overview.visible || Main.modalCount > 1 ||
                !Main.overview.dash.showAppsButton.checked || controller.searchActive)
                return Clutter.EVENT_PROPAGATE;
            Main.overview.hide();
            return Clutter.EVENT_STOP;
        });
    }

    _setClickToExit() {
        const target = Main.layoutManager.overviewGroup;
        const want = this.options.get('overview-click-to-exit');
        if (want && !this._click) {
            this._click = new Clutter.ClickGesture({required_button: Clutter.BUTTON_PRIMARY});
            this._click.connect('recognize', () => {
                const {x, y} = this._click.get_coords_abs();
                const under = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y);
                // Only the empty parts: windows, apps and the search box take their own clicks.
                if (under === target || under === this._controls || under?.get_parent() === this._controls ||
                    under?.constructor.name?.startsWith('Workspace'))
                    Main.overview.hide();
            });
            target.add_action(this._click);
        } else if (!want && this._click) {
            target.remove_action(this._click);
            this._click = null;
        }
    }

    // ---- hot corner -------------------------------------------------------

    /** With the bar at the bottom the hot corner goes down with it, unless GNOME's own place is wanted. */
    moveHotCorners() {
        const {layoutManager} = Main;
        layoutManager.hotCorners.forEach((corner, index) => {
            const view = this.bar.views.find(v => v.screen.index === index);
            if (!corner || corner.actionbar || !view || view.edge !== 'BOTTOM' || this.options.get('stockgs-force-hotcorner'))
                return;
            const {_monitor: monitor, _x: x} = corner;
            corner.destroy();
            const own = new Layout.HotCorner(layoutManager, monitor, x, monitor.y + monitor.height);
            own.actionbar = true;
            const rtl = Clutter.get_default_text_direction() === Clutter.TextDirection.RTL;
            own.setBarrierSize = size => {
                // The same two barriers GNOME builds, for a corner whose bar is above it.
                const {prototype} = Layout.HotCorner;
                prototype.setBarrierSize.call(own, 0);
                if (!size)
                    return;
                own._verticalBarrier = new Meta.Barrier({
                    backend: global.backend, x1: x, x2: x, y1: own._y - size, y2: own._y,
                    directions: rtl ? Meta.BarrierDirection.NEGATIVE_X : Meta.BarrierDirection.POSITIVE_X,
                });
                own._horizontalBarrier = new Meta.Barrier({
                    backend: global.backend, x1: rtl ? x - size : x, x2: rtl ? x : x + size, y1: own._y, y2: own._y,
                    directions: Meta.BarrierDirection.NEGATIVE_Y,
                });
                own._pressureBarrier.addBarrier(own._verticalBarrier);
                own._pressureBarrier.addBarrier(own._horizontalBarrier);
            };
            own.setBarrierSize(Math.min(32 * view.scale, view.geometry.strip.height));
            layoutManager.hotCorners[index] = own;
        });
    }

    destroy() {
        this._inject.clear();
        if (this._click)
            Main.layoutManager.overviewGroup.remove_action(this._click);
        this.scope.dispose();
        // Turned off by the person, not by the lock screen: GNOME's own way of starting comes back.
        if (!Main.sessionMode.isLocked)
            this._giveBackStart();
        this._showDash(true);
        this._controls.style = this._style;
    }
}
