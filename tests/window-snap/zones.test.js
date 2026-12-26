// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {LAYOUTS, cornerAt, keptIn, nextZone, pulledOut, rectOf, zoneAt, zonesOf} from '../../window-snap/zones.js';

const area = {x: 100, y: 0, width: 1921, height: 1033};

test('the zones of every layout fill the screen once', () => {
    for (const [name, zones] of Object.entries(LAYOUTS)) {
        for (const gap of [0, 10]) {
            const rects = zones.map(z => rectOf(z, area, gap));
            for (let x = area.x + gap; x < area.x + area.width - gap; x += 7) {
                for (let y = gap; y < area.height - gap; y += 7) {
                    const n = rects.filter(r => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height).length;
                    assert.ok(gap ? n <= 1 : n === 1, `${name} ${gap} ${x},${y}: ${n}`);
                }
            }
            for (const r of rects) {
                assert.ok(r.x >= area.x + gap && r.y >= gap);
                assert.ok(r.x + r.width <= area.x + area.width - gap && r.y + r.height <= area.height - gap);
            }
        }
    }
});

test('an upright screen has them on their side', () => {
    assert.deepEqual(zonesOf('halves', {width: 1080, height: 1920}), [[0, 0, 12, 6], [0, 6, 12, 6]]);
    assert.equal(zonesOf('nonsense', area), LAYOUTS.quarters);
});

test('the zone under the pointer', () => {
    assert.equal(zoneAt(LAYOUTS.thirds, area, 100, 0), 0);
    assert.equal(zoneAt(LAYOUTS.thirds, area, 2020, 1032), 2);
    assert.equal(zoneAt(LAYOUTS.thirds, area, 99, 500), -1);
});

test('corners, and the edges that are left to GNOME', () => {
    const m = {x: 0, y: 0, width: 1920, height: 1080};
    assert.equal(cornerAt(m, 0, 0), 'top-left');
    assert.equal(cornerAt(m, 1919, 1079), 'bottom-right');
    assert.equal(cornerAt(m, 1919, 150), 'top-right');
    assert.equal(cornerAt(m, 100, 1079), 'bottom-left');
    assert.equal(cornerAt(m, 0, 540), null);
    assert.equal(cornerAt(m, 960, 0), null);
    assert.equal(cornerAt(m, 100, 100), null);
    assert.equal(cornerAt(m, -5, 0), null);
});

test('from zone to zone', () => {
    const rects = LAYOUTS.thirds.map(z => rectOf(z, area));
    assert.equal(nextZone(rects, rects[2], 1), 0);
    assert.equal(nextZone(rects, rects[0], -1), 2);
    assert.equal(nextZone(rects, {x: 5, y: 5, width: 5, height: 5}, 1), 0);
    assert.equal(nextZone(rects, {x: 5, y: 5, width: 5, height: 5}, -1), 2);
});

test('a window wider than its zone stays on the screen', () => {
    const {x, y, width, height} = area, size = {width: 900, height: 500};
    assert.deepEqual(keptIn({x: x + width - 640, y: 300, ...size}, area), {x: x + width - 900, y: 300});
    assert.deepEqual(keptIn({x: x + 10, y: y + height - 10, ...size}, area), {x: x + 10, y: y + height - 500});
    assert.deepEqual(keptIn({x: x + 10, y: y + 10, width: width + 100, height: 5}, area), {x, y: y + 10});
});

test('pulled out, a window stays under the pointer', () => {
    const r = pulledOut({x: 200, y: 300, width: 960, height: 500}, {width: 400, height: 300}, 680, 310, area);
    assert.deepEqual(r, {x: 480, y: 300, width: 400, height: 300});
});
