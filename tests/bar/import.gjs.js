// SPDX-License-Identifier: GPL-2.0-or-later
// GJS + real dconf import tests for bar/importSettings.js.
// It writes to dconf, so it must run with a session bus and a HOME of its own (never real user settings!).
// tests/desktop/desktop.sh import does that; by hand:
//   HOME=$(mktemp -d) dbus-run-session -- gjs -m tests/bar/import.gjs.js <built-extension-dir> <elite-ini-path>
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const [extDir, eliteIniPath] = ARGV;
if (!extDir || !eliteIniPath) {
    printerr('Usage: gjs -m tests/bar/import.gjs.js <built-extension-dir> <elite-ini-path>');
    System.exit(2);
}

const {importSettings} = await import(`file://${extDir}/bar/importSettings.js`);
const schemaDir = GLib.build_filenamev([extDir, 'schemas']);
const source = Gio.SettingsSchemaSource.new_from_directory(
    schemaDir, Gio.SettingsSchemaSource.get_default(), false);
const abSchema = source.lookup('org.gnome.shell.extensions.everbar', false);
const oldSchema = source.lookup('org.gnome.shell.extensions.everbar.old-dash-to-panel', false);

const settings = new Gio.Settings({settings_schema: abSchema});
const old = new Gio.Settings({settings_schema: oldSchema});

const results = {passed: [], failed: []};

function runSubprocess(argv, stdinText = null) {
    const flags = Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE |
        (stdinText !== null ? Gio.SubprocessFlags.STDIN_PIPE : 0);
    const proc = Gio.Subprocess.new(argv, flags);
    const [ok, stdout, stderr] = proc.communicate_utf8(stdinText, null);
    if (!ok || !proc.get_successful())
        throw new Error(`Command failed (${argv.join(' ')}): ${stderr}`);
    return stdout ?? '';
}

function resetDconf(path) {
    runSubprocess(['dconf', 'reset', '-f', path]);
    Gio.Settings.sync();
}

function loadDconf(path, iniText) {
    resetDconf(path);
    if (iniText)
        runSubprocess(['dconf', 'load', path], iniText);
    Gio.Settings.sync();
}

function dumpDconf(path) {
    Gio.Settings.sync();
    return runSubprocess(['dconf', 'dump', path]);
}

function assertCheck(name, condition, detail = '') {
    print(`${condition ? 'PASS' : 'FAIL'}: ${name}${condition || !detail ? '' : ` — ${detail}`}`);
    results[condition ? 'passed' : 'failed'].push(name);
}

function verifyEliteImport(targetSettings, expectedKeysCount) {
    const mismatches = [];
    let matched = 0;
    for (const k of oldSchema.list_keys()) {
        const ov = old.get_user_value(k);
        if (ov === null)
            continue;
        if (!abSchema.has_key(k)) {
            mismatches.push(`${k}: missing in everbar schema`);
            continue;
        }
        const nv = targetSettings.get_user_value(k);
        if (nv === null)
            mismatches.push(`${k}: not written (expected ${ov.print(true)})`);
        else if (!ov.equal(nv))
            mismatches.push(`${k}: got ${nv.print(true)}, want ${ov.print(true)}`);
        else
            matched++;
    }
    return {matched, expectedKeysCount, mismatches};
}

// ---- Precondition: Dash to Panel itself is NOT installed ----
const dtpInstalled = Gio.SettingsSchemaSource.get_default().lookup('org.gnome.shell.extensions.dash-to-panel', true);
assertCheck(
    'precondition: Dash to Panel schema is not installed on system',
    dtpInstalled === null,
    'expected null so import uses Everbar reader schema'
);

// ---- 1. Elite modules/dash-to-panel/defaults.ini full import ----
const [readOk, eliteBytes] = GLib.file_get_contents(eliteIniPath);
if (!readOk)
    throw new Error(`Could not read ${eliteIniPath}`);
const eliteText = new TextDecoder().decode(eliteBytes);

resetDconf('/org/gnome/shell/extensions/everbar/');
loadDconf('/org/gnome/shell/extensions/dash-to-panel/', eliteText);
const eliteBefore = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
const eliteCount = eliteBefore.split('\n').filter(l => l.includes('=')).length;

importSettings(settings);
Gio.Settings.sync();

const eliteAfter = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
const eliteCheck = verifyEliteImport(settings, eliteCount);
assertCheck(
    `import Elite defaults.ini (${eliteCount} keys) without Dash to Panel installed`,
    eliteCheck.matched === eliteCount && eliteCheck.mismatches.length === 0,
    `matched=${eliteCheck.matched}/${eliteCount} mismatches=${JSON.stringify(eliteCheck.mismatches)}`
);
assertCheck(
    'import Elite defaults.ini never modifies or deletes original Dash to Panel dconf keys',
    eliteBefore === eliteAfter,
    'dconf dump under /org/gnome/shell/extensions/dash-to-panel/ changed!'
);

