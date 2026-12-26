// SPDX-License-Identifier: GPL-2.0-or-later
// Copying and moving files, above all that none gets lost. In the test desktop, with a small and a tiny drive:
//   AB_RUN_ARGS="--tmpfs /mnt/other:mode=1777 --tmpfs /mnt/tiny:mode=1777,size=64k" tests/desktop/desktop.sh start
//   tests/desktop/desktop.sh sh "gjs -m /src/tests/desktop-icons/files.gjs.js"
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {clearLeftovers, transfer} from '../../desktop-icons/app/files.js';

if (System.programArgs.length) {
    const [how, source, folder] = System.programArgs;
    await transfer([Gio.File.new_for_path(source)], Gio.File.new_for_path(folder), how === 'move');
    System.exit(0);
}

const here = GLib.dir_make_tmp('files-XXXXXX');
const other = '/mnt/other', tiny = '/mnt/tiny';
if ([other, tiny].some(path => !GLib.file_test(path, GLib.FileTest.IS_DIR))) {
    printerr('The two drives are missing: see the top of this file.');
    System.exit(2);
}
const at = path => Gio.File.new_for_path(path);
const run = command => new TextDecoder().decode(GLib.spawn_command_line_sync(`sh -c ${GLib.shell_quote(command)}`)[1]).trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const list = path => run(`cd ${path} && find . -mindepth 1 | sort | paste -sd' '`);
const empty = () => run(`chmod -R u+rwX ${here}; rm -rf ${here}/* ${other}/* ${other}/.ev* ${tiny}/* ${tiny}/.ev*`);
let failed = 0;
const check = (what, got, want = true) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    print(`${ok ? 'ok' : `NOT OK (${JSON.stringify(got)}, not ${JSON.stringify(want)})`} - ${what}`);
    failed += ok ? 0 : 1;
};
const folder = n => run(`mkdir ${here}/f && cd ${here}/f && for i in $(seq ${n}); do head -c 8192 /dev/zero > $i; done`);

// ---- between drives
run(`mkdir -p ${here}/f/sub && echo a > ${here}/f/a && echo b > ${here}/f/sub/b && ln -s /etc ${here}/f/link && chmod 700 ${here}/f`);
check('a folder moves to another drive', await transfer([at(`${here}/f`)], at(other), true), []);
check('all of it', [list(other), list(here)], ['./f ./f/a ./f/link ./f/sub ./f/sub/b', '']);
check('as private as it was', run(`stat -c %a ${other}/f`), '700');
check('and a link stays a link', run(`readlink ${other}/f/link`), '/etc');
empty();

folder(80);
let work = transfer([at(`${here}/f`)], at(other), true);
await wait(8);
run(`echo new > ${here}/f/new; echo changed > ${here}/f/1`);
let problems = await work;
const isKept = path => [here, other].some(d => run(`cat ${d}/f/${path}`) === {new: 'new', 1: 'changed'}[path]);
check('what came or changed during a move isn’t lost', [isKept('new'), isKept(1)], [true, true]);
check('and it is said', problems.length === 1 && /kept too/.test(problems[0]));
empty();

// Again and again, with a file that comes at some moment, also while the original is removed.
let lost = 0;
for (let i = 0; i < 25; i++) {
    folder(30);
    work = transfer([at(`${here}/f`)], at(other), true);
    await wait(i);
    run(`echo new > ${here}/f/new`);
    await work;
    lost += isKept('new') || !GLib.file_test(`${here}/f`, GLib.FileTest.EXISTS) && run(`ls ${other}/f | wc -l`) === '30' ? 0 : 1;
    empty();
}
check('at any moment', lost, 0);

// ---- a full drive, and files that can't be read
run(`mkdir ${here}/f && head -c 4096 /dev/zero > ${here}/f/1 && head -c 102400 /dev/zero > ${here}/f/2 && cp ${here}/f/2 ${here}/big`);
for (const isMove of [true, false]) {
    problems = await transfer([at(`${here}/big`), at(`${here}/f`)], at(tiny), isMove);
    check(`${isMove ? 'moved' : 'copied'} to a full drive: nothing half is left, and the original is`,
        [problems.length, list(tiny), list(here)], [2, '', './big ./f ./f/1 ./f/2']);
}
empty();
run(`mkdir ${here}/f && echo a > ${here}/f/a && echo b > ${here}/f/b && chmod 000 ${here}/f/b`);
problems = await transfer([at(`${here}/f`)], at(other), true);
check('one that can’t be read: the same', [problems.length, list(other), list(here)], [1, '', './f ./f/a ./f/b']);
empty();
run(`mkdir ${here}/f && echo a > ${here}/f/a && chmod 555 ${here}/f`);
problems = await transfer([at(`${here}/f`)], at(other), true);
check('one that can’t be removed: it is said', [/could be removed/.test(problems[0]), list(other), list(here)], [true, './f ./f/a', './f ./f/a']);
empty();

