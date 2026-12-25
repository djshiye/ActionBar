// SPDX-License-Identifier: GPL-2.0-or-later
// Where windows go. Run: node --test tests/window-memory/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {fitInto, screenOf, stepAside, targetRect} from '../../window-memory/placement.js';

const area = {x: 1920, y: 32, width: 1280, height: 688};
const all = {'restore-size': true, 'restore-position': true, 'avoid-overlap': true};
const isInside = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.width && r.y + r.h <= a.y + a.height;

test('a window that is too big or half outside gets fully on the screen', () => {
    assert.deepEqual(fitInto({x: 0, y: 0, w: 5000, h: 5000}, area), {x: 1920, y: 32, w: 1280, h: 688});
    assert.deepEqual(fitInto({x: 3000, y: 600, w: 600, h: 400}, area), {x: 2600, y: 320, w: 600, h: 400});
});

test('the screen is found by its name, its plug, its number or a point on it; not when it is gone', () => {
    const screens = [
        {id: 'DEL-1', connector: 'DP-1', x: 0, y: 0, width: 1920, height: 1080},
        {id: 'HDMI-1', connector: 'HDMI-1', x: 1920, y: 0, width: 1280, height: 720},
    ];
    assert.equal(screenOf({m: 'DEL-1'}, screens), screens[0]);
    assert.equal(screenOf({m: 'DP-1'}, screens), screens[0]);
    assert.equal(screenOf({mi: 1}, screens), screens[1]);
    assert.equal(screenOf({abs: 1, x: 2000, y: 5}, screens), screens[1]);
    for (const gone of [{m: 'DP-9', abs: 1, x: 0, y: 0}, {mi: 4}, {abs: 1, x: 9000, y: 0}, {x: 1, y: 1}])
        assert.equal(screenOf(gone, screens), null);
});

test('places are counted from the corner of the free area, old ones from the corner of the desktop', () => {
    const place = {x: 100, y: 50, w: 500, h: 300};
    const now = {x: 2000, y: 100, w: 640, h: 480};
    assert.deepEqual(targetRect(place, now, area, all), {x: 2020, y: 82, w: 500, h: 300});
    assert.deepEqual(targetRect({...place, abs: 1, x: 2100}, now, area, all), {x: 2100, y: 50, w: 500, h: 300});
    assert.deepEqual(targetRect(place, now, area, {'restore-size': true}), {x: 2000, y: 100, w: 500, h: 300});
    assert.deepEqual(targetRect(place, now, area, {'restore-position': true}), {x: 2020, y: 82, w: 640, h: 480});
});

test('a window steps aside for one that is already there', () => {
    const rect = {x: 2020, y: 82, w: 500, h: 300};
    assert.deepEqual(stepAside(rect, area, []), rect);
    assert.deepEqual(stepAside(rect, area, [{x: 2025, y: 80}]), {...rect, x: 2052, y: 114});
    // No room to step aside.
    const full = {x: 1920, y: 32, w: 1270, h: 680};
    assert.deepEqual(stepAside(full, area, [full]), full);
    // A maximised one covers everything anyway.
    const place = {x: 100, y: 50, w: 500, h: 300, mx: 1};
    assert.equal(targetRect(place, rect, area, {...all, 'restore-maximized': true}, [rect]).x, 2020);
});

test('whatever is saved, the window ends up on the screen', () => {
    let seed = 7;
    const random = (min, max) => {
        seed = seed * 16807 % 2147483647;
        return min + seed % (max - min);
    };
    for (let i = 0; i < 300; i++) {
        const place = {x: random(-3000, 6000), y: random(-3000, 6000), w: random(1, 5000), h: random(1, 5000)};
        const others = Array.from({length: 20}, () => ({x: random(1920, 3200), y: random(32, 720)}));
        const rect = targetRect(place, place, area, all, others);
        assert.ok(isInside(rect, area), JSON.stringify([place, rect]));
    }
});
