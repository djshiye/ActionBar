#!/bin/bash
# The container's entry point, as root: the system bus, a stand-in for logind, then the session.
set -e
HERE=/src/tests/desktop/container
cp $HERE/gdm-test.conf /usr/share/dbus-1/system.d/actionbar-test.conf
mkdir -p /run/dbus /run/systemd/seats && dbus-daemon --system --fork
(gjs $HERE/login1-stub.js >/dev/null 2>&1 &)
sleep 0.5
mkdir -p /run/user/1000 && chown dino:dino /run/user/1000 /out && chmod 700 /run/user/1000
exec runuser -u dino --whitelist-environment=AB_SCREENS,AB_SCALE -- $HERE/session.sh
