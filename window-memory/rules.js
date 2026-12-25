// SPDX-License-Identifier: GPL-2.0-or-later
// What window memory writes down, and what applies to which app. No GNOME imports.
//
// saved-states: {app: [place, …]}, one place for each window an app had open at once, the app used last at the end.
//   place: {x, y, w, h: inside the screen's free area, m: screen, mx: maximised, ws: workspace, mn: minimised,
//           ab: always on top, st: on all workspaces}. Places from Deja Window have abs: 1 (x and y are on the whole
//           desktop) and may have mi (the screen's number) in place of m.
// per-app-rules: {app: {setting: true or false}}, where 'enabled' says if the app takes part at all.
// `app` is the name an app gives its windows (WM_CLASS). A window's title is never looked at.

export const MAX_APPS = 100;
export const MAX_WINDOWS = 4;

/** The settings a rule can answer for one app. */
export const OPTIONS = Object.freeze([
    'restore-size', 'restore-position', 'restore-maximized', 'restore-workspace', 'switch-to-workspace',
    'restore-minimized', 'restore-above', 'restore-sticky', 'avoid-overlap', 'locked',
]);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCount = value => Number.isInteger(value) && value >= 0;

export function appName(value) {
    const name = typeof value === 'string' ? value.trim() : '';
    // Deja Window's entries for single window titles.
    return name.startsWith('title:') ? '' : name;
}

/** Only what belongs in a place, or null if it isn't one. */
export function cleanPlace(raw) {
    if (!isObject(raw) || ![raw.x, raw.y, raw.w, raw.h].every(Number.isFinite) || raw.w <= 0 || raw.h <= 0)
        return null;
    const place = {x: Math.round(raw.x), y: Math.round(raw.y), w: Math.round(raw.w), h: Math.round(raw.h)};
    if (typeof raw.m === 'string' && raw.m.trim())
        place.m = raw.m.trim();
    else if (isCount(raw.mi))
        place.mi = raw.mi;
    if (isCount(raw.ws))
        place.ws = raw.ws;
    for (const flag of ['abs', 'mx', 'mn', 'ab', 'st']) {
        if (raw[flag] === 1 || raw[flag] === true)
            place[flag] = 1;
    }
    return place;
}

function parse(text) {
    try {
        const value = JSON.parse(text);
        return isObject(value) ? Object.entries(value) : [];
    } catch {
        return [];
    }
}

/** The saved places as a Map(app → [place]). Anything that isn't one is left out. */
export function parsePlaces(text) {
    const places = new Map();
    for (const [key, value] of parse(text)) {
        const app = appName(key);
        const list = (Array.isArray(value) ? value : [value]).slice(0, MAX_WINDOWS).map(cleanPlace).filter(Boolean);
        if (app && list.length)
            places.set(app, list);
    }
    return places;
}

export const placesText = places => JSON.stringify(Object.fromEntries(places));

/** Writes one place into `places`; the app that was used longest ago makes room when there are too many. */
export function keepPlace(places, app, slot, place) {
    const list = [...places.get(app) ?? []];
    list[Math.min(slot, list.length, MAX_WINDOWS - 1)] = place;
    places.delete(app);
    places.set(app, list);
    for (const oldest of places.keys()) {
        if (places.size <= MAX_APPS)
            break;
        places.delete(oldest);
    }
}

/** The place for an app's window number `slot`. A window without one of its own starts from the first one's. */
export const placeFor = (places, app, slot) => places.get(app)?.[slot] ?? places.get(app)?.[0] ?? null;

export function cleanRule(raw) {
    const rule = {};
    for (const key of ['enabled', ...OPTIONS]) {
        if (typeof raw?.[key] === 'boolean')
            rule[key] = raw[key];
    }
    return rule;
}

export function parseRules(text) {
    const rules = new Map();
    for (const [key, value] of parse(text)) {
        const app = appName(key);
        const rule = cleanRule(value);
        if (app && Object.keys(rule).length)
            rules.set(app, rule);
    }
    return rules;
}

export const rulesText = rules => JSON.stringify(Object.fromEntries(rules));

/** The options for one app, or null when it is left alone. */
export function optionsFor(options, rules, app) {
    const rule = rules.get(app);
    return !app || rule?.enabled === false ? null : {...options, ...rule};
}
