// SPDX-License-Identifier: GPL-2.0-or-later
// Window memory: an app's windows open where they were, at the size they had.
//
// A window's place is read a moment after it last changed, and right before it closes if that moment hasn't passed.
// Where GNOME puts windows because a screen was unplugged is never written down: such a window is "away", and goes
// home when its screen is back, unless a person moves it in the meantime.
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Scope} from '../shared/scope.js';
import {readScreens} from '../shared/screens.js';
import {fitInto, screenOf, targetRect} from './placement.js';
import {MAX_WINDOWS, OPTIONS, appName, keepPlace, optionsFor, parsePlaces, parseRules, placeFor, placesText} from './rules.js';

// In milliseconds.
const READ_DELAY = 400;         // after the last change of a window
const SETTLE_DELAY = 80;        // some apps ask for a size of their own right after they open
const OPENING_TIME = 600;       // until then, changes are the app's own
const UNSEEN_TIME = 300;        // the longest that a window stays unseen while it takes the size it had
const HOME_DELAY = 300;         // after the screens changed, before windows are sent home
const SCREENS_DELAY = 1500;     // GNOME moves windows around for a while after the screens changed

// What was known about the open windows when ActionBar went off, by window id: GNOME turns extensions off for the
// lock screen, and screens are often unplugged while it is locked.
const lastSession = new Map();

const rectOf = window => {
    const {x, y, width: w, height: h} = window.get_frame_rect();
    return {x, y, w, h};
};
const isFloating = window => window.get_maximize_flags() === 0 && !window.is_fullscreen();
const isSame = (a, b) => ['x', 'y', 'w', 'h'].every(k => a[k] === b[k]);

export class WindowMemory {
    constructor(settings) {
        this._settings = settings;
    }

    enable() {
        this._scope = new Scope();
        this._windows = new Map();
        this._screens = readScreens();
        this._screensTimers = [];
        this._readSettings();

        this._scope.connect(this._settings, 'changed', () => this._readSettings());
        this._scope.connect(global.display,
            'window-created', (_d, window) => this._track(window),
            'grab-op-end', (_d, window) => this._movedByHand(window));
        this._scope.connect(global.window_manager, 'map', (_wm, actor) => this._opened(actor.meta_window));
        this._scope.connect(Main.layoutManager, 'monitors-changed', () => this._screensChanged());

        for (const {meta_window: window} of global.get_window_actors()) {
            const known = this._track(window);
            if (known)
                Object.assign(known, lastSession.get(window.get_id()), {isOpen: true});
        }
        lastSession.clear();
        this._findHomes();
        this._sendHome();
    }

    disable() {
        for (const known of this._windows.values()) {
            this._show(known);
            if (known.reading)
                this._read(known);
            const {app, slot, place, isAway} = known;
            lastSession.set(known.window.get_id(), {app, slot, place, isAway});
        }
        this._scope.dispose();
        this._windows.clear();
    }

    _readSettings() {
        this._options = Object.fromEntries(OPTIONS.map(key => [key, this._settings.get_boolean(key)]));
        this._rules = parseRules(this._settings.get_string('per-app-rules'));
        const text = this._settings.get_string('saved-states');
        if (text !== this._savedText) {
            this._savedText = text;
            this._places = parsePlaces(text);
        }
    }

    // ---- windows ----------------------------------------------------------

    /** What is known about a window from now on; null for anything that isn't an app's own window. */
    _track(window) {
        if (this._windows.has(window))
            return this._windows.get(window);
        if (window.get_window_type() !== Meta.WindowType.NORMAL || window.is_override_redirect() ||
            window.is_skip_taskbar() || window.get_transient_for())
            return null;
        const known = {
            window,
            app: '',
            slot: 0,
            place: null,            // where it belongs, as it is written down
            target: null,           // where it is on its way to while it opens
            isOpen: false,
            isAway: false,
            reading: 0,
            timers: [],
            isUnseen: false,        // what it draws is see-through for now
        };
        this._windows.set(window, known);
        this._name(known);
        const changed = () => this._changed(known);
        this._scope.connect(window,
            'position-changed', changed, 'size-changed', () => this._resized(known), 'workspace-changed', changed,
            'notify::maximized-horizontally', changed, 'notify::maximized-vertically', changed,
            'notify::minimized', changed, 'notify::above', changed, 'notify::on-all-workspaces', changed,
            'notify::wm-class', () => this._renamed(known),
            // It still has its place, its state and its workspace now; at 'unmanaged' it no longer does.
            'unmanaging', () => this._closed(known));
        return known;
    }

