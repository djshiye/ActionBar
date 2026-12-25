// SPDX-License-Identifier: GPL-2.0-or-later
// Which extensions the menu lists. Run: node --test tests/extension-menu/
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {APPS, WEBSITE, listed, managerApp, rank, toggled, webAddress} from '../../extension-menu/list.js';

const all = ['Tray Icons', 'Clipperino', 'ActionBar', 'Éclair'].map(name => ({uuid: `${name}@x`, name}));
const names = (options = {}) => listed(all, {hidden: new Set(), withHidden: false, typed: '', ...options}).map(e => e.name);

test('by name, without the hidden ones unless they are asked for', () => {
    assert.deepEqual(names(), ['ActionBar', 'Clipperino', 'Éclair', 'Tray Icons']);
    const hidden = new Set(['ActionBar@x', 'gone@x']);
    assert.deepEqual(names({hidden}), ['Clipperino', 'Éclair', 'Tray Icons']);
    assert.equal(names({hidden, withHidden: true}).length, 4);
    assert.deepEqual(names({hidden, typed: 'action'}), []);
});

test('the best fit comes first', () => {
    assert.deepEqual(names({typed: 'ic'}), ['Tray Icons', 'Clipperino', 'ActionBar'].filter(n => rank('ic', n) >= 0));
    assert.ok(rank('tray', 'Tray Icons') < rank('icons', 'Tray Icons'));
    assert.ok(rank('icons', 'Tray Icons') < rank('cons', 'Tray Icons'));
    assert.ok(rank('cons', 'Tray Icons') < rank('tcn', 'Tray Icons'));
    assert.equal(rank('xyz', 'Tray Icons'), -1);
    assert.equal(rank('snoci', 'Tray Icons'), -1);
});

test('accents, capitals and spaces around it don’t matter', () => {
    assert.deepEqual(names({typed: ' ECL '}), ['Éclair']);
    assert.equal(names({typed: '  '}).length, 4);
    assert.ok(rank('tray ic', 'Tray Icons') === 0 && rank('t ic', 'Tray Icons') > 0);
});

test('hiding and listing again', () => {
    assert.deepEqual(toggled(['a'], 'b'), ['a', 'b']);
    assert.deepEqual(toggled(['a', 'b'], 'a'), ['b']);
});

test('only addresses on the web are opened', () => {
    for (const good of ['https://example.org', 'http://example.org/a?b=c'])
        assert.equal(webAddress(good), good);
    for (const bad of [undefined, null, 5, '', 'file:///etc/passwd', 'javascript:alert(1)', 'https://', 'https://a b', ' https://a', 'mailto:a@b.c'])
        assert.equal(webAddress(bad), '', String(bad));
});

test('the extensions app that is there', () => {
    const has = (...ids) => id => ids.includes(id);
    assert.equal(managerApp('', has(...APPS)), APPS[0]);
    assert.equal(managerApp('', has(APPS[1])), APPS[1]);
    assert.equal(managerApp('mine.desktop', has('mine.desktop', ...APPS)), 'mine.desktop');
    assert.equal(managerApp('gone.desktop', has(APPS[1])), APPS[1]);
    assert.equal(managerApp('', has()), '');
    assert.equal(managerApp(WEBSITE, has(...APPS)), '');
});
