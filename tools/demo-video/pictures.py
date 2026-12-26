#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Makes the pictures of the README and the website from what make.sh took of the desktop.

    pictures.py WORK OUT_DIR
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

work, out = Path(sys.argv[1]), Path(sys.argv[2])
Image.open(work / "desktop.png").convert("RGB").save(out / "desktop.webp", quality=88, method=6)
for name in ("light", "snap", "more"):
    Image.open(work / f"{name}.png").convert("RGB").resize((1920, 1080), Image.Resampling.LANCZOS).save(out / f"{name}.webp", quality=88, method=6)

# The settings window by itself, with its round corners.
x, y, w, h = (n * 2 for n in json.loads(json.loads((work / "settings.json").read_text())))
window = Image.open(work / "settings.png").convert("RGB").crop((x, y, x + w, y + h))
corners = Image.new("L", (w * 4, h * 4), 0)
ImageDraw.Draw(corners).rounded_rectangle([0, 0, w * 4 - 1, h * 4 - 1], 15 * 2 * 4, fill=255)
window.putalpha(corners.resize((w, h), Image.Resampling.LANCZOS))
window.save(out / "settings.webp", quality=90, method=6)
