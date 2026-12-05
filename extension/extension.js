// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Pisca-Pisca: Christmas string lights for GNOME Shell.

import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Animator, MIDNIGHT} from './lib/animator.js';
import {Conditions} from './lib/conditions.js';
import {DockLights} from './lib/dock.js';
import {COUNTDOWN, Midnight} from './lib/midnight.js';
import {NotificationBlink} from './lib/notifications.js';
import {QuickToggle} from './lib/quickToggle.js';
import {TopBarLights} from './lib/topBar.js';

// What the "preview" buttons in the preferences play: the countdown, then a
// shorter celebration.
const PREVIEW = [['countdown', COUNTDOWN], ['celebrate', 20]];

export default class PiscaPiscaExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._animator = new Animator();
        this._topBar = null;
        this._dock = null;
        this._midnight = null;
        this._notifications = null;
        this._paletteOverride = null;
        this._paletteTimeoutId = 0;

        this._applyAnimation();
        this._conditions = new Conditions(this._settings, still => this._animator.setPaused(still));
        this._settings.connectObject('changed', (_settings, key) => this._onSettingChanged(key), this);
        this._quickToggle = new QuickToggle(this, this._settings);
        this._syncPlaces();
        this._syncExtras();
    }

    disable() {
        this._settings.disconnectObject(this);
        if (this._paletteTimeoutId)
            GLib.source_remove(this._paletteTimeoutId);
        this._paletteTimeoutId = 0;
        this._midnight?.destroy();
        this._midnight = null;
        this._notifications?.destroy();
        this._notifications = null;
        this._quickToggle.destroy();
        this._quickToggle = null;
        this._topBar?.destroy();
        this._topBar = null;
        this._dock?.destroy();
        this._dock = null;
        this._conditions.destroy();
        this._conditions = null;
        this._animator.destroy();
        this._animator = null;
        this._settings = null;
    }

    _onSettingChanged(key) {
        switch (key) {
        case 'lights-on':
        case 'top-bar':
        case 'dock':
            this._syncPlaces();
            break;
        case 'mode':
        case 'speed':
        case 'brightness':
            this._applyAnimation();
            break;
        case 'model':
        case 'palette':
        case 'bulb-size':
        case 'spacing':
        case 'curvature':
        case 'dock-style':
            this._rebuild();
            break;
        case 'midnight-show':
        case 'notification-blink':
            this._syncExtras();
            break;
        case 'preview':
            this._preview();
            break;
        }
    }

    _applyAnimation() {
        this._animator.configure({
            mode: this._settings.get_string('mode'),
            speed: this._settings.get_double('speed'),
            brightness: this._settings.get_double('brightness'),
        });
    }

    _style() {
        return {
            model: this._settings.get_string('model'),
            palette: this._paletteOverride ?? this._settings.get_string('palette'),
            bulbSize: this._settings.get_double('bulb-size'),
            spacing: this._settings.get_double('spacing'),
            curvature: this._settings.get_double('curvature'),
            dockStyle: this._settings.get_string('dock-style'),
        };
    }

    _rebuild() {
        this._topBar?.rebuild();
        this._dock?.rebuild();
    }

    /** Puts up or takes down each string, following the switches. */
    _syncPlaces() {
        const on = this._settings.get_boolean('lights-on');
        const getStyle = () => this._style();
        this._topBar = this._place(this._topBar, on && this._settings.get_boolean('top-bar'),
            () => new TopBarLights(this._animator, getStyle));
        this._dock = this._place(this._dock, on && this._settings.get_boolean('dock'),
            () => new DockLights(this._animator, getStyle));
    }

    _place(current, wanted, create) {
        if (wanted && !current)
            return create();
        if (!wanted && current)
            current.destroy();
        return wanted ? current : null;
    }

    /** The midnight show and the blink for notifications, following the switches. */
    _syncExtras() {
        this._midnight = this._place(this._midnight, this._settings.get_boolean('midnight-show'),
            () => new Midnight((kind, into) => this._celebrate(kind, MIDNIGHT, into)));
        this._notifications = this._place(this._notifications, this._settings.get_boolean('notification-blink'),
            () => new NotificationBlink(() => this._blink()));
    }

    /**
     * @param {string} kind - 'christmas' or 'new-year'
     * @param {Array[]} show - steps for the animator
     * @param {number} into - seconds already gone
     */
    _celebrate(kind, show, into) {
        this._animator.play(show, into);
        // New Year's Eve is gold and silver.
        if (kind === 'new-year') {
            const length = show.reduce((sum, [, seconds]) => sum + seconds, 0);
            this._overridePalette('new-year', length - into);
        }
    }

    _overridePalette(palette, seconds) {
        if (this._paletteTimeoutId)
            GLib.source_remove(this._paletteTimeoutId);
        this._paletteOverride = palette;
        this._rebuild();
        this._paletteTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, Math.ceil(seconds), () => {
            this._paletteTimeoutId = 0;
            this._paletteOverride = null;
            this._rebuild();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** The preferences ask to see an effect once. */
    _preview() {
        const what = this._settings.get_string('preview');
        if (!what)
            return;
        this._settings.set_string('preview', '');
        if (what === 'midnight')
            this._celebrate('new-year', PREVIEW, 0);
        else if (what === 'notification')
            this._blink();
    }

    /** The blinks for a notification. */
    _blink() {
        this._animator.ping(this._settings.get_int('notification-blink-count'));
    }
}
