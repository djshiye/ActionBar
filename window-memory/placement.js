// SPDX-License-Identifier: GPL-2.0-or-later
// Pure window placement, monitor resolution, clamping, and overlap avoidance.
// No GI or GNOME Shell imports so unit tests run standalone.

export const OVERLAP_TOLERANCE = 24;
export const CASCADE_STEP = 32;
export const MAX_CASCADE_STEPS = 16;

function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Clamps value into [min, max]. When max < min, returns min.
 */
export function clamp(value, min, max) {
    if (max < min)
        return min;
    return Math.max(min, Math.min(value, max));
}

function normalizeWorkArea(workArea) {
    const x = isFiniteNumber(workArea?.x) ? Math.round(workArea.x) : 0;
    const y = isFiniteNumber(workArea?.y) ? Math.round(workArea.y) : 0;
    const width = isFiniteNumber(workArea?.width) ? Math.max(1, Math.round(workArea.width)) : 1;
    const height = isFiniteNumber(workArea?.height) ? Math.max(1, Math.round(workArea.height)) : 1;
    return {x, y, width, height};
}

function normalizeRect(rect) {
    const x = isFiniteNumber(rect?.x) ? Math.round(rect.x) : 0;
    const y = isFiniteNumber(rect?.y) ? Math.round(rect.y) : 0;
    const w = isFiniteNumber(rect?.w)
        ? Math.max(1, Math.round(rect.w))
        : (isFiniteNumber(rect?.width) ? Math.max(1, Math.round(rect.width)) : 1);
    const h = isFiniteNumber(rect?.h)
        ? Math.max(1, Math.round(rect.h))
        : (isFiniteNumber(rect?.height) ? Math.max(1, Math.round(rect.height)) : 1);
    return {x, y, w, h};
}

/**
 * Shrinks and shifts a window frame rectangle so that the entire frame sits
 * inside workArea.
 */
export function clampToWorkArea(rect, workArea) {
    const wa = normalizeWorkArea(workArea);
    const r = normalizeRect(rect);

    const w = Math.max(1, Math.min(r.w, wa.width));
    const h = Math.max(1, Math.min(r.h, wa.height));
    const x = clamp(r.x, wa.x, wa.x + wa.width - w);
    const y = clamp(r.y, wa.y, wa.y + wa.height - h);

    return {x, y, w, h};
}

/**
 * Returns true if any edge of frameRect extends outside workArea.
 */
export function isOutsideWorkArea(frameRect, workArea) {
    const wa = normalizeWorkArea(workArea);
    const r = normalizeRect(frameRect);
    return (
        r.x < wa.x ||
        r.y < wa.y ||
        r.x + r.w > wa.x + wa.width ||
        r.y + r.h > wa.y + wa.height
    );
}

/**
 * Picks the target monitor for a saved window state. Falls back to the primary
 * monitor when the previously used monitor is unplugged.
 */
export function resolveTargetMonitor(saved, monitors, primaryIndex = 0) {
    if (!Array.isArray(monitors) || monitors.length === 0)
        return {monitor: null, usedFallback: true};

    const safePrimaryIdx = (Number.isInteger(primaryIndex) &&
        primaryIndex >= 0 && primaryIndex < monitors.length)
        ? primaryIndex
        : 0;
    const primary = monitors[safePrimaryIdx];

    if (saved && typeof saved === 'object') {
        if (typeof saved.m === 'string' && saved.m.trim().length > 0) {
            const matched = monitors.find(mon => mon?.connector === saved.m);
            if (matched)
                return {monitor: matched, usedFallback: false};
            return {monitor: primary, usedFallback: true};
        }

        if (Number.isInteger(saved.mi) && saved.mi >= 0 && saved.mi < monitors.length)
            return {monitor: monitors[saved.mi], usedFallback: false};

        if (saved.abs && isFiniteNumber(saved.x) && isFiniteNumber(saved.y)) {
            const matched = monitors.find(mon => {
                const geo = mon?.geometry ?? mon?.workArea;
                if (!geo)
                    return false;
                return (
                    saved.x >= geo.x &&
                    saved.x < geo.x + geo.width &&
                    saved.y >= geo.y &&
                    saved.y < geo.y + geo.height
                );
            });
            if (matched)
                return {monitor: matched, usedFallback: false};
            return {monitor: primary, usedFallback: true};
        }
    }

    return {monitor: primary, usedFallback: true};
}

function hasOriginOverlap(x, y, existingRects, tolerance) {
    for (const raw of existingRects) {
        if (!raw)
            continue;
        const r = normalizeRect(raw);
        if (Math.abs(r.x - x) <= tolerance && Math.abs(r.y - y) <= tolerance)
            return true;
    }
    return false;
}

