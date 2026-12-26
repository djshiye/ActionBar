// SPDX-License-Identifier: GPL-2.0-or-later
// Looks that go on top of the theme's only when somebody chose them.
// Run: node --test tests/bar/
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {Options, THEMED} from '../../bar/options.js';

const schema = readFileSync(new URL('../../schemas/org.gnome.shell.extensions.everbar.gschema.xml', import.meta.url), 'utf8');
const variant = value => ({unpack: () => value});
const options = (user, system) => new Options({
    connect: () => 1,
    get_user_value: () => user === undefined ? null : variant(user),
    get_default_value: () => variant(system),
});

test('the values that count as nobody’s choice are the ones in the schema', () => {
    for (const [key, value] of Object.entries(THEMED)) {
        const [, written] = schema.match(new RegExp(`<key name="${key}"[^>]*>\\s*<default>(.*?)</default>`));
        assert.equal(typeof value === 'string' ? `'${value}'` : String(value), written, key);
    }
});

test('a value is chosen by the person, or by the system with a default of its own', () => {
    const key = 'focus-highlight-opacity';
    assert.equal(options(undefined, 10).isChosen(key), false);
    assert.equal(options(10, 10).isChosen(key), true);
    assert.equal(options(undefined, 8).isChosen(key), true);
});
