// SPDX-License-Identifier: GPL-2.0-or-later
// Where icons go on the grid. Run: node --test tests/desktop-icons/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {
    cellAt, formatCell, gridSize, inOrder, layout, metrics, moveCells, nearestFree, neighbour, origin, parseCell,
} from '../../desktop-icons/app/grid.js';

const size = {cols: 4, rows: 3};
const cell = (col, row) => ({col, row});
const cells = entries => new Map(entries.map(([id, c, r]) => [id, cell(c, r)]));

test('the grid fills the area, and grows to the right when there are too many', () => {
    const m = metrics(64);
    const area = {width: 1920, height: 1032};
    const {cols, rows} = gridSize(area, m);
    assert.ok(cols * m.width <= area.width && rows * m.height <= area.height);
    assert.equal(gridSize(area, m, cols * rows + 1).cols, cols + 1);
    assert.deepEqual(gridSize({width: 10, height: 10}, m), {cols: 1, rows: 1});
});

test('a point is in a cell, also outside the grid', () => {
    const m = metrics(64);
    const {x, y} = origin(cell(2, 1), m);
    assert.deepEqual(cellAt(x + 5, y + 5, m, size), cell(2, 1));
    assert.deepEqual(cellAt(-50, 9999, m, size), cell(0, 2));
});

test('a stored cell is read back, and nothing else is', () => {
    assert.deepEqual(parseCell(formatCell(cell(3, 12))), cell(3, 12));
    for (const text of ['', null, 'a,b', '1', '-1,0', '1,2,3'])
        assert.equal(parseCell(text), null);
});

test('new icons go down, then right, around the ones with a place', () => {
    const {cells: result, fresh} = layout(['a', 'b', 'c', 'd'], cells([['b', 0, 1]]), size);
    assert.deepEqual([...result.entries()].sort(), [
        ['a', cell(0, 0)], ['b', cell(0, 1)], ['c', cell(0, 2)], ['d', cell(1, 0)],
    ]);
    assert.deepEqual(fresh, ['a', 'c', 'd']);
});

test('off the grid: moved in, and the old place stays remembered', () => {
    const saved = cells([['a', 9, 9], ['b', 3, 2]]);
    const {cells: result, fresh} = layout(['a', 'b'], saved, size);
    assert.deepEqual(result.get('b'), cell(3, 2));
    assert.deepEqual(result.get('a'), cell(2, 2));
    assert.deepEqual(fresh, []);
});

test('two with one place: the second gets a new one, to be written down', () => {
    const {cells: result, fresh} = layout(['a', 'b'], cells([['a', 1, 1], ['b', 1, 1]]), size);
    assert.notDeepEqual(result.get('a'), result.get('b'));
    assert.deepEqual(fresh, ['b']);
});

test('a full grid still gives every icon a cell of its own', () => {
    const ids = [...Array(15).keys()];
    const {cells: result} = layout(ids, new Map(), {cols: 4, rows: 3});
    assert.equal(new Set([...result.values()].map(formatCell)).size, 15);
    assert.deepEqual(nearestFree(new Set(['0,0']), cell(0, 0), {cols: 1, rows: 1}), cell(1, 0));
});

test('arranged: column by column', () => {
    assert.deepEqual(inOrder(['a', 'b', 'c', 'd'], size).get('d'), cell(1, 0));
});

test('dragging keeps the shape and never lands on another icon', () => {
    const before = cells([['a', 0, 0], ['b', 0, 1], ['c', 2, 0]]);
    const moved = moveCells(before, ['a', 'b'], cell(0, 0), cell(2, 0), size);
    assert.deepEqual(moved.get('b'), cell(2, 1));
    assert.notDeepEqual(moved.get('a'), cell(2, 0));
    const edge = moveCells(before, ['a', 'b'], cell(0, 0), cell(3, 2), size);
    assert.notDeepEqual(edge.get('a'), edge.get('b'));
});

test('arrow keys go to the nearest icon that way', () => {
    const at = cells([['a', 0, 0], ['b', 0, 1], ['c', 2, 0], ['d', 1, 2]]);
    assert.equal(neighbour(at, 'a', 'down'), 'b');
    assert.equal(neighbour(at, 'a', 'right'), 'c');
    assert.equal(neighbour(at, 'a', 'up'), null);
    assert.equal(neighbour(at, 'gone', 'up'), null);
});
