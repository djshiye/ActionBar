// SPDX-License-Identifier: GPL-2.0-or-later
// Which extensions do the same job as a part of ActionBar. While one of them is on, that part
// waits. Free of GNOME imports: the settings window and the tests use it too.

export const CONFLICTS = {
    'bar': {
        'dash-to-panel@jderose9.github.com': 'Dash to Panel',
        'aztaskbar@aztaskbar.gitlab.com': 'App Icons Taskbar',
    },
    'desktop-tweaks': {
        'just-perfection-desktop@just-perfection': 'Just Perfection',
    },
    'window-memory': {
        'deja-window@mcast.gnomext.com': 'Deja Window',
    },
    'extension-menu': {
        'extension-list@tu.berry': 'Extension List',
    },
};

/** The first of `uuids` that does the same job as `part`, or ''. */
export function conflictOf(part, uuids) {
    const known = CONFLICTS[part] ?? {};
    return uuids.find(uuid => Object.hasOwn(known, uuid)) ?? '';
}
