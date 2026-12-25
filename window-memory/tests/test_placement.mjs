// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';

import {
    CASCADE_STEP,
    OVERLAP_TOLERANCE,
    avoidOverlap,
    clamp,
    clampToWorkArea,
    computeRestoreRect,
    isOutsideWorkArea,
    resolveTargetMonitor,
    toRelativeState,
} from '../placement.js';

function assertInsideWorkArea(rect, wa, label = '') {
    assert.ok(rect.w >= 1 && rect.h >= 1, `${label}: positive size ${JSON.stringify(rect)}`);
    assert.ok(rect.x >= wa.x, `${label}: x (${rect.x}) >= wa.x (${wa.x})`);
    assert.ok(rect.y >= wa.y, `${label}: y (${rect.y}) >= wa.y (${wa.y})`);
    assert.ok(
        rect.x + rect.w <= wa.x + wa.width,
        `${label}: right (${rect.x + rect.w}) <= wa.right (${wa.x + wa.width})`
    );
    assert.ok(
        rect.y + rect.h <= wa.y + wa.height,
        `${label}: bottom (${rect.y + rect.h}) <= wa.bottom (${wa.y + wa.height})`
    );
}

test('clamp handles normal and inverted bounds', () => {
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(clamp(25, 0, 10), 10);
    assert.equal(clamp(50, 10, 4), 10);
});

test('clampToWorkArea shrinks oversized window (Elite 1300x780 into 1280x752)', () => {
    const wa = {x: 0, y: 28, width: 1280, height: 752};
    const result = clampToWorkArea({x: -20, y: 0, w: 1300, h: 780}, wa);
    assert.deepEqual(result, {x: 0, y: 28, w: 1280, h: 752});
    assertInsideWorkArea(result, wa, 'scale-up');
});

test('clampToWorkArea keeps shifted edge window inside work area', () => {
    const wa = {x: 1920, y: 32, width: 1280, height: 688};
    const result = clampToWorkArea({x: 3100, y: 700, w: 600, h: 400}, wa);
    assert.deepEqual(result, {x: 2600, y: 320, w: 600, h: 400});
    assertInsideWorkArea(result, wa, 'right-monitor-edge');
});

test('isOutsideWorkArea detects any edge overhang', () => {
    const wa = {x: 0, y: 32, width: 1920, height: 1048};
    assert.equal(isOutsideWorkArea({x: 0, y: 32, width: 800, height: 600}, wa), false);
    assert.equal(isOutsideWorkArea({x: 1120, y: 480, width: 800, height: 600}, wa), false);
    assert.equal(isOutsideWorkArea({x: -1, y: 32, width: 800, height: 600}, wa), true);
    assert.equal(isOutsideWorkArea({x: 0, y: 20, width: 800, height: 600}, wa), true);
    assert.equal(isOutsideWorkArea({x: 1200, y: 32, width: 800, height: 600}, wa), true);
    assert.equal(isOutsideWorkArea({x: 0, y: 600, width: 800, height: 600}, wa), true);
});

test('resolveTargetMonitor matches connector, falls back when unplugged, handles legacy abs', () => {
    const monitors = [
        {index: 0, connector: 'DP-1', geometry: {x: 0, y: 0, width: 1920, height: 1080}, workArea: {x: 0, y: 32, width: 1920, height: 1048}},
        {index: 1, connector: 'HDMI-1', geometry: {x: 1920, y: 0, width: 1280, height: 720}, workArea: {x: 1920, y: 0, width: 1280, height: 720}},
    ];

    const byConnector = resolveTargetMonitor({m: 'HDMI-1', x: 10, y: 10, w: 400, h: 300}, monitors, 0);
    assert.equal(byConnector.monitor.connector, 'HDMI-1');
    assert.equal(byConnector.usedFallback, false);

    const unplugged = resolveTargetMonitor({m: 'DP-9', x: 10, y: 10, w: 400, h: 300}, monitors, 0);
    assert.equal(unplugged.monitor.connector, 'DP-1');
    assert.equal(unplugged.usedFallback, true);

    const byIndex = resolveTargetMonitor({mi: 1, x: 10, y: 10, w: 400, h: 300}, monitors, 0);
    assert.equal(byIndex.monitor.index, 1);
    assert.equal(byIndex.usedFallback, false);

    const byLegacyAbs = resolveTargetMonitor({abs: 1, x: 2050, y: 120, w: 400, h: 300}, monitors, 0);
    assert.equal(byLegacyAbs.monitor.connector, 'HDMI-1');
    assert.equal(byLegacyAbs.usedFallback, false);

    const empty = resolveTargetMonitor({m: 'DP-1'}, [], 0);
    assert.equal(empty.monitor, null);
    assert.equal(empty.usedFallback, true);
});

test('avoidOverlap cascades diagonally when another window occupies the origin', () => {
    const wa = {x: 0, y: 32, width: 1280, height: 720};
    const rect = {x: 100, y: 100, w: 600, h: 400};
    const existing = [{x: 105, y: 104, w: 600, h: 400}];

    const placed = avoidOverlap(rect, wa, existing);
    assert.equal(placed.x, 100 + CASCADE_STEP);
    assert.equal(placed.y, 100 + CASCADE_STEP);
    assertInsideWorkArea(placed, wa, 'cascade');

    // Second cascade avoids both previous origins.
    const placed2 = avoidOverlap(rect, wa, [...existing, placed]);
    assert.equal(placed2.x, 100 + CASCADE_STEP * 2);
    assert.equal(placed2.y, 100 + CASCADE_STEP * 2);
    assertInsideWorkArea(placed2, wa, 'cascade-2');
});