// Spot-check key values that differ from Everbar defaults
assertCheck(
    'Elite key overrides take effect (panel-size=44, trans-panel-opacity=0.121, dot-style=DOTS, isolate-monitors=true)',
    settings.get_int('panel-size') === 44 &&
    Math.abs(settings.get_double('trans-panel-opacity') - 0.121) < 1e-6 &&
    settings.get_string('dot-style-focused') === 'DOTS' &&
    settings.get_boolean('isolate-monitors') === true &&
    settings.get_boolean('show-favorites-all-monitors') === false &&
    settings.get_boolean('taskbar-locked') === true &&
    settings.get_int('showdesktop-button-width') === 8 &&
    settings.get_string('scroll-panel-action') === 'NOTHING'
);

// Mutation check: prove verifyEliteImport catches a corrupted imported key
settings.set_int('panel-size', 99);
const mutatedElite = verifyEliteImport(settings, eliteCount);
assertCheck(
    'mutation check: Elite import verifier fails when an imported key is altered',
    mutatedElite.mismatches.length > 0
);

// ---- 2. Missing / empty Dash to Panel settings ----
resetDconf('/org/gnome/shell/extensions/everbar/');
resetDconf('/org/gnome/shell/extensions/dash-to-panel/');
importSettings(settings);
Gio.Settings.sync();
const writtenOnEmpty = abSchema.list_keys().filter(k => settings.get_user_value(k) !== null);
assertCheck(
    'missing Dash to Panel settings writes zero user values and keeps Everbar defaults',
    writtenOnEmpty.length === 0 && settings.get_int('panel-size') === 48 && settings.get_string('panel-position') === 'BOTTOM',
    `unexpected keys written: ${JSON.stringify(writtenOnEmpty)}`
);

// ---- 3. Unusual valid boundary values + legacy context menu merge ----
resetDconf('/org/gnome/shell/extensions/everbar/');
loadDconf('/org/gnome/shell/extensions/dash-to-panel/', `[/]
panel-size=16
panel-position='LEFT'
panel-lengths='{"0":-1}'
trans-panel-opacity=0.0
trans-dynamic-anim-target=1.0
showdesktop-button-width=0
group-apps-label-max-width=0
primary-monitor='DP-1'
panel-context-menu-titles=['Éditeur', 'EmptyCmd', '']
panel-context-menu-commands=['gedit', '', 'true']
`);
const unusualBefore = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
importSettings(settings);
Gio.Settings.sync();
const unusualAfter = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
const mergedMenu = JSON.parse(settings.get_string('context-menu-entries'));
assertCheck(
    'unusual boundary values (min panel-size=16, length=-1, opacity=0.0/1.0, width=0, unicode menu) import accurately',
    settings.get_int('panel-size') === 16 &&
    settings.get_string('panel-position') === 'LEFT' &&
    settings.get_string('panel-lengths') === '{"0":-1}' &&
    settings.get_double('trans-panel-opacity') === 0.0 &&
    settings.get_double('trans-dynamic-anim-target') === 1.0 &&
    settings.get_int('showdesktop-button-width') === 0 &&
    settings.get_int('group-apps-label-max-width') === 0 &&
    settings.get_string('primary-monitor') === 'DP-1' &&
    mergedMenu.some(e => e.title === 'Éditeur' && e.cmd === 'gedit') &&
    !mergedMenu.some(e => e.title === 'EmptyCmd' || e.title === '')
);
assertCheck(
    'unusual values import leaves original dconf unchanged',
    unusualBefore === unusualAfter
);

// ---- 3b. Names of windows: on only for someone who had them ----
for (const [had, want] of [['group-apps=false', true], ['group-apps=true', false],
    ['group-apps=false\ngroup-apps-label-max-width=0', false]]) {
    resetDconf('/org/gnome/shell/extensions/everbar/');
    resetDconf('/org/gnome/shell/extensions/dash-to-panel/');
    loadDconf('/org/gnome/shell/extensions/dash-to-panel/', `[/]\n${had}\n`);
    importSettings(settings);
    Gio.Settings.sync();
    assertCheck(`window names after ${had.replace('\n', ', ')}: ${want}`, settings.get_boolean('show-window-titles') === want);
}

