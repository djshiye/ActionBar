#!/bin/bash
# The container's entry point, as root: the system bus, a stand-in for logind, then the session.
set -e
cp /opt/lgqa/suite/container/gdm-test.conf /usr/share/dbus-1/system.d/lgqa-gdm-test.conf
mkdir -p /run/dbus /run/systemd/seats && dbus-daemon --system --fork
(gjs /opt/lgqa/suite/container/login1-stub.js >/dev/null 2>&1 &)
sleep 0.5
mkdir -p /run/user/1000 && chown dino:dino /run/user/1000 /out && chmod 700 /run/user/1000
exec runuser -u dino --whitelist-environment=AB_SCREENS,AB_SCALE -- /src/tests/desktop/session.sh
