// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// When the lights should stay still: animations turned off in Accessibility,
// the screensaver on, or (if the user wants) running on battery.

import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const UPowerIface = `
<node>
  <interface name="org.freedesktop.UPower">
    <property name="OnBattery" type="b" access="read"/>
  </interface>
</node>`;
const UPowerProxy = Gio.DBusProxy.makeProxyWrapper(UPowerIface);

export class Conditions {
    /**
     * @param {Gio.Settings} settings - extension settings
     * @param {function(boolean): void} onChange - called with whether to pause
     */
    constructor(settings, onChange) {
        this._settings = settings;
        this._onChange = onChange;
        this._onBattery = false;
        this._cancellable = new Gio.Cancellable();

        St.Settings.get().connectObject('notify::enable-animations', () => this._update(), this);
        settings.connectObject('changed::pause-on-battery', () => this._update(), this);
        Main.screenShield?.connectObject('active-changed', () => this._update(), this);

        this._upower = new UPowerProxy(Gio.DBus.system,
            'org.freedesktop.UPower', '/org/freedesktop/UPower',
            (proxy, error) => {
                if (error) {
                    if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                        console.warn(`Pisca-Pisca: no UPower, battery pause unavailable: ${error.message}`);
                    return;
                }
                proxy.connectObject('g-properties-changed', () => this._readBattery(), this);
                this._readBattery();
            }, this._cancellable);

        this._update();
    }

    destroy() {
        this._cancellable.cancel();
        St.Settings.get().disconnectObject(this);
        this._settings.disconnectObject(this);
        Main.screenShield?.disconnectObject(this);
        this._upower?.disconnectObject(this);
        this._upower = null;
        this._onChange = null;
    }

    _readBattery() {
        this._onBattery = !!this._upower?.OnBattery;
        this._update();
    }

    _update() {
        const still = !St.Settings.get().enable_animations ||
            (Main.screenShield?.active ?? false) ||
            (this._onBattery && this._settings.get_boolean('pause-on-battery'));
        this._onChange?.(still);
    }
}
