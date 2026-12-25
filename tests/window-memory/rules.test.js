// SPDX-License-Identifier: GPL-2.0-or-later
// What window memory writes down and reads back. Run: node --test tests/window-memory/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {convert} from '../../window-memory/oldPlaces.js';
import {
    MAX_APPS, MAX_WINDOWS, cleanPlace, keepPlace, makeName, optionsFor, parsePlaces, parseRules, placeFor, placeName,
    placesText, readName, renameRule, ruleFor, setOfScreens,
} from '../../window-memory/rules.js';

const place = (x, more = {}) => ({x, y: 0, w: 100, h: 100, ...more});

test('a place holds nothing but the place: no window title gets in', () => {
    assert.deepEqual(cleanPlace({...place(1.4), title: 'Secret', m: ' DP-1 ', mi: 2, mx: true, ab: 0, ws: 3}),
        {...place(1), m: 'DP-1', ws: 3, mx: 1});
    for (const bad of [null, [], {}, place('1'), place(0, {w: 0}), place(NaN)])
        assert.equal(cleanPlace(bad), null);
});

test('text that is not a list of places gives none', () => {
    for (const text of ['', 'x', '[]', '{"A":5}', '{"title:":{"x":1,"y":1,"w":9,"h":9}}'])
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
    assert.equal(places.get('A').at(-1).x, MAX_WINDOWS - 1);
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
    assert.deepEqual(optionsFor(options, rules, null), options);
    assert.equal(optionsFor(options, rules, null, true), null, 'only the ones with a rule');
    assert.deepEqual(optionsFor(options, rules, 'A', true), {'locked': true, 'restore-size': true});
    assert.equal(rules.has('C'), false);
});

test('a rule goes by an app or a title, as it is or as a pattern', () => {
    const names = ['A', 'app-pattern:^org\\.', 'title:Mail: Inbox', 'title-pattern:^Dev'];
    for (const name of names)
        assert.equal(makeName(readName(name)), name);
    const rules = parseRules(JSON.stringify({...Object.fromEntries(names.map(n => [n, {locked: true}])), 'title:': {}, 'title:Empty': {}}));
    assert.deepEqual([...rules.keys()], [...names, 'title:Empty'], 'one without settings is still a rule');
    const fits = (pattern, text) => new RegExp(pattern).test(text);
    const find = (app, title) => ruleFor(rules, {app, title}, fits);
    assert.equal(find('A', 'x'), 'A');
    assert.equal(find('org.B', 'x'), 'app-pattern:^org\\.');
    assert.equal(find('A', 'Mail: Inbox'), 'title:Mail: Inbox', 'a title says more than an app');
    assert.equal(find('org.B', 'DevTools'), 'title-pattern:^Dev');
    assert.equal(find('B', ''), null);
    // Windows found by title have places of their own; the others have their app's.
    assert.equal(placeName('title-pattern:^Dev', 'A'), 'title-pattern:^Dev');
    assert.equal(placeName('app-pattern:^org', 'org.B'), 'org.B');
    assert.equal(placeName(null, 'A'), 'A');
});

test('a rule that goes by something else keeps its settings, its places and its position', () => {
    const rules = parseRules('{"title:a":{"locked":true},"title:b":{}}');
    const places = new Map([['title:a', [place(3)]]]);
    assert.equal(renameRule(rules, places, 'title:a', 'title:b'), false);
    assert.equal(renameRule(rules, places, 'title:a', 'title-pattern:^a'), true);
    assert.deepEqual([...rules], [['title-pattern:^a', {locked: true}], ['title:b', {}]]);
    assert.deepEqual([...places], [['title-pattern:^a', [place(3)]]]);
});

