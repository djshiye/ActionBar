#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""The wallpaper of the demo video and the pictures: waves in blue, teal and coral, as in the videos of Everglass and
Elite.

    wallpaper.py OUT.png [light]
"""
import sys

import numpy as np
from PIL import Image

W, H = 1920, 1080


def rgb(text):
    return np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float64)


def mix(a, b, t):
    return a + (b - a) * t


x, y = np.linspace(0, 1, W), np.arange(H)[:, None]
light = "light" in sys.argv
corners = [rgb(c) for c in (("#BFE3FF", "#FFE3D6", "#8CCBFA", "#FFC9B8") if light else ("#081230", "#1B1440", "#0A1E46", "#3A1A3C"))]
across, down = x[None, :, None], (y / H)[..., None]
picture = mix(mix(corners[0], corners[1], across), mix(corners[2], corners[3], across), down)

# From the back to the front: where each wave runs,
RUNS = [
    (0.30, [(0.13, 0.75, 0.02), (0.030, 1.9, 0.30)]),
    (0.46, [(0.14, 0.70, 0.42), (0.025, 1.7, 0.10)]),
    (0.62, [(0.12, 0.80, 0.86), (0.028, 2.0, 0.55)]),
    (0.80, [(0.10, 0.85, 0.30), (0.022, 1.8, 0.80)]),
]
# and its colours along the way, its depths, its crest, and how strong its light and its shadow are.
NIGHT = [
    (["#1D4FB8", "#1A6FB4", "#1C8E98"], "#0C2464", "#7DB8FF", 0.40, 0.35),
    (["#128A90", "#1E9C94", "#3FA98A"], "#07414F", "#86EFE0", 0.40, 0.38),
    (["#D9604F", "#C64A5A", "#D8705A"], "#5E1F45", "#FFC2A8", 0.42, 0.42),
    (["#17409E", "#1B5FB6", "#14808C"], "#081A48", "#7CC4FF", 0.38, 0.48),
]
DAY = [
    (["#6FB7FF", "#58C9E8", "#7FE0D2"], "#3E8FEF", "#E6FAFF", 0.35, 0.10),
    (["#38C8C0", "#5FD6C6", "#A5EBC4"], "#1FA3B4", "#EFFFF8", 0.35, 0.12),
    (["#FF9D86", "#FF8576", "#FFB08C"], "#F0657A", "#FFEDE2", 0.35, 0.14),
    (["#2F7FF0", "#3A9BF2", "#35C4CC"], "#2360CF", "#CDEBFF", 0.35, 0.16),
]
for (base, runs), (along, deep, crest, rim, shadow) in zip(RUNS, DAY if light else NIGHT, strict=True):
    top = base + sum(high * np.sin((x * often + start) * 2 * np.pi) for high, often, start in runs)
    below = y - top[None, :] * H
    picture = picture * (1 - np.exp(np.clip(below, None, 0) / (0.045 * H)) * (below < 0) * shadow)[..., None]
    colour = np.stack([np.interp(x, [0, 0.5, 1], [rgb(c)[i] for c in along]) for i in range(3)], axis=-1)[None]
    under = np.clip(below, 0, None)
    colour = mix(colour, rgb(deep), 0.85 * (1 - np.exp(-under / (0.25 * H)))[..., None])
    colour = mix(colour, rgb(crest), rim * np.exp(-under / (0.030 * H))[..., None])
    picture = mix(picture, colour, np.clip(below / 1.6, 0, 1)[..., None])

picture += np.random.default_rng(7).normal(0, 1.5, picture.shape)       # or the soft parts show steps
Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).save(sys.argv[1])
