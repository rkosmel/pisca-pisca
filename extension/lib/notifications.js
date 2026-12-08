// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Quick blinks when a notification pops up. It follows the shell's
// own rules for banners: nothing in Do Not Disturb, nothing for quiet
// notifications or apps with banners turned off. Only new notifications
// blink (a download updating its progress does not blink again), at most
// once every two seconds.
//
// It listens to 'notification-added', which comes right before the shell
// shows the banner: by 'notification-request-banner' the shell has already
// marked the notification as seen. A notification that is updated while it
// is still around is not added again, so it does not blink again; an app
// that replaces one with a new one (as GTK apps do) gets a new banner, and
// a new blink.

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

const MIN_GAP = 2 * GLib.TIME_SPAN_SECOND;

export class NotificationBlink {
    /** @param {function(): void} onNotification - blink */
    constructor(onNotification) {
        this._onNotification = onNotification;
        this._last = -Infinity;
        Main.messageTray.connectObject(
            'source-added', (_tray, source) => this._watch(source),
            // A source can live on after it leaves the tray (an app whose
            // notifications were turned off): stop listening to it there.
            'source-removed', (_tray, source) => source.disconnectObject(this),
            this);
        Main.messageTray.getSources().forEach(source => this._watch(source));
    }

    destroy() {
        Main.messageTray.disconnectObject(this);
        Main.messageTray.getSources().forEach(source => source.disconnectObject(this));
    }

    _watch(source) {
        source.connectObject('notification-added',
            (_source, notification) => this._onAdded(notification), this);
    }

    _onAdded(notification) {
        const {Urgency} = MessageTray;
        if (notification.acknowledged || notification.urgency === Urgency.LOW)
            return;
        if (!notification.source.policy.showBanners && notification.urgency !== Urgency.CRITICAL)
            return;

        const now = GLib.get_monotonic_time();
        if (now - this._last < MIN_GAP)
            return;
        this._last = now;
        this._onNotification();
    }
}
