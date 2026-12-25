// SPDX-License-Identifier: GPL-2.0-or-later
// The desktop instead of the overview after login.
//
// GNOME has a setting of its own for this, which it reads before any extension runs. Left at "overview", the
// overview would open and close again at every login. So that setting is changed while a person wants the desktop.
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const START_KEY = 'start-in-overview';
let firstTime = true;     // since GNOME Shell started

/**
 * Starts on the desktop from now on. `settings` remembers in its key `changedKey` that it was us who changed
 * GNOME's setting: someone who had already chosen the desktop keeps that choice when ActionBar goes.
 */
export function startOnDesktop(scope, settings, changedKey) {
    if (!global.settings.get_boolean(START_KEY))
        return;
    settings.set_boolean(changedKey, true);
    global.settings.set_boolean(START_KEY, false);
    // The first login: GNOME opens the overview, or has already done so.
    if (firstTime)
        leaveOverview(scope);
    firstTime = false;
}

/** GNOME's own way of starting comes back, if it was us who changed it. */
export function giveBackStart(settings, changedKey) {
    if (!settings.get_boolean(changedKey))
        return;
    settings.reset(changedKey);
    global.settings.reset(START_KEY);
}

// GNOME waits for its overview to be drawn before the login is over, with everything under a cover until then.
// Closing it earlier would leave the cover there for good.
function leaveOverview(scope) {
    const {overview, layoutManager} = Main;
    const hide = () => overview.visible && overview.hide();
    if (!layoutManager._startingUp) {
        hide();
        return;
    }
    if (!overview.visible)
        overview.runStartupAnimation = async () => {};
    const done = () => delete overview.runStartupAnimation;
    scope.add(done).connect(layoutManager, 'startup-complete', () => {
        done();
        hide();
    });
}
