// SPDX-License-Identifier: GPL-2.0-or-later
// The settings window's per-screen values, on a system with defaults of its own (Elite has them) and without.
// Run: node --test tests/prefs/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {readValue, resetValue, valueChanged, writeValue} from '../../prefs/barValues.js';

const PLAIN = {
    'panel-positions': '{}', 'panel-position': 'BOTTOM', 'panel-sizes': '{}', 'panel-size': 48,
    'panel-lengths': '{}', 'panel-anchors': '{}', 'panel-element-positions': '{}', 'primary-monitor': '',
};
const screens = [{id: 'A', index: 0, primary: true}, {id: 'B', index: 1}];

function context(system = {}) {
    const usual = {...PLAIN, ...system}, set = {};
    const get = key => set[key] ?? usual[key];
    const write = (key, value) => (set[key] = value);
    return {
        screens, scope: null, set,
        settings: {
            get_value: key => ({unpack: () => get(key)}), get_default_value: key => ({unpack: () => usual[key]}),
            get_string: get, get_int: get, set_string: write, set_int: write, reset: key => delete set[key],
        },
    };
}

for (const [name, system, size, edge] of [
    ['Everbar’s own defaults', {}, 48, 'BOTTOM'],
    ['a system’s defaults', {'panel-size': 44, 'panel-position': 'TOP', 'panel-sizes': '{"0":44,"1":44}'}, 44, 'TOP'],
]) {
    test(`${name}: nothing to reset until something is changed, and a reset brings them back`, () => {
        const ctx = context(system);
        assert.equal(readValue(ctx, 'size'), size);
        assert.equal(readValue(ctx, 'edge'), edge);
        for (const what of ['size', 'edge', 'length', 'anchor', 'elements'])
            assert.equal(valueChanged(ctx, what), false, what);

        writeValue(ctx, 'size', 60);
        assert.equal(valueChanged(ctx, 'size'), true);
        resetValue(ctx, 'size');
        assert.equal(readValue(ctx, 'size'), size);
        assert.equal(valueChanged(ctx, 'size'), false);

        ctx.scope = screens[1];
        writeValue(ctx, 'size', 60);
        assert.equal(valueChanged(ctx, 'size'), true);
        assert.equal(valueChanged(ctx, 'size', screens[0]), false);
        resetValue(ctx, 'size');
        assert.equal(readValue(ctx, 'size'), size);
        assert.equal(valueChanged(ctx, 'size'), false);
    });
}
