// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

import {
    TWEAK_KEYS,
    TWEAK_KEY_MAP,
    animationFactorFor,
    clampKeyValue,
    clockBoxNameFor,
    cornerRadiusPixelsFor,
    lookingGlassRatioFor,
    normalizeAltTabSize,
    normalizeDashIconSize,
    notificationAlignmentFor,
    osdAlignmentFor,
    paddingPixelsFor,
    workspaceSwitcherScaleFor,
} from '../config.js';
import {convertLegacyJustPerfection} from '../migrate.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(here, '..', 'org.gnome.shell.extensions.actionbar.desktop-tweaks.gschema.xml');

test('all 70 active Just Perfection keys match schema XML and Elite defaults.ini', () => {
    assert.equal(TWEAK_KEYS.length, 70);

    const xml = fs.readFileSync(schemaPath, 'utf8');
    // Extract the main schema block (before relocatable legacy reader schema)
    const mainMatch = xml.match(
        /<schema id="org\.gnome\.shell\.extensions\.actionbar\.desktop-tweaks"[\s\S]*?<\/schema>/
    );
    assert.ok(mainMatch, 'Main schema block present');
    const mainBlock = mainMatch[0];

    const keyBlocks = [...mainBlock.matchAll(/<key name="([^"]+)" type="([^"]+)">([\s\S]*?)<\/key>/g)];
    const schemaKeys = new Map();
    for (const [, name, type, body] of keyBlocks) {
        const def = body.match(/<default>([^<]+)<\/default>/)?.[1];
        const rng = body.match(/<range min="(-?\d+)" max="(-?\d+)"\/>/);
        schemaKeys.set(name, {
            type,
            defaultText: def,
            min: rng ? Number(rng[1]) : undefined,
            max: rng ? Number(rng[2]) : undefined,
        });
    }

    assert.ok(schemaKeys.has('imported-from'), 'Internal imported-from key present');
    assert.equal(schemaKeys.get('imported-from').type, 's', 'imported-from must be string so prefs/partPage.js hides it');
    assert.equal(schemaKeys.size, TWEAK_KEYS.length + 1, 'Main schema matches TWEAK_KEYS + imported-from');

    for (const spec of TWEAK_KEYS) {
        const found = schemaKeys.get(spec.key);
        assert.ok(found, `Key missing from schema XML: ${spec.key}`);
        assert.equal(found.type, spec.type, `Type mismatch for ${spec.key}`);
        assert.equal(found.defaultText, String(spec.defaultValue), `Default mismatch for ${spec.key}`);
        if (spec.type === 'i') {
            assert.equal(found.min, spec.min, `Min mismatch for ${spec.key}`);
            assert.equal(found.max, spec.max, `Max mismatch for ${spec.key}`);
        }
        assert.ok(Array.isArray(spec.surfaces) && spec.surfaces.length > 0, `Surfaces tagged for ${spec.key}`);
    }

    // Check Elite's three defaults.ini overrides specifically.
    assert.equal(TWEAK_KEY_MAP['panel-in-overview'].defaultValue, true);
    assert.equal(TWEAK_KEY_MAP['startup-status'].defaultValue, 0);
    assert.equal(TWEAK_KEY_MAP.theme.defaultValue, true);

    // Check relocatable reader schema contains all 70 keys and no path attribute.
    const readerMatch = xml.match(
        /<schema id="org\.gnome\.shell\.extensions\.actionbar\.desktop-tweaks\.legacy-just-perfection">([\s\S]*?)<\/schema>/
    );
    assert.ok(readerMatch, 'Relocatable reader schema present without path attribute');
    const readerKeys = [...readerMatch[1].matchAll(/<key name="([^"]+)"/g)].map(m => m[1]);
    assert.equal(readerKeys.length, 70);
    for (const spec of TWEAK_KEYS)
        assert.ok(readerKeys.includes(spec.key), `Reader schema missing ${spec.key}`);
});

test('pure value resolver helpers return expected mappings', () => {
    assert.deepEqual(animationFactorFor(0), {disable: true, factor: null});
    assert.deepEqual(animationFactorFor(1), {disable: false, factor: null});
    assert.deepEqual(animationFactorFor(2), {disable: false, factor: 0.01});
    assert.deepEqual(animationFactorFor(8), {disable: false, factor: 3.0});

    assert.deepEqual(osdAlignmentFor(0), {x: 'CENTER', y: 'END', isDefault: true});
    assert.deepEqual(osdAlignmentFor(1), {x: 'START', y: 'START', isDefault: false});
    assert.deepEqual(osdAlignmentFor(8), {x: 'CENTER', y: 'CENTER', isDefault: false});
    assert.deepEqual(osdAlignmentFor(9), {x: 'END', y: 'CENTER', isDefault: false});

    assert.deepEqual(notificationAlignmentFor(1), {x: 'CENTER', y: 'START', isBottom: false, isDefault: true});
    assert.deepEqual(notificationAlignmentFor(3), {x: 'START', y: 'END', isBottom: true, isDefault: false});
    assert.deepEqual(notificationAlignmentFor(5), {x: 'END', y: 'END', isBottom: true, isDefault: false});

    assert.equal(paddingPixelsFor(0), null);
    assert.equal(paddingPixelsFor(1), 0);
    assert.equal(paddingPixelsFor(10), 9);
    assert.equal(paddingPixelsFor(61), 60);

    assert.equal(cornerRadiusPixelsFor(0), null);
    assert.equal(cornerRadiusPixelsFor(1), 0);
    assert.equal(cornerRadiusPixelsFor(16), 15);

    assert.equal(lookingGlassRatioFor(0), null);
    assert.equal(lookingGlassRatioFor(5), 0.5);
    assert.equal(lookingGlassRatioFor(9), 0.9);

    assert.equal(workspaceSwitcherScaleFor(0), null);
    assert.equal(workspaceSwitcherScaleFor(15), 0.15);

    assert.equal(clockBoxNameFor(0), 'center');
    assert.equal(clockBoxNameFor(1), 'right');
    assert.equal(clockBoxNameFor(2), 'left');

    assert.equal(normalizeDashIconSize(32), 32);
    assert.equal(normalizeDashIconSize(33), 0);
    assert.equal(normalizeAltTabSize(128), 128);
    assert.equal(normalizeAltTabSize(99), 0);
});

test('clampKeyValue and convertLegacyJustPerfection drop obsolete keys and clamp ranges', () => {
    assert.deepEqual(clampKeyValue('panel', false), {valid: true, value: false});
    assert.deepEqual(clampKeyValue('panel', 'false'), {valid: false});
    assert.deepEqual(clampKeyValue('panel-size', 99), {valid: true, value: 64});
    assert.deepEqual(clampKeyValue('panel-size', -5), {valid: true, value: 0});
    assert.deepEqual(clampKeyValue('unknown-key', true), {valid: false});

    const {hasData, updates} = convertLegacyJustPerfection({
        panel: false,
        'panel-in-overview': false,
        'startup-status': 1,
        'panel-size': 120,
        'animation': 4,
        'panel-corner-size': 10,
        'support-notifier-type': 1,
        'support-notifier-showed-version': 38,
        'nonexistent-key': true,
    });
    assert.equal(hasData, true);
    assert.deepEqual(updates, {
        panel: false,
        'panel-in-overview': false,
        'startup-status': 1,
        'panel-size': 64,
        animation: 4,
    });
    assert.deepEqual(convertLegacyJustPerfection({}), {hasData: false, updates: {}});
});
