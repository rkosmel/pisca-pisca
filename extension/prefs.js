// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Preferences window.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

function switchRow(settings, key, title, subtitle) {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function spinRow(settings, key, title, min, max, step, subtitle = '') {
    const row = Adw.SpinRow.new_with_range(min, max, step);
    row.set({title, subtitle, digits: 2});
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/** A switch, with a button to see the effect right away. */
function tryRow(settings, key, preview, title, subtitle) {
    const row = new Adw.ActionRow({title, subtitle});
    const button = new Gtk.Button({label: _('Try it'), valign: Gtk.Align.CENTER});
    button.add_css_class('flat');
    button.connect('clicked', () => {
        // Clear what a click with the extension off left behind: writing
        // the same value again doesn't reach the shell.
        settings.reset('preview');
        settings.set_string('preview', preview);
    });
    const toggle = new Gtk.Switch({valign: Gtk.Align.CENTER});
    settings.bind(key, toggle, 'active', Gio.SettingsBindFlags.DEFAULT);
    settings.bind(key, button, 'sensitive', Gio.SettingsBindFlags.GET);
    row.add_suffix(button);
    row.add_suffix(toggle);
    row.activatable_widget = toggle;
    return row;
}

function comboRow(settings, key, title, options) {
    const row = new Adw.ComboRow({title, model: Gtk.StringList.new(options.map(([, label]) => label))});
    const sync = () => {
        const i = options.findIndex(([value]) => value === settings.get_string(key));
        row.selected = Math.max(0, i);
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    row.connect('destroy', () => settings.disconnect(id));
    row.connect('notify::selected', () => {
        const value = options[row.selected]?.[0];
        if (value && value !== settings.get_string(key))
            settings.set_string(key, value);
    });
    return row;
}

export default class PiscaPiscaPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;

        const page = new Adw.PreferencesPage({title: 'Pisca-Pisca', icon_name: 'starred-symbolic'});

        const where = new Adw.PreferencesGroup({title: _('Where')});
        where.add(switchRow(settings, 'lights-on', _('Lights on'),
            _('Every string at once. Also in the quick settings menu')));
        where.add(switchRow(settings, 'top-bar', _('Top bar'), _('A string of lights hanging under the top bar')));
        where.add(switchRow(settings, 'dock', _('Dock'), _('A string of lights on the dock')));
        const dockStyle = comboRow(settings, 'dock-style', _('On the dock'), [
            ['wrapped', _('Wrapped around, between the icons')],
            ['edge', _('Along the edge')],
        ]);
        settings.bind('dock', dockStyle, 'sensitive', Gio.SettingsBindFlags.GET);
        where.add(dockStyle);
        page.add(where);

        const look = new Adw.PreferencesGroup({title: _('Lights')});
        look.add(comboRow(settings, 'model', _('Model'), [
            ['bulbs', _('Bulbs')],
            ['fairy', _('Fairy lights')],
            ['icicle', _('Icicle lights')],
            ['meteor', _('Meteor shower')],
        ]));
        look.add(comboRow(settings, 'mode', _('Effect'), [
            ['slow-glow', _('Alternating')],
            ['waves', _('Waves')],
            ['chase', _('Chase')],
            ['twinkle', _('Twinkle')],
            ['combination', _('Combination')],
            ['steady', _('Steady')],
        ]));
        look.add(comboRow(settings, 'palette', _('Colors'), [
            ['classic', _('Classic')],
            ['party', _('Party')],
            ['ice', _('Ice')],
            ['warm', _('Warm white')],
            ['gold', _('Gold')],
            ['cool', _('Cool white')],
        ]));
        look.add(spinRow(settings, 'speed', _('Speed'), 0.25, 3, 0.25));
        look.add(spinRow(settings, 'brightness', _('Brightness'), 0.2, 1, 0.05));
        look.add(spinRow(settings, 'bulb-size', _('Bulb size'), 0.75, 1.5, 0.05));
        look.add(spinRow(settings, 'spacing', _('Space between bulbs'), 0.7, 1.6, 0.05));
        look.add(spinRow(settings, 'curvature', _('Wire curve'), 0, 2, 0.1, _('0 is pulled tight')));
        page.add(look);

        const surprises = new Adw.PreferencesGroup({title: _('Surprises')});
        surprises.add(tryRow(settings, 'midnight-show', 'midnight', _('Midnight countdown'),
            _('On Christmas Eve and New Year’s Eve the string fills up in the last ten seconds, then celebrates (in gold for the New Year)')));
        surprises.add(tryRow(settings, 'notification-blink', 'notification', _('Blink for notifications'),
            _('Quick blinks when a notification pops up. Not in Do Not Disturb')));
        const blinks = spinRow(settings, 'notification-blink-count', _('Blinks per notification'), 1, 5, 1);
        blinks.digits = 0;
        settings.bind('notification-blink', blinks, 'sensitive', Gio.SettingsBindFlags.GET);
        surprises.add(blinks);
        page.add(surprises);

        const power = new Adw.PreferencesGroup({title: _('Battery')});
        power.add(switchRow(settings, 'pause-on-battery', _('Pause on battery'),
            _('Keep the lights on, but stop blinking while unplugged')));
        page.add(power);

        window.add(page);
    }
}
