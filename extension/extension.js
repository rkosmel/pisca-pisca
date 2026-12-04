// SPDX-License-Identifier: GPL-2.0-or-later
// Pisca-Pisca: Christmas string lights for GNOME Shell.

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Animator} from './lib/animator.js';
import {Conditions} from './lib/conditions.js';
import {DockLights} from './lib/dock.js';
import {QuickToggle} from './lib/quickToggle.js';
import {TopBarLights} from './lib/topBar.js';

export default class PiscaPiscaExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._animator = new Animator();
        this._topBar = null;
        this._dock = null;

        this._applyAnimation();
        this._conditions = new Conditions(this._settings, still => this._animator.setPaused(still));
        this._settings.connectObject('changed', (_settings, key) => this._onSettingChanged(key), this);
        this._quickToggle = new QuickToggle(this, this._settings);
        this._syncPlaces();
    }

    disable() {
        this._settings.disconnectObject(this);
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
        case 'palette':
        case 'bulb-size':
        case 'spacing':
        case 'curvature':
            this._topBar?.rebuild();
            this._dock?.rebuild();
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
            palette: this._settings.get_string('palette'),
            bulbSize: this._settings.get_double('bulb-size'),
            spacing: this._settings.get_double('spacing'),
            curvature: this._settings.get_double('curvature'),
        };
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
}