test('a window has a place for each set of screens', () => {
    const desk = [{id: 'big', connector: 'DP-1'}, {id: 'laptop', connector: 'eDP-1'}];
    const alone = [desk[1]];
    assert.equal(setOfScreens(desk), setOfScreens([...desk].reverse()));
    assert.notEqual(setOfScreens(desk), setOfScreens(alone));
    const at = (x, m, screens) => place(x, {m, a: setOfScreens(screens)});
    let places = new Map();
    keepPlace(places, 'A', 0, at(1, 'big', desk));
    assert.equal(placeFor(places, 'A', 0, alone).x, 1, 'none for these: the last one');
    keepPlace(places, 'A', 0, at(2, 'laptop', alone));
    keepPlace(places, 'A', 0, at(3, 'laptop', alone));
    places = parsePlaces(placesText(places));
    assert.equal(placeFor(places, 'A', 0, alone).x, 3);
    assert.equal(placeFor(places, 'A', 0, desk).x, 1);
    assert.equal(places.get('A')[0].o.length, 1);
    for (let i = 0; i < 9; i++)
        keepPlace(places, 'A', 0, at(i, 'x', [{id: `other${i}`}]));
    assert.equal(places.get('A')[0].o.length, 3, 'up to a limit');
    assert.equal(placeFor(places, 'A', 1, alone, true), null, 'the second window has none of its own');
});

test('Deja Window’s settings come over, and of the titles only the ones in rules', () => {
    const off = {'restore-size': false, 'restore-position': false, 'restore-maximized': false, 'restore-workspace': false,
        'switch-to-workspace': false, 'restore-minimized': false, 'restore-above': false, 'restore-sticky': false, 'avoid-overlap': true};
    const result = convert({
        defaults: JSON.stringify({
            enabled: true, restore_size: true, restore_pos: false, avoid_overlap: 'yes',
            excluded_wm_classes: ['Left'], excluded_apps: [{wm_class: 'Private', match_mode: 'title'}],
        }),
        apps: JSON.stringify([{wm_class: 'A', restore_maximized: true}, {wm_class: '.*x', is_regex: true, locked: true},
            {wm_class: 'Inbox', match_mode: 'title', restore_size: true}, {wm_class: 'Off', enabled: false}, null]),
        states: JSON.stringify({
            'A': {x: 10, y: 20, w: 300, h: 200, maximized: true, monitor: 'DP-1'},
            'B': {x: 10, y: 20, width: 300, height: 200, monitor: 1},
            'Inbox': {layouts: {
                'eDP-1|LGD|0x05': {monitorId: 'eDP-1|LGD|0x05', rx: 5, ry: 6, width: 300, height: 200},
                'DEL|U27|77||eDP-1|LGD|0x05': {monitorId: 'DEL|U27|77', rx: 7, ry: 8, width: 300, height: 200, workspace: 2},
            }},
            '.*x': {x: 1, y: 1, w: 2, h: 2},
            'title:Secret title': {x: 1, y: 1, w: 2, h: 2},
        }),
    });
    assert.deepEqual(result.options, {'restore-size': true, 'restore-position': false});
    assert.deepEqual(JSON.parse(result.rules), {
        'A': {...off, 'restore-maximized': true}, 'app-pattern:.*x': {...off, locked: true},
        'title:Inbox': {...off, 'restore-size': true}, 'Left': {enabled: false}, 'title:Private': {enabled: false},
    });
    assert.deepEqual(JSON.parse(result.places), {
        'A': [{x: 10, y: 20, w: 300, h: 200, m: 'DP-1', abs: 1, mx: 1}],
        'B': [{x: 10, y: 20, w: 300, h: 200, mi: 1, abs: 1}],
        'title:Inbox': [{x: 7, y: 8, w: 300, h: 200, m: 'DEL-77', ws: 2, o: [{x: 5, y: 6, w: 300, h: 200, m: 'eDP-1'}]}],
    });
    assert.ok(!JSON.stringify(result).includes('Secret'));
    assert.deepEqual([result.isOn, result.isOnlyRules], [true, false]);
    assert.deepEqual(convert({defaults: '', apps: 'x', states: '[]'}),
        {options: {}, rules: null, places: null, isOnlyRules: false, isOn: true});
    assert.equal(convert({defaults: '{"enabled":false}', apps: '', states: ''}).isOn, false);
    // Without its general settings it only did the apps in its list.
    const few = convert({defaults: '', apps: '[{"wm_class":"A","restore_size":true}]', states: ''});
    assert.deepEqual([few.isOn, few.isOnlyRules], [true, true]);
});
