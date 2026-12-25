// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';

import {convertLegacyDejaWindow} from '../migrate.js';
import {
    DEFAULT_OPTIONS,
    MAX_APPS,
    MAX_SLOTS,
    getSavedSlot,
    parsePerAppRules,
    parseSavedStates,
    resolveEffectiveOptions,
    sanitizeSlot,
    serializeSavedStates,
    upsertSlotState,
} from '../storage.js';

test('DEFAULT_OPTIONS matches Elite modules/deja-window/defaults.ini', () => {
    assert.deepEqual(DEFAULT_OPTIONS, {
        enabled: true,
        restoreSize: true,
        restorePosition: true,
        restoreMaximized: false,
        restoreWorkspace: false,
        switchToWorkspace: false,
        restoreMinimized: false,
        restoreAbove: false,
        restoreSticky: false,
        avoidOverlap: true,
        locked: false,
    });
});

test('sanitizeSlot strips unknown properties including window titles and omits false flags', () => {
    const slot = sanitizeSlot({
        x: 10.4,
        y: 20.6,
        w: 800,
        h: 600,
        m: 'DP-1',
        mi: 0,
        sc: 1.5,
        title: 'Secret Document Title',
        windowTitle: 'Another Secret',
        mx: false,
        mn: 0,
        ab: true,
        st: false,
        ws: 1,
    });
    assert.deepEqual(slot, {x: 10, y: 21, w: 800, h: 600, m: 'DP-1', sc: 1.5, ws: 1, ab: 1});
    assert.equal(JSON.stringify(slot).includes('Secret'), false);
    assert.equal(sanitizeSlot({x: 0, y: 0, w: 0, h: 100}), null);
    assert.equal(sanitizeSlot({x: NaN, y: 0, w: 100, h: 100}), null);
});

test('parseSavedStates recovers from corrupt JSON and rejects title-prefixed keys', () => {
    assert.deepEqual(parseSavedStates('{not valid json'), {});
    assert.deepEqual(parseSavedStates('[]'), {});
    assert.deepEqual(parseSavedStates(''), {});

    const raw = JSON.stringify({
        'org.gnome.TextEditor': [{x: 50, y: 60, w: 700, h: 500, title: 'Private'}],
        'title:Secret Report': [{x: 10, y: 10, w: 500, h: 400}],
    });
    const parsed = parseSavedStates(raw);
    assert.deepEqual(Object.keys(parsed), ['org.gnome.TextEditor']);
    assert.equal(JSON.stringify(parsed).includes('Private'), false);
});

test('upsertSlotState enforces MAX_SLOTS and MAX_APPS LRU eviction', () => {
    let states = {};
    for (let s = 0; s < MAX_SLOTS + 2; s++) {
        states = upsertSlotState(states, 'app.one', s, {x: s * 10, y: 0, w: 400, h: 300});
    }
    assert.equal(states['app.one'].length, MAX_SLOTS);
    assert.deepEqual(getSavedSlot(states, 'app.one', 0), {x: 0, y: 0, w: 400, h: 300});
    assert.deepEqual(getSavedSlot(states, 'app.one', 3), {x: 30, y: 0, w: 400, h: 300});
    // Out-of-range slot falls back to slot 0.
    assert.deepEqual(getSavedSlot(states, 'app.one', 9), {x: 0, y: 0, w: 400, h: 300});

    let many = {};
    for (let i = 0; i < MAX_APPS + 15; i++) {
        many = upsertSlotState(many, `app.${i}`, 0, {x: i, y: 0, w: 300, h: 200});
    }
    const keys = Object.keys(many);
    assert.equal(keys.length, MAX_APPS);
    assert.equal('app.0' in many, false);
    assert.equal(`app.${MAX_APPS + 14}` in many, true);

    const serialized = serializeSavedStates(many);
    assert.deepEqual(Object.keys(parseSavedStates(serialized)).length, MAX_APPS);
});