/**
 * Offsets rect diagonally inside workArea when another window occupies nearly
 * the same top-left position, wrapping cleanly and never leaving workArea.
 */
export function avoidOverlap(rect, workArea, existingRects = []) {
    const wa = normalizeWorkArea(workArea);
    const clamped = clampToWorkArea(rect, wa);

    if (!Array.isArray(existingRects) || existingRects.length === 0)
        return clamped;

    const maxOffsetX = wa.width - clamped.w;
    const maxOffsetY = wa.height - clamped.h;
    if (maxOffsetX < OVERLAP_TOLERANCE && maxOffsetY < OVERLAP_TOLERANCE)
        return clamped;

    if (!hasOriginOverlap(clamped.x, clamped.y, existingRects, OVERLAP_TOLERANCE))
        return clamped;

    const maxX = wa.x + maxOffsetX;
    const maxY = wa.y + maxOffsetY;
    const spanX = maxOffsetX + 1;
    const spanY = maxOffsetY + 1;

    let candX = clamped.x;
    let candY = clamped.y;

    for (let step = 1; step <= MAX_CASCADE_STEPS; step++) {
        candX = wa.x + ((clamped.x - wa.x + step * CASCADE_STEP) % spanX);
        candY = wa.y + ((clamped.y - wa.y + step * CASCADE_STEP) % spanY);
        candX = clamp(candX, wa.x, maxX);
        candY = clamp(candY, wa.y, maxY);

        if (!hasOriginOverlap(candX, candY, existingRects, OVERLAP_TOLERANCE))
            return clampToWorkArea({x: candX, y: candY, w: clamped.w, h: clamped.h}, wa);
    }

    // All cascade steps overlapped; still return a valid clamped position.
    return clampToWorkArea({x: candX, y: candY, w: clamped.w, h: clamped.h}, wa);
}

/**
 * Computes the final target frame rectangle to apply on restore. Always
 * guarantees the returned rectangle fits entirely inside workArea.
 */
export function computeRestoreRect(saved, currentRect, workArea, options = {}, existingRects = []) {
    const wa = normalizeWorkArea(workArea);
    const cur = normalizeRect(currentRect);
    const hasSaved = saved && typeof saved === 'object';

    const restoreSize = Boolean(options.restoreSize && hasSaved);
    const restorePosition = Boolean(options.restorePosition && hasSaved);
    const shouldAvoidOverlap = Boolean(options.avoidOverlap);
    const restoringMaximized = Boolean(options.restoreMaximized && hasSaved && saved.mx);

    let w = restoreSize && isFiniteNumber(saved.w) && saved.w > 0 ? saved.w : cur.w;
    let h = restoreSize && isFiniteNumber(saved.h) && saved.h > 0 ? saved.h : cur.h;

    // Fit to target work area first so smaller monitors or higher display scales
    // never leave part of the window off screen or under panels.
    w = Math.max(1, Math.min(Math.round(w), wa.width));
    h = Math.max(1, Math.min(Math.round(h), wa.height));

    let x = cur.x;
    let y = cur.y;
    if (restorePosition && isFiniteNumber(saved.x) && isFiniteNumber(saved.y)) {
        x = saved.abs ? saved.x : wa.x + saved.x;
        y = saved.abs ? saved.y : wa.y + saved.y;
    }

    let target = clampToWorkArea({x, y, w, h}, wa);

    if (restorePosition && shouldAvoidOverlap && !restoringMaximized)
        target = avoidOverlap(target, wa, existingRects);

    return clampToWorkArea(target, wa);
}

/**
 * Converts a live frame rectangle into a compact work-area-relative slot state.
 * Stores monitor connector when known (falling back to monitor index only when
 * connector is unavailable) and omits false/default flags.
 */
export function toRelativeState(frameRect, workArea, monitorConnector, monitorIndex, scale, flags = {}) {
    const wa = normalizeWorkArea(workArea);
    const r = normalizeRect(frameRect);

    const state = {
        x: r.x - wa.x,
        y: r.y - wa.y,
        w: r.w,
        h: r.h,
    };

    if (typeof monitorConnector === 'string' && monitorConnector.trim().length > 0)
        state.m = monitorConnector.trim();
    else if (Number.isInteger(monitorIndex) && monitorIndex >= 0)
        state.mi = monitorIndex;

    if (isFiniteNumber(scale) && scale > 0)
        state.sc = Math.round(scale * 100) / 100;

    if (flags.maximized)
        state.mx = 1;
    if (Number.isInteger(flags.workspace) && flags.workspace >= 0)
        state.ws = flags.workspace;
    if (flags.minimized)
        state.mn = 1;
    if (flags.above)
        state.ab = 1;
    if (flags.sticky)
        state.st = 1;

    return state;
}
