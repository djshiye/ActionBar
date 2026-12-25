// SPDX-License-Identifier: GPL-2.0-or-later
// Window memory's settings: what comes back when an app opens, and the apps that do it differently.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {OPTIONS, parsePlaces, parseRules, placesText, rulesText} from '../window-memory/rules.js';
import {choiceRow, group, label, page, sensitiveWhen, subpage, switchRow} from './rows.js';

const TITLES = {
    'restore-size': 'Size',
    'restore-position': 'Place and screen',
    'restore-maximized': 'Maximised',
    'restore-workspace': 'Workspace',
    'switch-to-workspace': 'Go to that workspace',
    'restore-minimized': 'Minimised',
    'restore-above': 'Always on top',
    'restore-sticky': 'On every workspace',
    'avoid-overlap': 'Step aside for other windows',
    'locked': 'Keep the saved places as they are',
};

/** The app with this WM_CLASS among the installed ones, or null. */
function findApp(name, installed) {
    const id = name.toLowerCase();
    return installed.find(app => app.get_id()?.toLowerCase() === `${id}.desktop`) ??
        installed.find(app => app.get_startup_wm_class?.()?.toLowerCase() === id) ?? null;
}

function button(text, onClick, classes = []) {
    const result = new Gtk.Button({label: text, valign: Gtk.Align.CENTER, css_classes: classes});
    result.connect('clicked', onClick);
    return result;
}

/** One app: a switch for all of it, and folded out what it does differently. */
function appRow(ctx, name, app) {
    const {settings} = ctx;
    const title = app?.get_display_name() ?? name;
    const row = new Adw.ExpanderRow({title, use_markup: false});
    row.add_prefix(new Gtk.Image({gicon: app?.get_icon() ?? new Gio.ThemedIcon({name: 'application-x-executable'}), pixel_size: 32}));
    const read = () => parseRules(settings.get_string('per-app-rules')).get(name) ?? {};
    const write = (key, value) => {
        const rules = parseRules(settings.get_string('per-app-rules'));
        const rule = {...rules.get(name), [key]: value};
        if (value === undefined)
            delete rule[key];
        if (Object.keys(rule).length)
            rules.set(name, rule);
        else
            rules.delete(name);
        settings.set_string('per-app-rules', rulesText(rules));
    };

    const takesPart = new Gtk.Switch({valign: Gtk.Align.CENTER});
    label(takesPart, `Remember the windows of ${title}`);
    row.add_suffix(takesPart);
    takesPart.connect('notify::active', () => {
        if (takesPart.active !== (read().enabled !== false))
            write('enabled', takesPart.active ? undefined : false);
    });
    const choices = OPTIONS.map(key => {
        const {row: choice, set} = choiceRow({title: TITLES[key]}, value => write(key, value ?? undefined));
        row.add_row(choice);
        return [key, choice, set];
    });
    const forget = new Adw.ActionRow({title: 'Its saved places'});
    forget.add_suffix(button('Forget', () => {
        const places = parsePlaces(settings.get_string('saved-states'));
        places.delete(name);
        settings.set_string('saved-states', placesText(places));
    }));
    row.add_row(forget);

    ctx.watch(['per-app-rules', ...OPTIONS], () => {
        const rule = read();
        takesPart.active = rule.enabled !== false;
        for (const [key, choice, set] of choices) {
            const usual = settings.get_boolean(key) ? 'As above: yes' : 'As above: no';
            set(rule[key] ?? null, [[null, usual], [true, 'Yes'], [false, 'No']]);
            choice.sensitive = takesPart.active;
        }
        const own = Object.keys(rule).filter(key => key !== 'enabled').length;
        row.subtitle = !takesPart.active ? 'Left alone' : own ? 'Has its own settings' : '';
    });
    ctx.watch(['saved-states'], () => {
        forget.sensitive = parsePlaces(settings.get_string('saved-states')).has(name);
    });
    return row;
}

function appsGroup(ctx, result) {
    const {settings} = ctx;
    const apps = group(result, 'Your apps', 'They show up here once their windows have a saved place.');
    apps.header_suffix = button('Forget all places', () => settings.reset('saved-states'), ['flat']);
    const installed = Gio.AppInfo.get_all();
    const nothing = new Adw.ActionRow({title: 'No places saved yet', css_classes: ['dim-label']});
    apps.add(nothing);
    const rows = new Set();
    ctx.watch(['saved-states', 'per-app-rules'], () => {
        const places = parsePlaces(settings.get_string('saved-states'));
        const names = [...new Set([...places.keys(), ...parseRules(settings.get_string('per-app-rules')).keys()])];
        apps.header_suffix.sensitive = places.size > 0;
        // Rows stay while the window is open, so nothing jumps when an app has nothing of its own any more.
        const fresh = names.filter(name => !rows.has(name)).map(name => [name, findApp(name, installed)]);
        const shownName = ([name, app]) => app?.get_display_name() ?? name;
        for (const [name, app] of fresh.sort((a, b) => shownName(a).localeCompare(shownName(b)))) {
            rows.add(name);
            apps.add(appRow(ctx, name, app));
        }
        nothing.visible = rows.size === 0;
    });
}

export function windowsPage(ctx) {
    const result = page('What comes back', 'preferences-system-windows-symbolic', 'windows');
    const row = (key, subtitle) => switchRow(ctx, key, TITLES[key], subtitle);

    const back = group(result, 'When an app opens, bring back', 'As you left its windows.');
    back.add(row('restore-size'));
    back.add(row('restore-position'));
    back.add(row('restore-maximized'));
    back.add(row('restore-workspace'));
    back.add(sensitiveWhen(ctx, row('switch-to-workspace', 'Otherwise the window opens there out of sight'),
        ['restore-workspace'], s => s.get_boolean('restore-workspace')));
    back.add(row('restore-minimized'));
    back.add(row('restore-above'));
    back.add(row('restore-sticky'));

    const how = group(result, 'How');
    how.add(row('avoid-overlap', 'When a window is already in that place'));
    how.add(row('locked', 'Moving a window no longer changes where it opens'));

    appsGroup(ctx, result);
    return subpage('What comes back', result);
}
