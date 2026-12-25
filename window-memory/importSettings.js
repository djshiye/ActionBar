// SPDX-License-Identifier: GPL-2.0-or-later
// Brings over what a person set in Deja Window, and the places it had saved.
import {oldSettings} from '../shared/oldSettings.js';
import {convert} from './oldPlaces.js';

/** Returns false if Deja Window was switched off in its own settings. */
export function importSettings(settings) {
    const old = oldSettings('deja-window');
    const text = key => old.get_user_value(key)?.unpack() ?? '';
    const {options, rules, places, isOn} = convert({
        defaults: text('window-global-defaults'), apps: text('window-app-configs'), states: text('window-app-states'),
    });
    // What a person has already set here stays.
    const isNew = key => settings.get_user_value(key) === null;
    for (const [key, value] of Object.entries(options).filter(([key]) => isNew(key)))
        settings.set_boolean(key, value);
    if (rules && isNew('per-app-rules'))
        settings.set_string('per-app-rules', rules);
    if (places && isNew('saved-states'))
        settings.set_string('saved-states', places);
    return isOn && old.get_boolean('functionality-enabled');
}
