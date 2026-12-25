// SPDX-License-Identifier: GPL-2.0-or-later
// Sorting, and what a rubber band or Shift+click selects.
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {band, bandSelection, range} from '../../desktop-icons/app/select.js';
import {sortItems} from '../../desktop-icons/app/sort.js';

const item = (id, more = {}) => ({id, label: id, type: 'text/plain', modified: 0, isFolder: false, ...more});
const ids = list => list.map(i => i.id);

test('by name, with numbers counted as numbers, folders first, Home and Trash before all', () => {
    const list = [item('file 10'), item('file 2'), item('z', {isFolder: true}), item('Trash', {rank: 1}), item('Home', {rank: 0})];
    assert.deepEqual(ids(sortItems(list)), ['Home', 'Trash', 'z', 'file 2', 'file 10']);
    assert.deepEqual(ids(sortItems(list, 'name', false)), ['Home', 'Trash', 'file 2', 'file 10', 'z']);
});

test('by type and by date changed', () => {
    const list = [item('a', {type: 'video/mp4', modified: 1}), item('b', {type: 'image/png', modified: 2})];
    assert.deepEqual(ids(sortItems(list, 'type')), ['b', 'a']);
    assert.deepEqual(ids(sortItems(list, 'modified')), ['b', 'a']);
    assert.deepEqual(ids(sortItems(list, 'name')), ['a', 'b']);
});

const rects = new Map([['a', {x: 0, y: 0, width: 10, height: 10}], ['b', {x: 20, y: 0, width: 10, height: 10}]]);

test('a rubber band selects what it touches, in any direction', () => {
    assert.deepEqual([...bandSelection(rects, band(25, 25, 5, 5))].sort(), ['a', 'b']);
    assert.deepEqual([...bandSelection(rects, band(40, 40, 50, 50))], []);
});

test('with Ctrl it flips, with Shift it adds', () => {
    const before = new Set(['a']);
    assert.deepEqual([...bandSelection(rects, band(0, 0, 30, 5), before, 'toggle')], ['b']);
    assert.deepEqual([...bandSelection(rects, band(22, 0, 30, 5), before, 'add')], ['a', 'b']);
});

test('Shift+click takes everything between, down the columns', () => {
    const cells = new Map([['a', {col: 0, row: 0}], ['c', {col: 1, row: 0}], ['b', {col: 0, row: 1}]]);
    assert.deepEqual([...range(cells, 'a', 'c')], ['a', 'b', 'c']);
    assert.deepEqual([...range(cells, 'c', 'b')], ['b', 'c']);
    assert.deepEqual([...range(cells, null, 'b')], ['b']);
});
