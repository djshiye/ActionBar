#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
# Inside the test container: keeps only the first N screens, as if the others were unplugged.
#   screens.py N [scale]
import sys
from gi.repository import Gio, GLib

DISPLAYS = ("org.gnome.Mutter.DisplayConfig", "/org/gnome/Mutter/DisplayConfig", "org.gnome.Mutter.DisplayConfig")
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
serial, monitors, _logical, _props = bus.call_sync(*DISPLAYS, "GetCurrentState", None, None, 0, -1, None).unpack()
count, wanted = int(sys.argv[1]), float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
layout, x = [], 0
for i, (spec, modes, _p) in enumerate(monitors[:count]):
    mode = next((m for m in modes if m[6].get("is-current")), None) or next((m for m in modes if m[6].get("is-preferred")), modes[0])
    scale = min(mode[5], key=lambda s: abs(s - wanted))
    layout.append((x, 0, scale, 0, i == 0, [(spec[0], mode[0], {})]))
    x += round(mode[1] / scale)
bus.call_sync(*DISPLAYS, "ApplyMonitorsConfig", GLib.Variant("(uua(iiduba(ssa{sv}))a{sv})", (serial, 1, layout, {})), None, 0, -1, None)
