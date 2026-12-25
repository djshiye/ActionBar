// SPDX-License-Identifier: GPL-2.0-or-later
// No setting is forgotten: every key of the schemas is named in the settings window.
// Run: node --test tests/prefs/
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');

const keys = ['', '.desktop-tweaks', '.window-memory', '.extension-menu', '.keep-awake', '.window-snap',
    '.system-monitor', '.desktop-icons'].flatMap(part =>
    [...read(`schemas/org.gnome.shell.extensions.actionbar${part}.gschema.xml`).matchAll(/<key name="([^"]+)"/g)].map(m => m[1]));
// backup.js only checks and copies keys, so a name there doesn't count as a control.
const code = ['prefs.js', ...readdirSync(new URL('prefs/', root)).filter(f => f !== 'backup.js').map(f => `prefs/${f}`)]
    .map(read).join('\n');

// Not offered on purpose.
const HIDDEN = [/^parts-waiting$/, /^imported$/, /^replaced-extensions$/, /^changed-start-in-overview$/, /^app-(shift-|ctrl-)?hotkey-(kp-)?\d+$/];
// Offered under a name built in code.
const BUILT = {
    'dot-color-': ['1', '2', '3', '4'],
    'dot-color-unfocused-': ['1', '2', '3', '4'],
    'animate-appicon-hover-animation-': ['type', 'convexity', 'duration', 'extent', 'rotation', 'travel', 'zoom'],
};

const named = text => new RegExp(`['\`]${text}['\`]`).test(code);
const built = key => Object.entries(BUILT).some(([prefix, ends]) => {
    const end = key.slice(prefix.length);
    if (!key.startsWith(prefix) || !ends.includes(end))
        return false;
    return code.includes(`\`${prefix}\${`) ||
        code.includes(`'${prefix}'`) && code.includes(`\${PREFIX}${end}`);
});

test('the schema was read', () => {
    assert.ok(keys.length > 200, `only ${keys.length} keys`);
});

test('every key can be reached in the settings window', () => {
    const missing = keys.filter(k => !HIDDEN.some(h => h.test(k)) && !named(k) && !built(k));
    assert.deepEqual(missing, []);
});

test('the code names no key that does not exist', () => {
    const used = [...code.matchAll(/(?:ctx, |get_\w+\(|set_\w+\(|reset\()'([a-z]+(?:-[a-z0-9]+)+)'/g)].map(m => m[1])
        .filter(k => !k.endsWith('-symbolic') && !/^(window-memory|desktop-tweaks|extension-menu|keep-awake|window-snap|system-monitor|desktop-icons)$/.test(k));
    assert.deepEqual([...new Set(used)].filter(k => !keys.includes(k)), []);
});
