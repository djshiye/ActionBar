// SPDX-License-Identifier: GPL-2.0-or-later
import Adw from 'gi://Adw';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class ActionBarPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        window.add(new Adw.PreferencesPage({title: 'ActionBar'}));
    }
}
