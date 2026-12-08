// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// A button in the quick settings menu: the lights on and off, the effect,
// the preferences, and how long until Christmas.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {QuickMenuToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {gettext as _, ngettext} from 'resource:///org/gnome/shell/extensions/extension.js';

function effects() {
    return [
        ['slow-glow', _('Alternating')],
        ['waves', _('Waves')],
        ['chase', _('Chase')],
        ['twinkle', _('Twinkle')],
        ['combination', _('Combination')],
        ['steady', _('Steady')],
    ];
}

/** "21 days until Christmas", or a greeting around the day. */
function countdown() {
    const now = GLib.DateTime.new_now_local();
    const today = GLib.DateTime.new_local(now.get_year(), now.get_month(), now.get_day_of_month(), 0, 0, 0);
    let christmas = GLib.DateTime.new_local(now.get_year(), 12, 25, 0, 0, 0);
    if (christmas.compare(today) < 0)
        christmas = christmas.add_years(1);
    const days = Math.round(christmas.difference(today) / GLib.TIME_SPAN_DAY);
    if (days === 0)
        return _('Merry Christmas!');
    if (days === 1)
        return _('Christmas Eve!');
    // From the 26th to New Year's Eve. By date, not by days left: those
    // depend on whether next year is a leap year.
    if (now.get_month() === 12 && now.get_day_of_month() > 25)
        return _('Happy holidays!');
    return ngettext('%d day until Christmas', '%d days until Christmas', days).replace('%d', days);
}

/** Opens the preferences window, or brings it forward if it's already open. */
function openPreferences(extension) {
    // Like the shell's own settings shortcuts: while the menu is open, the
    // new window can't take the focus.
    Main.overview.hide();
    Main.panel.closeQuickSettings();
    // GNOME won't bring an open preferences window forward: do it here.
    const open = global.get_window_actors()
        .map(actor => actor.meta_window)
        .find(window => window.get_wm_class() === 'org.gnome.Shell.Extensions' &&
            window.get_title() === extension.metadata.name);
    if (open)
        Main.activateWindow(open);
    else
        extension.openPreferences();
}

const LightsToggle = GObject.registerClass(
class LightsToggle extends QuickMenuToggle {
    constructor(extension, settings) {
        const gicon = Gio.icon_new_for_string(`${extension.path}/icons/pisca-pisca-symbolic.svg`);
        super({title: 'Pisca-Pisca', gicon, toggleMode: true});
        this._settings = settings;
        this._gicon = gicon;

        settings.bind('lights-on', this, 'checked', Gio.SettingsBindFlags.DEFAULT);

        this._items = new Map();
        const section = new PopupMenu.PopupMenuSection();
        for (const [mode, label] of effects()) {
            const item = section.addAction(label, () => settings.set_string('mode', mode));
            this._items.set(mode, item);
        }
        this.menu.addMenuItem(section);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const prefs = this.menu.addAction(_('Settings'), () => openPreferences(extension));
        // Like the other settings shortcuts: hidden on the lock screen.
        prefs.visible = Main.sessionMode.allowSettings;
        this.menu._settingsActions[extension.uuid] = prefs;

        settings.connectObject('changed::mode', () => this._syncMode(), this);
        this.menu.connectObject('open-state-changed', (_menu, open) => {
            if (open)
                this._syncHeader();
        }, this);
        this._syncHeader();
        this._syncMode();
    }

    destroy() {
        this._settings.disconnectObject(this);
        // The shell never destroys a quick toggle's menu: without this, each
        // disable (every screen lock) would leave one behind.
        this.menu.destroy();
        super.destroy();
    }

    _syncHeader() {
        this.menu.setHeader(this._gicon, 'Pisca-Pisca', countdown());
    }

    _syncMode() {
        const mode = this._settings.get_string('mode');
        for (const [m, item] of this._items)
            item.setOrnament(m === mode ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
        this.subtitle = effects().find(([m]) => m === mode)?.[1] ?? '';
    }
});

const LightsIndicator = GObject.registerClass(
class LightsIndicator extends SystemIndicator {
    constructor(extension, settings) {
        super();
        this.quickSettingsItems.push(new LightsToggle(extension, settings));
    }
});

/** Adds the button to the quick settings menu; destroy() takes it away. */
export class QuickToggle {
    constructor(extension, settings) {
        this._indicator = new LightsIndicator(extension, settings);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    destroy() {
        this._indicator.quickSettingsItems.forEach(item => item.destroy());
        this._indicator.destroy();
        this._indicator = null;
    }
}
