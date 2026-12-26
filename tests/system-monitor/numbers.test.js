// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {bestSensor, busyShare, degrees, memory, memorySize, percent, processorTicks, rate, shortRate, size, speed, traffic} from '../../system-monitor/numbers.js';

test('the processor', () => {
    const a = processorTicks('cpu  100 0 100 700 100 0 0 0 50 0\ncpu0 1 1 1 1 1\n');
    assert.deepEqual(a, {total: 1000, idle: 800});
    assert.equal(busyShare(a, {total: 1100, idle: 850}), 0.5);
    assert.equal(busyShare(null, a), null);
    assert.equal(busyShare(a, a), null);
    assert.equal(processorTicks('nothing'), null);
});

test('the memory', () => {
    const {total, used, share} = memory('MemTotal:       1000 kB\nMemFree:  10 kB\nMemAvailable:    250 kB\n');
    assert.deepEqual([total, used, share], [1024000, 768000, 0.75]);
    assert.equal(memory(''), null);
});

test('the network, without what is counted twice', () => {
    const text = 'Inter-|   Receive\n face |bytes\n    lo: 5 0 0 0 0 0 0 0 5 0\n  eth0: 100 0 0 0 0 0 0 0 40 0\ndocker0: 9 0 0 0 0 0 0 0 9 0\n';
    const now = traffic(text);
    assert.deepEqual([...now], [['eth0', {down: 100, up: 40}]]);
    assert.deepEqual(speed(new Map([['eth0', {down: 0, up: 0}]]), now, 2), {down: 50, up: 20});
    assert.equal(speed(undefined, now, 2), null);
});

test('a network that comes, goes or starts again is no sudden traffic', () => {
    const wifi = {down: 5e8, up: 1e8}, cable = {down: 2e8, up: 5e7};
    const none = {down: 0, up: 0};
    assert.deepEqual(speed(new Map([['wlan0', wifi]]), new Map(), 2), none);
    assert.deepEqual(speed(new Map(), new Map([['eth0', cable]]), 2), none);
    assert.deepEqual(speed(new Map([['wlan0', wifi]]), new Map([['wlan0', {down: 5e8 + 200, up: 1e8}], ['eth0', cable]]), 2), {down: 100, up: 0});
    assert.deepEqual(speed(new Map([['eth0', cable]]), new Map([['eth0', {down: 10, up: 10}]]), 2), none);
});

test('the sensor of the processor', () => {
    const best = list => bestSensor(list.map(([name, label]) => ({name, label, path: `${name}/${label}`})))?.path;
    assert.equal(best([['nvme', 'Composite'], ['acpitz', ''], ['coretemp', 'Core 0'], ['coretemp', 'Package id 0']]), 'coretemp/Package id 0');
    assert.equal(best([['k10temp', 'Tccd1'], ['k10temp', 'Tctl']]), 'k10temp/Tctl');
    assert.equal(best([['nvme', 'Composite']]), undefined);
});

test('how they are written', () => {
    assert.deepEqual([percent(0.504), percent(null), degrees(50, true), degrees(49.6, false), degrees(null)], ['50%', '–', '122°', '50°', '–']);
    assert.deepEqual([size(500), size(7.24e9), size(16e9), size(999600), rate(1500)], ['500 B', '7.2 GB', '16 GB', '1.0 MB', '2 kB/s']);
    assert.deepEqual([memorySize(16 * 1024 ** 3), shortRate(2.14e6), shortRate(1500), shortRate(20)], ['16.0', '2.1M', '2k', '20']);
});
