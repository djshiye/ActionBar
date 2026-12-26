#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Records the test desktop's screen through GNOME's own screen recording, until it is told to stop.

    capture.py FRAMES OUT_DIR/NAME      stop it with SIGINT

Writes NAME.mjpeg, one JPEG after the other, and NAME.idx: for each one when it was on the screen (GNOME's clock,
in microseconds) and how many bytes it has. GNOME sends a frame whenever something changed.
"""
import signal
import sys

import gi

gi.require_version("Gst", "1.0")
gi.require_version("GstApp", "1.0")
gi.require_version("GLibUnix", "2.0")
from gi.repository import Gio, GLib, GLibUnix, Gst, GstApp  # noqa: E402, F401

NAME = "org.gnome.Mutter.ScreenCast"
out = sys.argv[1]
Gst.init(None)
bus, loop = Gio.bus_get_sync(Gio.BusType.SESSION), GLib.MainLoop()


def call(path, interface, method, args=None):
    return bus.call_sync(NAME, path, f"{NAME}{interface}", method, args, None, 0, 10000, None)


session = call("/org/gnome/Mutter/ScreenCast", "", "CreateSession", GLib.Variant("(a{sv})", ({},))).unpack()[0]
stream = call(session, ".Session", "RecordMonitor",
              GLib.Variant("(sa{sv})", ("", {"cursor-mode": GLib.Variant("u", 1)}))).unpack()[0]
video, index = open(f"{out}.mjpeg", "wb"), open(f"{out}.idx", "w")


def frame(sink):
    buffer = sink.emit("pull-sample").get_buffer()
    data = buffer.extract_dup(0, buffer.get_size())
    video.write(data)
    index.write(f"{(buffer.pts + pipeline.get_base_time()) // 1000} {len(data)}\n")
    return Gst.FlowReturn.OK


def started(_bus, _sender, _path, _interface, _signal, args):
    global pipeline
    pipeline = Gst.parse_launch(
        f"pipewiresrc path={args.unpack()[0]} do-timestamp=true ! queue max-size-buffers=8 ! videoconvert n-threads=2 ! "
        "video/x-raw,format=Y444,colorimetry=1:4:0:0 ! jpegenc quality=96 ! appsink name=sink emit-signals=true sync=false")
    pipeline.use_clock(Gst.SystemClock.obtain())    # the same clock as GNOME Shell's, so the two can be compared
    pipeline.get_by_name("sink").connect("new-sample", frame)
    pipeline.set_state(Gst.State.PLAYING)
    print("RECORDING", flush=True)


def stop():
    pipeline.set_state(Gst.State.NULL)
    call(session, ".Session", "Stop")
    loop.quit()


bus.signal_subscribe(NAME, f"{NAME}.Stream", "PipeWireStreamAdded", stream, None, 0, started)
GLibUnix.signal_add(GLib.PRIORITY_DEFAULT, signal.SIGINT, stop)
call(session, ".Session", "Start")
loop.run()
video.close()
index.close()
print("SAVED", flush=True)
