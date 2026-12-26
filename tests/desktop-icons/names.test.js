// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {isShownName, nameProblem, numbered, stemLength} from '../../desktop-icons/app/names.js';

test('hidden and backup files are not shown', () => {
    assert.deepEqual(['a', '.a', 'a~'].map(isShownName), [true, false, false]);
});

test('renaming selects the name without its ending', () => {
    assert.equal(stemLength('photo.jpg'), 5);
    assert.equal(stemLength('backup.tar.gz'), 6);
    assert.equal(stemLength('.profile'), 8);
    assert.equal(stemLength('README'), 6);
    assert.equal(stemLength('version 1.2', true), 11);
    assert.equal(stemLength('😀.txt'), 1);
});

test('a clash gets a number before the ending', () => {
    assert.equal(numbered('name.txt', 1), 'name.txt');
    assert.equal(numbered('name.txt', 2), 'name (2).txt');
    assert.equal(numbered('a.tar.gz', 3), 'a (3).tar.gz');
    assert.equal(numbered('v1.0', 2, true), 'v1.0 (2)');
    assert.equal(numbered(`${'a'.repeat(251)}.txt`, 2), `${'a'.repeat(247)} (2).txt`);
    const long = numbered(`${'😀'.repeat(62)}.txt`, 12);
    assert.equal(long, `${'😀'.repeat(61)} (12).txt`);
});

test('names that can’t be used are explained', () => {
    assert.equal(nameProblem('fine.txt'), '');
    for (const name of ['', '  ', 'a/b', '.', '..', 'x'.repeat(256)])
        assert.notEqual(nameProblem(name), '', name);
    assert.match(nameProblem('taken', n => n === 'taken'), /already/);
});
