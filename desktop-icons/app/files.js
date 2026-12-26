// SPDX-License-Identifier: GPL-2.0-or-later
// Work on files, all of it in the background. Nothing is ever overwritten, and nothing a person deletes is gone
// for good: it goes to the trash.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {numbered} from './names.js';

Gio._promisify(Gio.File.prototype, 'copy_async', 'copy_finish');
Gio._promisify(Gio.File.prototype, 'move_async', 'move_finish');
Gio._promisify(Gio.File.prototype, 'trash_async');
Gio._promisify(Gio.File.prototype, 'delete_async');
Gio._promisify(Gio.File.prototype, 'make_directory_async');
Gio._promisify(Gio.File.prototype, 'set_display_name_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const PRIORITY = GLib.PRIORITY_DEFAULT;
const NOFOLLOW = Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS;
const KEEP = Gio.FileCopyFlags.NOFOLLOW_SYMLINKS;

const isError = (e, code) => e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, code);

/** The reason of an error, without the paths GLib puts in front. */
export const reason = e => e.message.replace(/^.*: /, '');

export async function children(folder, attributes) {
    const list = await folder.enumerate_children_async(attributes, Gio.FileQueryInfoFlags.NONE, PRIORITY, null);
    const all = [];
    for (;;) {
        const some = await list.next_files_async(64, PRIORITY, null);
        if (!some.length)
            return all;
        all.push(...some);
    }
}

const infoOf = (file, attributes) => file.query_info_async(attributes, NOFOLLOW, PRIORITY, null);

async function isThere(file) {
    try {
        await infoOf(file, 'standard::type');
        return true;
    } catch (e) {
        if (isError(e, Gio.IOErrorEnum.NOT_FOUND))
            return false;
        throw e;
    }
}

/** Runs `attempt(target, name)` with one name after the other until none is in the way. */
async function freshName(folder, name, isFolder, attempt, onName) {
    for (let n = 1; ; n++) {
        const next = numbered(name, n, isFolder);
        const target = folder.get_child(next);
        // Asked first, so that `onName` doesn't hear of a name that is taken.
        if (await isThere(target))
            continue;
        onName?.(next);
        try {
            await attempt(target);
            return next;
        } catch (e) {
            if (!isError(e, Gio.IOErrorEnum.EXISTS))
                throw e;
        }
    }
}

async function copyTree(source, target) {
    const info = await infoOf(source, 'standard::type');
    if (info.get_file_type() !== Gio.FileType.DIRECTORY) {
        await source.copy_async(target, KEEP, PRIORITY, null, null);
        return;
    }
    await target.make_directory_async(PRIORITY, null);
    const list = await source.enumerate_children_async('standard::name', NOFOLLOW, PRIORITY, null);
    for (;;) {
        const some = await list.next_files_async(64, PRIORITY, null);
        if (!some.length)
            return;
        for (const child of some)
            await copyTree(source.get_child(child.get_name()), target.get_child(child.get_name()));
    }
}

// Only for the original of a move between drives, once all of it has arrived.
async function removeMoved(file) {
    const info = await infoOf(file, 'standard::type');
    if (info.get_file_type() === Gio.FileType.DIRECTORY) {
        for (const child of await children(file, 'standard::name'))
            await removeMoved(file.get_child(child.get_name()));
    }
    await file.delete_async(PRIORITY, null);
}

async function move(source, target) {
    try {
        await source.move_async(target, KEEP | Gio.FileCopyFlags.NO_FALLBACK_FOR_MOVE, PRIORITY, null, null);
    } catch (e) {
        if (!isError(e, Gio.IOErrorEnum.NOT_SUPPORTED) && !isError(e, Gio.IOErrorEnum.WOULD_RECURSE))
            throw e;
        await copyTree(source, target);
        await removeMoved(source);
    }
}

async function driveOf(file) {
    try {
        return (await infoOf(file, 'id::filesystem')).get_attribute_string('id::filesystem');
    } catch {
        return null;
    }
}

export async function isSameDrive(a, b) {
    const drive = await driveOf(a);
    return drive !== null && drive === await driveOf(b);
}

/**
 * Copies or moves `files` into `folder`. `onName(source, name)` hears the name each one is about to get.
 * Returns what went wrong, one sentence each.
 */
export async function transfer(files, folder, isMove, onName) {
    const problems = [];
    for (const source of files) {
        const name = source.get_basename();
        try {
            if (folder.equal(source) || folder.has_prefix(source))
                throw new Error('A folder can’t be put inside itself.');
            if (isMove && source.get_parent()?.equal(folder))
                continue;
            const info = await infoOf(source, 'standard::type');
            const isFolder = info.get_file_type() === Gio.FileType.DIRECTORY;
            await freshName(folder, name, isFolder,
                target => (isMove ? move : copyTree)(source, target), next => onName?.(source, next));
        } catch (e) {
            problems.push(`Couldn’t ${isMove ? 'move' : 'copy'} “${name}”: ${reason(e)}`);
        }
    }
    return problems;
}

export async function trash(files) {
    const problems = [];
    for (const file of files) {
        try {
            await file.trash_async(PRIORITY, null);
        } catch (e) {
            problems.push(`Couldn’t move “${file.get_basename()}” to the trash: ${reason(e)}`);
        }
    }
    return problems;
}

export const rename = (file, name) => file.set_display_name_async(name, PRIORITY, null);

export const newFolder = (folder, name, onName) =>
    freshName(folder, name, true, target => target.make_directory_async(PRIORITY, null), onName);

function setAttributes(file, info) {
    return new Promise((resolve, reject) => {
        file.set_attributes_async(info, NOFOLLOW, PRIORITY, null, (_f, result) => {
            try {
                file.set_attributes_finish(result);
                resolve();
            } catch (e) {
                reject(e);
            }
        });
    });
}

/** Writes `metadata::` values. */
export function remember(file, values) {
    const info = new Gio.FileInfo();
    for (const [key, value] of Object.entries(values))
        info.set_attribute_string(`metadata::${key}`, value);
    return setAttributes(file, info);
}

export function setMode(file, mode) {
    const info = new Gio.FileInfo();
    info.set_attribute_uint32('unix::mode', mode);
    return setAttributes(file, info);
}
