// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {FOREVER, IDLE, OFF, SUSPEND, endOf, flagsFor, isOn, nextLook} from '../../keep-awake/times.js';

test('it ends when it should', () => {
    assert.equal(endOf(30, 1000), 1801000);
    assert.equal(endOf(FOREVER, 1000), FOREVER);
    assert.ok(isOn(FOREVER, 5));
    assert.ok(!isOn(OFF, 5));
    assert.ok(isOn(6, 5) && !isOn(5, 5));
    assert.equal(nextLook(1e9, 0), 60000);
    assert.equal(nextLook(500, 0), 500);
    assert.equal(nextLook(0, 500), 0);
});

test('what GNOME is asked for', () => {
    assert.equal(flagsFor({isWanted: false, keepsScreen: true}), 0);
    assert.equal(flagsFor({isWanted: true, keepsScreen: true}), SUSPEND | IDLE);
    assert.equal(flagsFor({isWanted: true, keepsScreen: false}), SUSPEND);
});
