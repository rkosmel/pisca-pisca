// SPDX-License-Identifier: GPL-2.0-or-later
// Pisca-Pisca: Christmas string lights for GNOME Shell.

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Animator} from './lib/animator.js';
import {Conditions} from './lib/conditions.js';
import {TopBarLights} from './lib/topBar.js';

export default class PiscaPiscaExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._animator = new Animator();
        this._topBar = null;

        this._applyAnimation();
        this._conditions = new Conditions(this._settings, still => this._animator.setPaused(still));
        this._settings.connectObject('changed', (_settings, key) => this._onSettingChanged(key), this);
        this._syncTopBar();
    }

    disable() {
        this._settings.disconnectObject(this);
        this._topBar?.destroy();
        this._topBar = null;
        this._conditions.destroy();
        this._conditions = null;
        this._animator.destroy();
        this._animator = null;
        this._settings = null;
    }

    _onSettingChanged(key) {
        switch (key) {
        case 'top-bar':
            this._syncTopBar();
            break;
        case 'mode':
        case 'speed':
        case 'brightness':
            this._applyAnimation();
            break;
        case 'palette':
        case 'bulb-size':
            this._topBar?.rebuild();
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
        };
    }

    _syncTopBar() {
        const wanted = this._settings.get_boolean('top-bar');
        if (wanted && !this._topBar) {
            this._topBar = new TopBarLights(this._animator, () => this._style());
        } else if (!wanted && this._topBar) {
            this._topBar.destroy();
            this._topBar = null;
        }
    }
}