test('resolveEffectiveOptions handles global switch, exclusions, and per-app rules', () => {
    const rules = parsePerAppRules(JSON.stringify({
        'org.gnome.Terminal': {restoreMaximized: true, locked: true, title: 'ignored'},
        'title:Secret': {enabled: true},
    }));
    assert.deepEqual(rules, {'org.gnome.Terminal': {restoreMaximized: true, locked: true}});

    const excluded = new Set(['org.gnome.Calculator']);

    const globalOff = resolveEffectiveOptions({...DEFAULT_OPTIONS, enabled: false}, rules, excluded, 'org.gnome.Terminal');
    assert.equal(globalOff.active, false);

    const calc = resolveEffectiveOptions(DEFAULT_OPTIONS, rules, excluded, 'org.gnome.Calculator');
    assert.equal(calc.active, false);

    const term = resolveEffectiveOptions(DEFAULT_OPTIONS, rules, excluded, 'org.gnome.Terminal');
    assert.equal(term.active, true);
    assert.equal(term.restoreMaximized, true);
    assert.equal(term.locked, true);
    assert.equal(term.restoreSize, true);
});

test('convertLegacyDejaWindow maps Elite defaults, rules, states, and drops titles/regex', () => {
    const {hasData, updates} = convertLegacyDejaWindow({
        functionalityEnabled: true,
        windowGlobalDefaults: JSON.stringify({
            enabled: true,
            restore_size: true,
            restore_pos: true,
            restore_maximized: false,
            restore_workspace: true,
            switch_to_workspace: false,
            restore_minimized: false,
            restore_above: true,
            restore_sticky: false,
            avoid_overlap: true,
            locked: false,
            excluded_wm_classes: ['com.example.A', 'com.example.B'],
            excluded_apps: [
                {wm_class: 'com.example.B', match_mode: 'wm_class', is_regex: false},
                {wm_class: 'com.example.C', match_mode: 'wm_class', is_regex: false},
                {wm_class: 'Secret Window', match_mode: 'title', is_regex: false},
                {wm_class: '.*regex.*', match_mode: 'wm_class', is_regex: true},
            ],
        }),
        windowAppConfigs: JSON.stringify([
            {wm_class: 'com.mitchellh.ghostty', restore_size: true, restore_pos: true, restore_maximized: true, is_regex: false},
            {wm_class: '.*ghostty.*', restore_size: false, is_regex: true},
            {wm_class: 'My Private Doc', match_mode: 'title', restore_size: true, is_regex: false},
        ]),
        windowAppStates: JSON.stringify({
            'com.mitchellh.ghostty': {w: 900, h: 600, x: 100, y: 120, maximized: true, workspace: 1, title: 'Private Tab'},
            'title:My Private Doc': {w: 500, h: 400, x: 0, y: 0},
        }),
    });

    assert.equal(hasData, true);
    assert.equal(updates.enabled, true);
    assert.equal(updates['restore-workspace'], true);
    assert.equal(updates['restore-above'], true);
    assert.deepEqual(updates['excluded-wm-classes'], ['com.example.A', 'com.example.B', 'com.example.C']);

    const rules = JSON.parse(updates['per-app-rules']);
    assert.deepEqual(rules, {
        'com.mitchellh.ghostty': {restoreSize: true, restorePosition: true, restoreMaximized: true},
    });

    const states = JSON.parse(updates['saved-states']);
    assert.deepEqual(states, {
        'com.mitchellh.ghostty': [{x: 100, y: 120, w: 900, h: 600, abs: 1, mx: 1, ws: 1}],
    });
    assert.equal(JSON.stringify(updates).includes('Private'), false);
    assert.equal(JSON.stringify(updates).includes('Secret'), false);

    // Legacy functionality-enabled=false disables window memory.
    const disabled = convertLegacyDejaWindow({
        functionalityEnabled: false,
        windowGlobalDefaults: JSON.stringify({enabled: true}),
    });
    assert.equal(disabled.updates.enabled, false);
});
