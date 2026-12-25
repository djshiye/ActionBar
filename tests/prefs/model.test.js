// SPDX-License-Identifier: GPL-2.0-or-later
// Run: node --test tests/prefs/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import * as M from '../../shared/model.js';

const screens = M.screenList([
    {connector: 'DP-1', vendor: 'ACM', serial: '42', primary: false},
    {connector: 'HDMI-1', vendor: '', serial: '', primary: true},
    {connector: 'DP-2', vendor: 'ACM', serial: '42', primary: false},
    {connector: '', vendor: '', serial: '', primary: false},
]);

test('screen ids', () => {
    assert.deepEqual(screens.map(s => s.id), ['ACM-42', 'HDMI-1', 'DP-2', '3']);
});

test('main screen', () => {
    assert.equal(M.primaryScreen(screens, '').id, 'HDMI-1');
    assert.equal(M.primaryScreen(screens, 'DP-2').id, 'DP-2');
    assert.equal(M.primaryScreen(screens, '0').id, 'ACM-42');
    assert.equal(M.primaryScreen(screens, 'gone').id, 'HDMI-1');
});

test('reading a screen: id, then index, then the fallback', () => {
    assert.equal(M.readScreen('{"ACM-42":"TOP","0":"LEFT"}', screens[0], 'BOTTOM', M.isEdge), 'TOP');
    assert.equal(M.readScreen('{"0":"LEFT"}', screens[0], 'BOTTOM', M.isEdge), 'LEFT');
    assert.equal(M.readScreen('{"0":"SIDEWAYS"}', screens[0], 'BOTTOM', M.isEdge), 'BOTTOM');
    for (const bad of ['', 'nonsense', '[1]', 'null'])
        assert.equal(M.readScreen(bad, screens[0], 100, M.isLength), 100);
    assert.equal(M.readScreen('{"x":-1}', undefined, 100, M.isLength), -1);
});

test('writing every screen drops entries by index and keeps other screens', () => {
    const text = M.writeScreen('{"0":"TOP","1":"TOP","away":"LEFT"}', screens.slice(0, 2), null, 'RIGHT');
    assert.deepEqual(JSON.parse(text), {away: 'LEFT', 'ACM-42': 'RIGHT', 'HDMI-1': 'RIGHT'});
});

test('writing one screen leaves the others', () => {
    const text = M.writeScreen('{"0":"TOP","HDMI-1":"LEFT"}', screens, screens[0], 'RIGHT');
    assert.deepEqual(JSON.parse(text), {'HDMI-1': 'LEFT', 'ACM-42': 'RIGHT'});
});

test('writing while the screens are unknown is found by any reader', () => {
    const text = M.writeScreen('{"ACM-42":48}', [], null, 64);
    assert.equal(M.readScreen(text, screens[0], 48, M.isSize), 64);
    assert.equal(M.readScreen(text, screens[1], 48, M.isSize), 64);
});

test('element lists are cleaned', () => {
    const clean = M.cleanElements([
        {element: 'taskbar', visible: false, position: 'centered'}, {element: 'taskbar'}, {element: 'junk'},
        {element: 'dateMenu', visible: 'yes', position: 'nowhere'},
    ]);
    assert.equal(clean.length, 9);
    assert.deepEqual(clean[0], {element: 'taskbar', visible: false, position: 'centered'});
    assert.deepEqual(clean[1], {element: 'dateMenu', visible: true, position: 'stackedBR'});
    assert.deepEqual(M.cleanElements('junk'), M.defaultElements());
});

test('moving', () => {
    assert.deepEqual(M.moved([1, 2, 3], 0, 2), [2, 3, 1]);
    assert.deepEqual(M.moved([1, 2, 3], 0, -1), [1, 2, 3]);
});

test('menu items and waiting parts', () => {
    assert.deepEqual(M.parseMenuEntries('[{"title":"a","cmd":"b","x":1},{"title":3}]'), [{title: 'a', cmd: 'b'}]);
    assert.deepEqual(M.parseMenuEntries('{'), []);
    assert.equal(M.waitingFor(['bar=dash-to-panel@jderose9.github.com'], 'bar'), 'dash-to-panel@jderose9.github.com');
    assert.equal(M.waitingFor([], 'bar'), '');
});
