// SPDX-License-Identifier: GPL-2.0-or-later
// The bar's own rules that need no GNOME: where a dropped app goes, how big previews are, the clock at the side.
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {clockLayouts} from '../../bar/clockText.js';
import {dropResult, taskList} from '../../bar/items.js';
import {ownerOf} from '../../bar/launcherEntry.js';
import {fitPreview} from '../../bar/previewSize.js';
import {fontSize, oneLine} from '../../bar/text.js';

const keys = ['a', 'b', 'x', 'y'];      // a and b are pinned

test('a dropped app is pinned, moved or unpinned by where it lands', () => {
    assert.deepEqual(dropResult('z', false, keys, 2, 1), {pin: 1});
    assert.deepEqual(dropResult('z', true, keys, 2, 2), {pin: 2}, 'the last pinned place is still pinned');
    assert.deepEqual(dropResult('z', true, keys, 2, 3), {order: ['x', 'z', 'y'], unpin: true});
    assert.deepEqual(dropResult('z', false, keys, 2, 2), {order: ['z', 'x', 'y']});
});

test('an app that can’t be pinned only moves', () => {
    assert.deepEqual(dropResult('z', false, keys, 2, 0, false), {order: ['z', 'x', 'y']});
});

test('a window of a pinned app with its own launcher is not a pinned button', () => {
    const list = taskList(['a'], [{id: 'a', windows: [1]}], {showRunning: true, group: false, launchers: true});
    assert.deepEqual(list.map(i => [i.key, i.pinned]), [['a!', true], ['a#1', false]]);
});

test('the preview size is the height, and the width with the bar at the side', () => {
    const o = {size: 180, ratio: [16, 9], fixedX: false, fixedY: false};
    const wide = fitPreview({width: 1920, height: 1080}, {...o, vertical: false});
    assert.deepEqual([wide.width, wide.height], [320, 180]);
    const side = fitPreview({width: 1920, height: 1080}, {...o, vertical: true});
    assert.deepEqual([side.width, side.height], [180, 101]);
    const small = fitPreview({width: 100, height: 50}, {...o, vertical: false});
    assert.deepEqual([small.pictureWidth, small.pictureHeight], [100, 50], 'never bigger than the window');
});

test('the clock at the side takes as few lines as fit', () => {
    assert.deepEqual(clockLayouts('Fri Dec 25\u2002 14:05'),
        [['Fri Dec 25 14:05'], ['Fri Dec 25', '14:05'], ['Fri', 'Dec', '25', '14:05'], ['Fri', 'Dec', '25', '14', '05']]);
    assert.deepEqual(clockLayouts('Dec 25 2∶05 PM')[1], ['Dec 25', '2∶05 PM']);
    assert.deepEqual(clockLayouts('14:05').at(-1), ['14', '05']);
    assert.deepEqual(clockLayouts('Friday')[0], ['Friday']);
});

test('titles are one line, and follow GNOME’s text size', () => {
    assert.equal(oneLine(' a\n b\t c '), 'a b c');
    assert.equal(oneLine(null), '');
    assert.equal(fontSize(14), 'font-size: 10.5pt');
});

test('Evolution’s helpers count for Evolution', () => {
    assert.equal(ownerOf('org.gnome.Evolution-alarm-notify'), 'org.gnome.Evolution');
    assert.equal(ownerOf('org.telegram.desktop.desktop'), 'org.telegram.desktop');
});
