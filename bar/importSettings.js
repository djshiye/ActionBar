// SPDX-License-Identifier: GPL-2.0-or-later
// Brings over what a person set in Dash to Panel. ActionBar's settings have the same names and values, so they
// go over one to one. Only what the person changed: everything else gets ActionBar's own look.
import {copyChanged, oldSettings} from '../shared/oldSettings.js';
import {mergeMenuEntries} from './menuEntries.js';

export function importSettings(settings) {
    const old = oldSettings('dash-to-panel');
    copyChanged(old, settings);
    const entries = mergeMenuEntries(settings.get_string('context-menu-entries'),
        old.get_strv('panel-context-menu-titles'), old.get_strv('panel-context-menu-commands'));
    if (entries)
        settings.set_string('context-menu-entries', entries);
}
