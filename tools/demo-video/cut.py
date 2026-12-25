#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Cuts the recorded scenes into the video, with captions, a ring where the pointer clicks and a card at the end.

    cut.py WORK REPOSITORY [--look]     --look: only WORK/look.jpg, a sheet of small pictures of the whole video
"""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

work, repo = Path(sys.argv[1]), Path(sys.argv[2])
W, H, FPS, SCALE = 1920, 1080, 60, 1.5
FADE = 0.4          # seconds from one scene into the next
SCENES = [
    ("previews", "See every window before you pick one"),
    ("order", "Put your apps in your own order"),
    ("extensions", "Turn extensions on and off from the bar"),
    ("edges", "Any edge of the screen"),
    ("dock", "A full bar, or a floating one"),
    ("memory", "Windows come back where you left them"),
]
CARD = 3.2          # seconds


def font(size, weight):
    it = ImageFont.truetype(str(work / "font.ttf"), size)
    it.set_variation_by_axes([min(32, max(14, size)), weight] if len(it.get_variation_axes()) == 2 else [weight])
    return it


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


class Scene:
    """One recording: the picture that was on the screen at any moment."""

    def __init__(self, name, caption):
        said = json.loads(json.loads((work / f"{name}.json").read_text()))
        self.slow = said["slow"] * 1e6
        self.start, self.length = said["start"], (said["end"] - said["start"]) / self.slow
        self.clicks = [((at - self.start) / self.slow, x * SCALE, y * SCALE) for at, x, y in said["clicks"]]
        self.file, self.when, self.where = open(work / f"{name}.mjpeg", "rb"), [], []
        place = 0
        for line in (work / f"{name}.idx").read_text().splitlines():
            at, size = map(int, line.split())
            self.when.append((at - self.start) / self.slow)
            self.where.append((place, size))
            place += size
        self.last = (None, None)
        self.caption = caption_picture(caption)

    def at(self, t):
        i = max(0, int(np.searchsorted(self.when, t, side="right")) - 1)
        if self.last[0] != i:
            self.file.seek(self.where[i][0])
            self.last = (i, Image.open(BytesIO(self.file.read(self.where[i][1]))).convert("RGB"))
        picture = self.last[1].copy()
        for at, x, y in self.clicks:
            ring(picture, x, y, (t - at) / 0.45)
        shown = min(ease((t - 0.25) / 0.3), ease((self.length - 0.15 - t) / 0.3))
        if shown > 0:
            put(picture, self.caption, ((W - self.caption.width) // 2, 56), shown)
        return picture


def put(picture, layer, at, opacity):
    mask = layer.getchannel("A")
    picture.paste(layer.convert("RGB"), at, mask if opacity >= 1 else mask.point(lambda v: int(v * opacity)))


def ring(picture, x, y, part):
    """Grows and fades where a button was pressed."""
    if not 0 <= part < 1:
        return
    size, big = 120, 3
    layer = Image.new("RGBA", (size * big, size * big), (255, 255, 255, 0))
    r, c = (10 + 38 * ease(part)) * big, size * big / 2
    ImageDraw.Draw(layer).ellipse([c - r, c - r, c + r, c + r], outline=(255, 255, 255, int(230 * (1 - part))), width=4 * big)
    put(picture, layer.resize((size, size), Image.Resampling.LANCZOS), (int(x - size / 2), int(y - size / 2)), 1)


def caption_picture(text):
    """White words on a dark pill with a soft shadow."""
    letters = font(34, 600)
    left, top, right, bottom = letters.getbbox(text)
    w, h, room = right - left + 72, 68, 24
    layer = Image.new("RGBA", (w + 2 * room, h + 2 * room), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.rounded_rectangle([room, room + 6, room + w, room + 6 + h], h / 2, fill=(0, 0, 0, 120))
    layer = layer.filter(ImageFilter.GaussianBlur(9))
    draw = ImageDraw.Draw(layer)
    draw.rounded_rectangle([room, room, room + w, room + h], h / 2, fill=(16, 18, 32, 235), outline=(255, 255, 255, 60), width=2)
    draw.text((room + w / 2, room + h / 2), text, font=letters, fill="white", anchor="mm")
    return layer


def card_picture():
    """The last picture: what it is, for what, and where to get it."""
    back = Image.open(work / "wallpaper.png").convert("RGB").resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(16))
    card = back.resize((W, H), Image.Resampling.BICUBIC).point(lambda v: int(v * 0.55))
    icon = subprocess.run(["rsvg-convert", "-w", "184", "-h", "184", str(repo / "pages/icon.svg")], check=True, capture_output=True)
    put(card, Image.open(BytesIO(icon.stdout)).convert("RGBA"), ((W - 184) // 2, 240), 1)
    draw = ImageDraw.Draw(card)
    for y, size, weight, colour, text in (
        (520, 124, 700, "white", "ActionBar"),
        (624, 44, 500, "white", "One bar for your apps, windows and system menus"),
        (706, 34, 400, (214, 220, 240), "GNOME 51   ·   Fedora   ·   Ubuntu   ·   Arch Linux"),
        (800, 34, 600, (150, 205, 255), "github.com/djshiye/ActionBar"),
    ):
        draw.text((W / 2, y), text, font=font(size, weight), fill=colour, anchor="mm")
    return card


def timeline():
    """When each scene begins: they lie over each other by FADE. The card is the last one."""
    begins, at = [], 0.0
    for name, caption in SCENES:
        length = Scene(name, caption).length
        begins.append((at, length))
        at += length - FADE
    return begins, at, at + CARD


def frame(scenes, begins, card, card_at, t):
    picture = None
    for scene, (begin, length) in zip(scenes, begins, strict=True):
        if begin <= t < begin + length:
            now = scene.at(t - begin)
            picture = now if picture is None else Image.blend(picture, now, ease((t - begin) / FADE))
    if t >= card_at:
        picture = card if picture is None else Image.blend(picture, card, ease((t - card_at) / FADE))
    return picture


def part(numbers):
    """Encodes some of the frames, without loss; the parts are joined and compressed at the end."""
    begins, card_at, _ = timeline()
    scenes, card = [Scene(*s) for s in SCENES], card_picture()
    out = work / f"part{numbers[0]:05}.mkv"
    encoder = subprocess.Popen(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-c:v", "libx264", "-preset", "ultrafast", "-qp", "8", "-threads", "1", "-pix_fmt", "yuv444p", str(out)],
        stdin=subprocess.PIPE)
    for n in numbers:
        encoder.stdin.write(frame(scenes, begins, card, card_at, n / FPS).tobytes())
    encoder.stdin.close()
    if encoder.wait():
        raise SystemExit("ffmpeg failed")
    return out


def look(end):
    begins, card_at, _ = timeline()
    scenes, card = [Scene(*s) for s in SCENES], card_picture()
    count, across, w, h = 40, 5, 384, 216
    sheet = Image.new("RGB", (across * w, count // across * h))
    for i in range(count):
        sheet.paste(frame(scenes, begins, card, card_at, i * (end - 0.02) / (count - 1)).resize((w, h)), (i % across * w, i // across * h))
    sheet.save(work / "look.jpg", quality=88)


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *map(str, args)], check=True)


def main():
    end = timeline()[2]
    if "--look" in sys.argv:
        look(end)
        return
    total, each = int(end * FPS), 120
    with ProcessPoolExecutor(4) as pool:
        parts = list(pool.map(part, [range(i, min(i + each, total)) for i in range(0, total, each)]))
    (work / "parts.txt").write_text("".join(f"file '{p}'\n" for p in parts))
    joined = ["-f", "concat", "-safe", "0", "-i", work / "parts.txt"]
    clean = ["-map_metadata", "-1", "-fflags", "+bitexact", "-flags:v", "+bitexact"]
    ffmpeg(*joined, "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-profile:v", "high", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", *clean, repo / "pages/media/demo.mp4")
    # Shown before the video starts: the previews, with their caption.
    ffmpeg("-ss", "3", "-i", repo / "pages/media/demo.mp4", "-frames:v", "1", "-q:v", "4", *clean, repo / "pages/media/demo-poster.jpg")
    # The README can't play a video by itself, but it does play an animated picture.
    small = work / "small"
    small.mkdir(exist_ok=True)
    for old in small.glob("*.png"):
        old.unlink()
    ffmpeg(*joined, "-vf", "fps=15,scale=960:-1:flags=lanczos", small / "%04d.png")
    frames = [Image.open(f).convert("RGB") for f in sorted(small.glob("*.png"))]
    frames[0].save(repo / "docs/media/demo.webp", save_all=True, append_images=frames[1:], duration=67, loop=0,
                   quality=72, method=4, kmin=9, kmax=30)


if __name__ == "__main__":
    main()
