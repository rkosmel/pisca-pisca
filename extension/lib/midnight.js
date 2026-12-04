// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Midnight on Christmas Eve and on New Year's Eve: ten seconds of countdown
// along the string, then a minute of celebration.
//
// The wall clock is read every half a minute (a timer of hours would run
// late after a suspend), and the show starts on the dot. A computer woken up
// in the middle of the show joins it where it is.

import GLib from 'gi://GLib';

const OCCASIONS = [
    {month: 12, day: 24, kind: 'christmas'}, // midnight into the 25th
    {month: 12, day: 31, kind: 'new-year'},
];
export const COUNTDOWN = 10; // seconds before midnight
export const LENGTH = 70; // the whole show: countdown and celebration
const CHECK = 30; // seconds between looks at the clock

export class Midnight {
    /**
     * @param {function(string, number): void} onShow - called with the
     *   occasion ('christmas' or 'new-year') and how many seconds into the
     *   show it already is
     */
    constructor(onShow) {
        this._onShow = onShow;
        this._played = new Set();
        this._exactId = 0;
        this._checkId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, CHECK, () => {
            this._check();
            return GLib.SOURCE_CONTINUE;
        });
        this._check();
    }

    destroy() {
        GLib.source_remove(this._checkId);
        if (this._exactId)
            GLib.source_remove(this._exactId);
        this._checkId = this._exactId = 0;
    }

    _check() {
        const now = GLib.DateTime.new_now_local();
        // Last year's too: right after midnight on New Year's Day, the show
        // that is still going belongs to December 31st of the year before.
        for (const year of [now.get_year() - 1, now.get_year()]) {
            for (const {month, day, kind} of OCCASIONS) {
                const midnight = GLib.DateTime.new_local(year, month, day, 0, 0, 0).add_days(1);
                const key = `${midnight.get_year()}-${kind}`;
                if (this._played.has(key))
                    continue;
                const into = COUNTDOWN - midnight.difference(now) / GLib.TIME_SPAN_SECOND;
                if (into >= 0 && into < LENGTH) {
                    this._played.add(key);
                    this._onShow(kind, into);
                } else if (into < 0 && -into <= CHECK + 1) {
                    this._startOnTheDot(-into);
                }
            }
        }
    }

    _startOnTheDot(seconds) {
        if (this._exactId)
            GLib.source_remove(this._exactId);
        this._exactId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.ceil(seconds * 1000), () => {
            this._exactId = 0;
            this._check();
            return GLib.SOURCE_REMOVE;
        });
    }
}