test('avoidOverlap skips offset for near-full-workarea windows and wraps cleanly', () => {
    const wa = {x: 0, y: 0, width: 1000, height: 700};
    const full = {x: 0, y: 0, w: 990, h: 690};
    assert.deepEqual(avoidOverlap(full, wa, [{x: 0, y: 0, w: 990, h: 690}]), full);

    // Near bottom-right corner should wrap inside workArea.
    const corner = {x: 590, y: 390, w: 400, h: 300};
    const wrapped = avoidOverlap(corner, wa, [{x: 590, y: 390, w: 400, h: 300}]);
    assertInsideWorkArea(wrapped, wa, 'wrap');
    assert.ok(
        Math.abs(wrapped.x - corner.x) > OVERLAP_TOLERANCE ||
        Math.abs(wrapped.y - corner.y) > OVERLAP_TOLERANCE
    );
});

test('computeRestoreRect respects options and skips overlap when restoring maximized', () => {
    const wa = {x: 0, y: 32, width: 1920, height: 1048};
    const saved = {x: 100, y: 80, w: 800, h: 600, mx: 1};
    const cur = {x: 50, y: 50, w: 400, h: 300};
    const existing = [{x: 100, y: 112, w: 800, h: 600}];

    const normal = computeRestoreRect(
        saved, cur, wa,
        {restoreSize: true, restorePosition: true, restoreMaximized: false, avoidOverlap: true},
        existing
    );
    assert.equal(normal.x, 100 + CASCADE_STEP);
    assert.equal(normal.y, 112 + CASCADE_STEP);

    const max = computeRestoreRect(
        saved, cur, wa,
        {restoreSize: true, restorePosition: true, restoreMaximized: true, avoidOverlap: true},
        existing
    );
    assert.equal(max.x, 100);
    assert.equal(max.y, 112);

    const sizeOnly = computeRestoreRect(
        saved, cur, wa,
        {restoreSize: true, restorePosition: false, avoidOverlap: true},
        existing
    );
    assert.equal(sizeOnly.x, 50);
    assert.equal(sizeOnly.y, 50);
    assert.equal(sizeOnly.w, 800);
    assert.equal(sizeOnly.h, 600);

    const posOnly = computeRestoreRect(
        saved, cur, wa,
        {restoreSize: false, restorePosition: true, avoidOverlap: false},
        []
    );
    assert.equal(posOnly.x, 100);
    assert.equal(posOnly.y, 112);
    assert.equal(posOnly.w, 400);
    assert.equal(posOnly.h, 300);
});

test('toRelativeState stores connector or fallback index and omits false flags', () => {
    const wa = {x: 1920, y: 32, width: 1280, height: 688};
    const rect = {x: 2020, y: 132, width: 640, height: 480};

    const withConn = toRelativeState(rect, wa, 'HDMI-1', 1, 1.5, {
        maximized: false,
        workspace: 2,
        minimized: false,
        above: true,
        sticky: false,
    });
    assert.deepEqual(withConn, {x: 100, y: 100, w: 640, h: 480, m: 'HDMI-1', sc: 1.5, ws: 2, ab: 1});
    assert.equal('mi' in withConn, false);
    assert.equal('mx' in withConn, false);
    assert.equal('mn' in withConn, false);
    assert.equal('st' in withConn, false);

    const noConn = toRelativeState(rect, wa, '', 1, 1, {});
    assert.deepEqual(noConn, {x: 100, y: 100, w: 640, h: 480, mi: 1, sc: 1});
});

test('randomized fuzz: computeRestoreRect never places a window off screen (200 cases)', () => {
    // Deterministic LCG so test runs are reproducible.
    let seed = 0x51a7beef;
    const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 0x100000000;
    };
    const randInt = (lo, hi) => Math.floor(lo + rand() * (hi - lo + 1));

    for (let i = 0; i < 200; i++) {
        const wa = {
            x: randInt(-1920, 3840),
            y: randInt(-1080, 1080),
            width: randInt(320, 3840),
            height: randInt(240, 2160),
        };
        const saved = {
            x: randInt(-2000, 5000),
            y: randInt(-2000, 4000),
            w: randInt(50, 5000),
            h: randInt(50, 4000),
            abs: rand() < 0.3 ? 1 : undefined,
            mx: rand() < 0.2 ? 1 : undefined,
        };
        const cur = {
            x: randInt(-2000, 5000),
            y: randInt(-2000, 4000),
            w: randInt(50, 4000),
            h: randInt(50, 3000),
        };
        const existing = [];
        const nExisting = randInt(0, 6);
        for (let j = 0; j < nExisting; j++) {
            existing.push({
                x: wa.x + randInt(-200, wa.width),
                y: wa.y + randInt(-200, wa.height),
                w: randInt(100, wa.width),
                h: randInt(100, wa.height),
            });
        }
        const opts = {
            restoreSize: rand() < 0.8,
            restorePosition: rand() < 0.8,
            restoreMaximized: rand() < 0.5,
            avoidOverlap: rand() < 0.8,
        };
        const out = computeRestoreRect(saved, cur, wa, opts, existing);
        assertInsideWorkArea(out, wa, `fuzz-${i}`);
    }
});
