// SPDX-License-Identifier: GPL-2.0-or-later
// What window memory writes down and reads back. Run: node --test tests/window-memory/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {convert} from '../../window-memory/oldPlaces.js';
import {
    MAX_APPS, MAX_WINDOWS, cleanPlace, keepPlace, optionsFor, parsePlaces, parseRules, placeFor, placesText,
} from '../../window-memory/rules.js';

const place = (x, more = {}) => ({x, y: 0, w: 100, h: 100, ...more});

test('a place holds nothing but the place: no window title gets in', () => {
    assert.deepEqual(cleanPlace({...place(1.4), title: 'Secret', m: ' DP-1 ', mi: 2, mx: true, ab: 0, ws: 3}),
        {...place(1), m: 'DP-1', ws: 3, mx: 1});
    for (const bad of [null, [], {}, place('1'), place(0, {w: 0}), place(NaN)])
        assert.equal(cleanPlace(bad), null);
});

test('text that is not a list of places gives none', () => {
    for (const text of ['', 'x', '[]', '{"A":5}', '{"title:Mine":{"x":1,"y":1,"w":9,"h":9}}'])
        assert.equal(parsePlaces(text).size, 0, text);
    assert.deepEqual(parsePlaces(placesText(new Map([['A', [place(1)]]]))).get('A'), [place(1)]);
});

test('the app used longest ago makes room', () => {
    const places = new Map();
    for (let i = 0; i < MAX_APPS; i++)
        keepPlace(places, `app${i}`, 0, place(i));
    keepPlace(places, 'app0', 0, place(7));
    keepPlace(places, 'new', 0, place(1));
    assert.equal(places.size, MAX_APPS);
    assert.ok(places.has('app0') && places.has('new') && !places.has('app1'));
});

test('each window of an app has its own place, up to a limit', () => {
    const places = new Map();
    for (let i = 0; i < MAX_WINDOWS + 2; i++)
        keepPlace(places, 'A', i, place(i));
    assert.equal(places.get('A').length, MAX_WINDOWS);
    assert.equal(placeFor(places, 'A', 1).x, 1);
    assert.equal(placeFor(new Map([['A', [place(5)]]]), 'A', 3).x, 5);
    assert.equal(placeFor(places, 'B', 0), null);
    // The second window's place without a first one.
    const other = new Map();
    keepPlace(other, 'A', 1, place(9));
    assert.deepEqual(other.get('A'), [place(9)]);
});

test('rules answer for one app, and can leave it alone', () => {
    const rules = parseRules('{"A":{"locked":true,"junk":true,"restore-size":"no"},"B":{"enabled":false},"C":{"junk":1}}');
    const options = {'locked': false, 'restore-size': true};
    assert.deepEqual(optionsFor(options, rules, 'A'), {'locked': true, 'restore-size': true});
    assert.equal(optionsFor(options, rules, 'B'), null);
    assert.equal(optionsFor(options, rules, ''), null);
    assert.equal(rules.has('C'), false);
});

test('Deja Window’s settings come over, without anything that goes by title or pattern', () => {
    const result = convert({
        defaults: JSON.stringify({
            enabled: true, restore_size: true, restore_pos: false, avoid_overlap: 'yes',
            excluded_wm_classes: ['Left'], excluded_apps: [{wm_class: 'Secret title', match_mode: 'title'}],
        }),
        apps: JSON.stringify([{wm_class: 'A', restore_maximized: true}, {wm_class: '.*', is_regex: true, locked: true}, null]),
        states: JSON.stringify({
            'A': {x: 10, y: 20, w: 300, h: 200, maximized: true, monitor: 'DP-1'},
            'B': {x: 10, y: 20, width: 300, height: 200, monitor: 1},
            'title:Secret title': {x: 1, y: 1, w: 2, h: 2},
        }),
    });
    assert.deepEqual(result.options, {'restore-size': true, 'restore-position': false});
    assert.deepEqual(JSON.parse(result.rules), {A: {'restore-maximized': true}, Left: {enabled: false}});
    assert.deepEqual(JSON.parse(result.places), {
        A: [{x: 10, y: 20, w: 300, h: 200, m: 'DP-1', abs: 1, mx: 1}],
        B: [{x: 10, y: 20, w: 300, h: 200, mi: 1, abs: 1}],
    });
    assert.ok(!JSON.stringify(result).includes('Secret'));
    assert.equal(result.isOn, true);
    assert.deepEqual(convert({defaults: '', apps: 'x', states: '[]'}), {options: {}, rules: null, places: null, isOn: true});
    assert.equal(convert({defaults: '{"enabled":false}', apps: '', states: ''}).isOn, false);
});
