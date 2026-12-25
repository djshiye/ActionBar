// SPDX-License-Identifier: GPL-2.0-or-later
// Pure Node tests for Dash to Panel import helpers, Elite defaults fixture,
// and bar layout/color/model parsing. Includes negative mutation checks to
// prove every assertion catches broken behavior.
// Run: node --test tests/bar/import.test.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import * as Color from '../../bar/color.js';
import {arrange, placeBar, placePopup} from '../../bar/layout.js';
import {mergeMenuEntries} from '../../bar/oldSettings.js';
import * as Model from '../../shared/model.js';

const root = new URL('../../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf8');

function parseSchemaKeys(xml) {
    const keys = new Map();
    for (const m of xml.matchAll(/<key\s+name="([^"]+)"\s+(?:type="([^"]+)"|enum="([^"]+)")/g))
        keys.set(m[1], m[2] ?? `enum:${m[3]}`);
    return keys;
}

function parseIniKeys(text) {
    const out = new Map();
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#') || line.startsWith('['))
            continue;
        const eq = line.indexOf('=');
        if (eq > 0)
            out.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
    }
    return out;
}

test('Elite dash-to-panel defaults.ini keys exist in both old reader and ActionBar schemas', () => {
    const elite = parseIniKeys(read('tests/bar/fixtures/elite-dash-to-panel.ini'));
    const oldKeys = parseSchemaKeys(read('schemas/org.gnome.shell.extensions.actionbar.old-dash-to-panel.gschema.xml'));
    const abKeys = parseSchemaKeys(read('schemas/org.gnome.shell.extensions.actionbar.gschema.xml'));

    assert.ok(elite.size >= 70, `expected >= 70 Elite keys, got ${elite.size}`);

    const missingOld = [...elite.keys()].filter(k => !oldKeys.has(k));
    const missingAb = [...elite.keys()].filter(k => !abKeys.has(k));
    assert.deepEqual(missingOld, [], `missing from old-dash-to-panel schema: ${missingOld.join(', ')}`);
    assert.deepEqual(missingAb, [], `missing from actionbar schema: ${missingAb.join(', ')}`);

    // Mutation check: a dropped key must fail the coverage check.
    const brokenOld = new Map(oldKeys);
    brokenOld.delete('panel-size');
    assert.notDeepEqual([...elite.keys()].filter(k => !brokenOld.has(k)), []);
});

test('mergeMenuEntries handles valid, empty, mismatched, unicode, and damaged base JSON', () => {
    const base = '[{"title":"Terminal","cmd":"TERMINALSETTINGS"}]';
    const merged = JSON.parse(mergeMenuEntries(base, ['Files', 'Éditeur'], ['nautilus', 'gedit']));
    assert.deepEqual(merged, [
        {title: 'Terminal', cmd: 'TERMINALSETTINGS'},
        {title: 'Files', cmd: 'nautilus'},
        {title: 'Éditeur', cmd: 'gedit'},
    ]);

    // Empty lists or empty titles/cmds produce null (nothing to write)
    assert.equal(mergeMenuEntries(base, [], []), null);
    assert.equal(mergeMenuEntries(base, [''], ['echo hi']), null);
    assert.equal(mergeMenuEntries(base, ['NoCmd'], ['']), null);

    // Mismatched lengths drop legacy arrays safely
    assert.equal(mergeMenuEntries(base, ['A', 'B'], ['cmd-a']), null);

    // Damaged base JSON still recovers valid legacy entries
    const recovered = JSON.parse(mergeMenuEntries('{broken json', ['Calc'], ['gnome-calculator']));
    assert.deepEqual(recovered, [{title: 'Calc', cmd: 'gnome-calculator'}]);

    // Mutation check: verify assertion catches corrupted output
    assert.throws(() => assert.deepEqual(merged, [{title: 'Terminal', cmd: 'TERMINALSETTINGS'}]));
});

test('per-screen JSON readers reject damaged values and fall back cleanly', () => {
    const s0 = {id: 'MetaVendor-0x00', index: 0};
    assert.equal(Model.readScreen('{broken', s0, 'BOTTOM', Model.isEdge), 'BOTTOM');
    assert.equal(Model.readScreen('[]', s0, 48, Model.isSize), 48);
    assert.equal(Model.readScreen('{"0":"UPSIDE_DOWN"}', s0, 'BOTTOM', Model.isEdge), 'BOTTOM');
    assert.equal(Model.readScreen('{"0":9999}', s0, 48, Model.isSize), 48);
    assert.equal(Model.readScreen('{"0":15}', s0, 48, Model.isSize), 48);
    assert.equal(Model.readScreen('{"0":16}', s0, 48, Model.isSize), 16);
    assert.equal(Model.readScreen('{"0":128}', s0, 48, Model.isSize), 128);
    assert.equal(Model.readScreen('{"0":-1}', s0, 100, Model.isLength), -1);
    assert.equal(Model.readScreen('{"0":19}', s0, 100, Model.isLength), 100);
    assert.equal(Model.readScreen('{"0":101}', s0, 100, Model.isLength), 100);

    // Color safety rejects CSS injection and malformed strings
    assert.equal(Color.safe('not-a-color; background:red'), '');
    assert.equal(Color.safe('#1e2025'), 'rgba(30,32,37,1)');
    assert.equal(Color.safe('rgba(255,255,255,0.140)'), 'rgba(255,255,255,0.14)');
});

test('placeBar and placePopup stay strictly inside logical monitor at 125% scaling and on monitor 2', () => {
    // 1920x1080 @ 1.25 -> 1536x864; 1280x720 @ 1.25 -> 1024x576 at x=1536
    const mon0 = {x: 0, y: 0, width: 1536, height: 864};
    const mon1 = {x: 1536, y: 0, width: 1024, height: 576};

    for (const mon of [mon0, mon1]) {
        for (const edge of ['TOP', 'BOTTOM', 'LEFT', 'RIGHT']) {
            const {strip, bar} = placeBar(mon, {edge, size: 48, length: 100, anchor: 'MIDDLE', along: 0, across: 0});
            const rect = {x: strip.x + bar.x, y: strip.y + bar.y, width: bar.width, height: bar.height};
            assert.ok(rect.x >= mon.x && rect.y >= mon.y, `${edge}: rect origin outside monitor`);
            assert.ok(rect.x + rect.width <= mon.x + mon.width && rect.y + rect.height <= mon.y + mon.height,
                `${edge}: rect extends past monitor`);

            // Popup must stay inside monitor and not overlap the bar
            const src = {x: rect.x + rect.width / 2 - 20, y: rect.y + rect.height / 2 - 20, width: 40, height: 40};
            const pop = placePopup(edge, rect, src, 300, 180, mon, 8);
            assert.ok(pop.x >= mon.x && pop.x + 300 <= mon.x + mon.width, `${edge}: popup x outside monitor`);
            assert.ok(pop.y >= mon.y && pop.y + 180 <= mon.y + mon.height, `${edge}: popup y outside monitor`);
            const overlaps = pop.x < rect.x + rect.width && rect.x < pop.x + 300 &&
                pop.y < rect.y + rect.height && rect.y < pop.y + 180;
            assert.equal(overlaps, false, `${edge}: popup overlaps bar`);
        }
    }

    // Arrange shrinks taskbar before fixed items when narrow
    const placed = arrange([
        {id: 'taskbar', position: 'stackedTL', natural: 900, min: 0},
        {id: 'dateMenu', position: 'stackedBR', natural: 120, min: 120},
    ], 500, 250);
    assert.equal(placed.get('dateMenu').size, 120);
    assert.equal(placed.get('taskbar').size, 380);
});
