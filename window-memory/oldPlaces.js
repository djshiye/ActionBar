// SPDX-License-Identifier: GPL-2.0-or-later
// Deja Window's settings, which are JSON in text, as window memory's own. No GNOME imports.
// Rules and places that go by a window's title or by a search pattern are left behind: window memory never looks at titles.
import {appName, cleanPlace, keepPlace, placesText, rulesText} from './rules.js';

const NAMES = {
    'restore_size': 'restore-size',
    'restore_pos': 'restore-position',
    'restore_maximized': 'restore-maximized',
    'restore_workspace': 'restore-workspace',
    'switch_to_workspace': 'switch-to-workspace',
    'restore_minimized': 'restore-minimized',
    'restore_above': 'restore-above',
    'restore_sticky': 'restore-sticky',
    'avoid_overlap': 'avoid-overlap',
    'locked': 'locked',
};

function parse(text) {
    try {
        return JSON.parse(text) ?? {};
    } catch {
        return {};
    }
}

const listOf = value => Array.isArray(value) ? value : [];

/** The options in one of its objects, under our names. */
function optionsIn(object) {
    return Object.fromEntries(Object.entries(NAMES)
        .filter(([old]) => typeof object[old] === 'boolean').map(([old, key]) => [key, object[old]]));
}

/** The app an entry is about: a name, or {wm_class, match_mode, is_regex}. */
function appOf(entry) {
    if (typeof entry === 'string')
        return appName(entry);
    return entry?.match_mode === 'title' || entry?.is_regex === true ? '' : appName(entry?.wm_class);
}

function placeOf(state) {
    const screen = state?.monitor ?? state?.monitor_index;
    return cleanPlace({
        x: state?.x ?? 0, y: state?.y ?? 0, w: state?.w ?? state?.width, h: state?.h ?? state?.height,
        abs: 1, m: screen, mi: screen,
        mx: state?.maximized, ws: state?.workspace, mn: state?.minimized, ab: state?.above, st: state?.sticky,
    });
}

/** The three texts as {options, rules, places, isOn}; rules and places are texts, or null when there are none. */
export function convert({defaults, apps, states}) {
    const general = parse(defaults);
    const rules = new Map();
    for (const entry of listOf(parse(apps))) {
        const app = appOf(entry);
        const rule = {...optionsIn(entry ?? {}), ...typeof entry?.enabled === 'boolean' ? {enabled: entry.enabled} : {}};
        if (app && Object.keys(rule).length)
            rules.set(app, rule);
    }
    for (const entry of [...listOf(general.excluded_wm_classes), ...listOf(general.excluded_apps)]) {
        const app = appOf(entry);
        if (app)
            rules.set(app, {enabled: false, ...rules.get(app)});
    }
    const places = new Map();
    for (const [name, state] of Object.entries(parse(states))) {
        const place = placeOf(state);
        if (appName(name) && place)
            keepPlace(places, appName(name), 0, place);
    }
    return {
        options: optionsIn(general),
        rules: rules.size ? rulesText(rules) : null,
        places: places.size ? placesText(places) : null,
        isOn: general.enabled !== false,
    };
}