    _name(known) {
        const {window} = known;
        known.app = appName(window.get_wm_class() || window.get_wm_class_instance());
        const taken = new Set([...this._windows.values()].filter(k => k !== known && k.app === known.app).map(k => k.slot));
        known.slot = 0;
        while (taken.has(known.slot) && known.slot < MAX_WINDOWS - 1)
            known.slot++;
    }

    // Some apps say who they are only once their window is there.
    _renamed(known) {
        const before = known.app;
        this._name(known);
        if (known.app !== before && !known.isOpen && known.isMapped)
            this._open(known);
    }

    _opened(window) {
        const known = this._track(window);
        // 'map' comes again when a window returns from being minimised.
        if (!known || known.isMapped || known.isOpen)
            return;
        known.isMapped = true;
        if (known.app)
            this._open(known);
    }

    _closed(known) {
        if (known.reading)
            this._read(known);
        this._forgetTimers(known);
        this._windows.delete(known.window);
        this._scope.release(known.window);
    }

    _movedByHand(window) {
        const known = this._windows.get(window);
        if (!known)
            return;
        known.isAway = false;
        this._isOpen(known);
    }

    _forgetTimers(known) {
        this._show(known);
        known.timers.forEach(id => this._scope.cancel(id));
        known.timers = [];
        known.reading = this._scope.cancel(known.reading);
    }

    // ---- reading ----------------------------------------------------------

    _changed(known) {
        if (!known.isOpen || known.isAway || this._screensTimers.length)
            return;
        this._scope.cancel(known.reading);
        known.reading = this._scope.timeout(READ_DELAY, () => this._read(known));
    }

    _read(known) {
        known.reading = this._scope.cancel(known.reading);
        const {window, app} = known;
        const screen = this._screens[window.get_monitor()];
        if (!screen || window.is_fullscreen())
            return;
        // A maximised window keeps the size and place it goes back to.
        const isPlaced = isFloating(window);
        if (!isPlaced && !known.place)
            return;
        const place = {...known.place};
        if (isPlaced || place.abs) {
            const area = this._areaOf(screen);
            const rect = isPlaced ? rectOf(window) : fitInto(place, area);
            Object.assign(place, {x: rect.x - area.x, y: rect.y - area.y, w: rect.w, h: rect.h});
            delete place.abs;
        }
        place.m = screen.id;
        delete place.mi;
        place.ws = window.get_workspace()?.index() ?? 0;
        for (const [flag, on] of [['mx', window.is_maximized()], ['mn', window.minimized],
            ['ab', window.is_above()], ['st', window.is_on_all_workspaces()]]) {
            delete place[flag];
            if (on)
                place[flag] = 1;
        }
        known.place = place;

        const options = optionsFor(this._options, this._rules, app);
        if (!options || options.locked)
            return;
        keepPlace(this._places, app, known.slot, place);
        const text = placesText(this._places);
        if (text === this._savedText)
            return;
        this._savedText = text;
        this._settings.set_string('saved-states', text);
    }

    // ---- opening ----------------------------------------------------------

    _open(known) {
        this._forgetTimers(known);
        const {window, app, slot} = known;
        known.timers.push(this._scope.timeout(OPENING_TIME, () => this._isOpen(known)));
        const options = optionsFor(this._options, this._rules, app);
        const place = options && placeFor(this._places, app, slot);
        if (!place)
            return;

        known.place = {...place};
        const home = screenOf(place, this._screens);
        known.isAway = !home;
        const screen = home ?? this._screens[Main.layoutManager.primaryIndex];
        if (!screen)
            return;
        // First, so that it only makes way for the windows it will be with.
        if (options['restore-workspace'])
            this._setWorkspace(window, place.ws, options['switch-to-workspace']);
        if (options['restore-maximized'] && !place.mx && window.is_maximized())
            window.unmaximize();
        known.target = targetRect(place, rectOf(window), this._areaOf(screen), options, this._othersOn(screen, known));
        const keepsScreen = !options['restore-position'];
        const wasMaximized = window.is_maximized();
        this._put(window, known.target, screen, keepsScreen);
        this._setState(window, place, options);
        if (window.is_maximized() ? !wasMaximized : !isSame(rectOf(window), known.target))
            this._hide(known);
        known.timers.push(this._scope.timeout(SETTLE_DELAY, () => {
            if (isFloating(window) && !isSame(rectOf(window), known.target))
                this._put(window, known.target, screen, keepsScreen);
        }));
    }