// ---- into itself, straight and by a link
run(`mkdir -p ${here}/f/sub && echo a > ${here}/f/a && ln -s f ${here}/l1 && ln -s f/sub ${here}/l2 && ln -s ${here}/f ${here}/l4 && ln -s ../${here.split('/').at(-1)}/l2 ${here}/l3`);
const before = list(here);
for (const to of ['f', 'f/sub', 'l1', 'l2', 'l3', 'l4']) {
    for (const isMove of [true, false])
        check(`${isMove ? 'moved' : 'copied'} into ${to}`, await transfer([at(`${here}/f`)], at(`${here}/${to}`), isMove),
            [`Couldn’t ${isMove ? 'move' : 'copy'} “f”: A folder can’t be put inside itself.`]);
}
check('nothing has changed', list(here), before);
check('a link itself can go into its folder', [await transfer([at(`${here}/l1`)], at(`${here}/f`), true), run(`readlink ${here}/f/l1`)], [[], 'f']);
check('where it is already, by a link', [await transfer([at(`${here}/f/a`)], at(`${here}/l4`), true), list(`${here}/f`)],
    [[], './a ./l1 ./sub']);
empty();

// ---- names
const long = `${'a'.repeat(251)}.txt`;
run(`echo a > ${here}/${long}`);
check('a copy of the longest name there is', [await transfer([at(`${here}/${long}`)], at(here), false), run(`ls ${here} | wc -l`)], [[], '2']);
empty();
run(`echo a > ${here}/x; mkdir ${here}/d; echo b > ${here}/d/x`);
const heard = [];
await Promise.all([1, 2, 3].map(() => transfer([at(`${here}/x`)], at(`${here}/d`), false, (_f, name) => heard.push(name))));
check('three at once: none is overwritten', [list(`${here}/d`), run(`cat ${here}/d/x`), heard.at(-1)], ['./x ./x (2) ./x (3) ./x (4)', 'b', 'x (4)']);
empty();

// ---- cut off halfway: this program once more, that copies and is killed
folder(500);
run(`mkdir ${here}/.everbar-mine && echo a > ${here}/.everbar-mine/a`);
const hidden = path => run(`ls -A ${path} | grep -c '^.everbar-[0-9]' || true`);
for (const how of ['copy', 'move']) {
    const child = GLib.spawn_async(null, ['gjs', '-m', System.programPath ?? System.programInvocationName, how, `${here}/f`, other], null,
        GLib.SpawnFlags.SEARCH_PATH, null)[1];
    while (hidden(other) === '0')
        await wait(2);
    await clearLeftovers();
    check(`${how}: what another one is busy with stays`, hidden(other), '1');
    run(`kill -9 ${child}`);
    await wait(100);
    check('killed halfway', [hidden(other), run(`ls ${here}/f | wc -l`)], ['1', '500']);
    await clearLeftovers();
    check('the next one clears it away, and nothing else', [list(other), run(`ls ${here}/f | wc -l`), run(`cat ${here}/.everbar-mine/a`)], ['', '500', 'a']);
}
// Its drive isn't there: later.
const notes = `${GLib.get_user_state_dir()}/everbar/copies`;
const id = `1-1-${GLib.uuid_string_random()}`;
run(`mkdir -p ${here}/gone && printf file://${here}/gone/drive > ${notes}/${id}`);
await clearLeftovers();
check('its drive isn’t there: another time', run(`ls ${notes}`), id);
run(`mkdir -p ${here}/gone/drive/.everbar-${id}/copy`);
await clearLeftovers();
check('and then it is gone', [list(`${here}/gone/drive`), run(`ls ${notes}`)], ['', '']);
run(`rm -rf ${here}`);
System.exit(failed ? 1 : 0);