// ---- 3c. The previews' own background opacity: on only for someone who chose one, unless they had switched it off ----
for (const [had, want] of [['preview-custom-opacity=11', true], ['panel-size=44', false],
    ['preview-custom-opacity=11\npreview-use-custom-opacity=false', false]]) {
    resetDconf('/org/gnome/shell/extensions/everbar/');
    loadDconf('/org/gnome/shell/extensions/dash-to-panel/', `[/]\n${had}\n`);
    importSettings(settings);
    Gio.Settings.sync();
    assertCheck(`own preview opacity after ${had.replace('\n', ', ')}: ${want}`, settings.get_boolean('preview-use-custom-opacity') === want);
}
resetDconf('/org/gnome/shell/extensions/dash-to-panel/');

// ---- 4. Out-of-range numbers, invalid enums, wrong GVariant types, mismatched legacy menu arrays ----
resetDconf('/org/gnome/shell/extensions/everbar/');
loadDconf('/org/gnome/shell/extensions/dash-to-panel/', `[/]
panel-size=999
panel-position='DIAGONAL'
dot-size=-5
trans-panel-opacity=5.5
click-action='EXPLODE'
multi-monitors='not-a-bool'
appicon-padding='not-an-int'
panel-context-menu-titles=['One', 'Two']
panel-context-menu-commands=['only-one']
appicon-margin=12
`);
const badTypesBefore = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
importSettings(settings);
Gio.Settings.sync();
const badTypesAfter = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
assertCheck(
    'out-of-range numbers, invalid enums, wrong GVariant types, and mismatched menu arrays are safely skipped while valid siblings import',
    settings.get_user_value('panel-size') === null &&
    settings.get_user_value('panel-position') === null &&
    settings.get_user_value('dot-size') === null &&
    settings.get_user_value('trans-panel-opacity') === null &&
    settings.get_user_value('click-action') === null &&
    settings.get_user_value('multi-monitors') === null &&
    settings.get_user_value('appicon-padding') === null &&
    settings.get_user_value('context-menu-entries') === null &&
    settings.get_int('appicon-margin') === 12,
    `panel-size=${settings.get_int('panel-size')} margin=${settings.get_int('appicon-margin')}`
);
assertCheck(
    'damaged types/ranges import leaves original dconf unchanged',
    badTypesBefore === badTypesAfter
);

// ---- 5. Damaged JSON and invalid CSS color strings ----
resetDconf('/org/gnome/shell/extensions/everbar/');
loadDconf('/org/gnome/shell/extensions/dash-to-panel/', `[/]
panel-positions='{broken json'
panel-sizes='{"0":99999}'
panel-element-positions='not-json'
context-menu-entries='[{broken'
trans-bg-color='not-a-color; background:red'
appicon-margin=9
`);
const badJsonBefore = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
importSettings(settings);
Gio.Settings.sync();
const badJsonAfter = dumpDconf('/org/gnome/shell/extensions/dash-to-panel/');
assertCheck(
    'damaged JSON/color import still imports valid sibling and keeps original dconf unchanged',
    settings.get_int('appicon-margin') === 9 && badJsonBefore === badJsonAfter
);
assertCheck(
    'damaged JSON in context-menu-entries must not overwrite Everbar default bar menu entries',
    settings.get_user_value('context-menu-entries') === null,
    `got ${settings.get_string('context-menu-entries')}, wiping default Terminal/System Monitor/Files/Extensions entries`
);
assertCheck(
    'damaged JSON in panel-positions/panel-element-positions must be rejected on import',
    settings.get_user_value('panel-positions') === null &&
    settings.get_user_value('panel-element-positions') === null,
    `pos=${settings.get_string('panel-positions')} elems=${settings.get_string('panel-element-positions')}`
);
// A size that is too large or a colour that isn't one comes over, and is ignored where the bar reads it: see
// 'per-screen JSON readers …' in import.test.js and 'nothing but a colour gets in' in tests/desktop/checks/looks.js.

// ---- 6. Pre-existing Everbar user customizations must not be overwritten ----
resetDconf('/org/gnome/shell/extensions/everbar/');
loadDconf('/org/gnome/shell/extensions/dash-to-panel/', `[/]
appicon-margin=10
panel-size=40
`);
settings.set_int('appicon-margin', 22);
importSettings(settings);
Gio.Settings.sync();
assertCheck(
    'existing user-set Everbar key is preserved when importSettings runs',
    settings.get_int('appicon-margin') === 22 && settings.get_int('panel-size') === 40,
    `pre-set appicon-margin=22 was overwritten to ${settings.get_int('appicon-margin')}`
);

// Clean up temporary dconf paths
resetDconf('/org/gnome/shell/extensions/everbar/');
resetDconf('/org/gnome/shell/extensions/dash-to-panel/');

print('');
print(`SUMMARY import.gjs: passed=${results.passed.length} failed=${results.failed.length}`);
System.exit(results.failed.length ? 1 : 0);