    // An app draws its window at the new size a moment after it was asked to. Until then the window would be seen at
    // the wrong place. The window itself is left alone, because GNOME and others animate it while it opens.
    _hide(known) {
        known.isUnseen = true;
        this._setParts(known, 0);
        known.timers.push(this._scope.timeout(UNSEEN_TIME, () => this._show(known)));
    }

    _show(known) {
        if (known.isUnseen)
            this._setParts(known, 255);
        known.isUnseen = false;
    }

    _setParts({window}, opacity) {
        window.get_compositor_private()?.get_children().forEach(part => (part.opacity = opacity));
    }

    _resized(known) {
        this._show(known);
        this._changed(known);
    }

    _isOpen(known) {
        this._show(known);
        known.timers.forEach(id => this._scope.cancel(id));
        known.timers = [];
        known.target = null;
        known.isOpen = true;
        this._changed(known);
    }

    _areaOf(screen) {
        return Main.layoutManager.getWorkAreaForMonitor(screen.index);
    }

    _othersOn(screen, known) {
        const workspace = known.window.get_workspace();
        return [...this._windows.values()]
            .filter(({window}) => window !== known.window && !window.minimized && isFloating(window) &&
                window.get_monitor() === screen.index && window.located_on_workspace(workspace))
            .map(other => other.target ?? rectOf(other.window));
    }

    _put(window, rect, screen, keepsScreen = false) {
        if (isFloating(window)) {
            if (window.allows_resize())
                window.move_resize_frame(false, rect.x, rect.y, rect.w, rect.h);
            else if (window.allows_move())
                window.move_frame(false, rect.x, rect.y);
        } else if (!keepsScreen && window.get_monitor() !== screen.index) {
            // An app that opens maximised stays so, on the screen it was on.
            window.move_to_monitor(screen.index);
        }
    }

    _setWorkspace(window, index, follow) {
        const manager = global.workspace_manager;
        if (index === undefined || window.is_on_all_workspaces())
            return;
        // GNOME adds workspaces as they fill up: the last one is the nearest there is.
        const workspace = manager.get_workspace_by_index(Math.min(index, manager.get_n_workspaces() - 1));
        window.change_workspace(workspace);
        if (follow)
            workspace.activate_with_focus(window, global.get_current_time());
    }

    _setState(window, place, options) {
        if (options['restore-maximized'] && place.mx && window.can_maximize())
            window.maximize();
        if (options['restore-above'] && Boolean(place.ab) !== window.is_above())
            place.ab ? window.make_above() : window.unmake_above();
        if (options['restore-sticky'] && Boolean(place.st) !== window.is_on_all_workspaces())
            place.st ? window.stick() : window.unstick();
        if (options['restore-minimized'] && place.mn && window.can_minimize())
            window.minimize();
    }

    // ---- screens ----------------------------------------------------------

    _screensChanged() {
        this._screens = readScreens();
        this._screensTimers.forEach(id => this._scope.cancel(id));
        // From here on, until GNOME is done, nothing that happens to a window is written down.
        for (const known of this._windows.values())
            known.reading = this._scope.cancel(known.reading);
        this._findHomes();
        this._screensTimers = [
            this._scope.timeout(HOME_DELAY, () => this._sendHome()),
            this._scope.timeout(SCREENS_DELAY, () => {
                this._screensTimers = [];
            }),
        ];
    }

    _findHomes() {
        for (const known of this._windows.values()) {
            if (!known.place)
                continue;
            const wasAway = known.isAway;
            known.isAway = !screenOf(known.place, this._screens);
            known.goesHome = (known.goesHome || wasAway) && !known.isAway;
        }
    }

    _sendHome() {
        for (const known of this._windows.values()) {
            const {window, place} = known;
            const screen = known.isAway ? this._screens[window.get_monitor()] : place && screenOf(place, this._screens);
            if (!screen || !known.isAway && !known.goesHome)
                continue;
            known.goesHome = false;
            const area = this._areaOf(screen);
            this._put(window, known.isAway ? fitInto(rectOf(window), area)
                : targetRect(place, rectOf(window), area, {'restore-size': true, 'restore-position': true}), screen);
        }
    }
}
