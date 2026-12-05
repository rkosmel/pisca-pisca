// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// The controller box of the Christmas lights: one shared, slow clock that
// drives every garland, with the classic blinking functions.
//
// Each effect splits the bulbs into a few channels (bulbs that always shine
// together) and only animates those: the alternating effect moves 2 layers,
// not one per bulb. The clock ticks 15 to 20 times per second, enough for
// slow fades, and stops completely when nothing needs to move (steady mode,
// paused, or no garland on screen), so the compositor can stay idle.
//
// On top of the effect it can play a show (the midnight countdown) and a
// few quick blinks for a notification.

import GLib from 'gi://GLib';

const COMBINATION = ['slow-glow', 'waves', 'chase', 'twinkle'];
const COMBINATION_STEP = 12; // seconds of each effect
const COMBINATION_FADE = 1.5; // seconds to blend through "all lit"
// In "combination" the four effects share one set of layers, so going from
// one to the next never repaints anything: with bulb i on channel i % 8,
// alternating (2 channels), chase (4) and waves (8) come out exactly as on
// their own, and twinkle gets the "every 8th bulb" circuits of a real
// controller box.
const SHARED_LAYOUT = {channels: 8, channelOf: bulb => bulb.index % 8};
const BLEND = 1.5; // seconds to settle back into the effect after a show
const BLINK = 0.42; // seconds from one blink for a notification to the next
const BLINK_ON = 0.18; // of which the lights are on
const SETTLE = 0.5; // seconds to settle back into the effect after the blinks
const EXTRA_FRAME_MS = 50; // the pace of a blink or a blend over a steady string

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = x => {
    x = clamp01(x);
    return x * x * (3 - 2 * x);
};

function hash(i, k) {
    let h = Math.imul(i, 374761393) + Math.imul(k, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
}

function noise(i, x) {
    const k = Math.floor(x);
    const a = hash(i, k);
    return a + (hash(i, k + 1) - a) * smooth(x - k);
}

/**
 * The effects. `level(c, t)` is how lit channel c is (0..1) at time t
 * (seconds, already sped up); `frameMs` is how often it needs a new frame.
 */
export const EFFECTS = {
    'steady': {
        channels: 1,
        frameMs: 0,
        channelOf: () => 0,
        level: () => 1,
    },
    // Alternado: two groups taking turns, fading slowly.
    'slow-glow': {
        channels: 2,
        frameMs: 66,
        channelOf: bulb => bulb.index % 2,
        level: (c, t) => {
            const a = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / 5);
            return 0.05 + 0.95 * (c ? a : 1 - a) ** 1.5;
        },
    },
    // Ondas: brightness rolling along the wire.
    'waves': {
        channels: 8,
        frameMs: 66,
        channelOf: bulb => bulb.index % 8,
        level: (c, t) => {
            const v = 0.5 + 0.5 * Math.sin(2 * Math.PI * (t / 3.5 - c / 8));
            return 0.06 + 0.94 * v ** 1.8;
        },
    },
    // Sequencial: four groups lighting one after the other, each with a tail.
    'chase': {
        channels: 4,
        frameMs: 50,
        channelOf: bulb => bulb.index % 4,
        level: (c, t) => {
            const p = t / 0.45;
            const d = (((p - c) % 4) + 4) % 4;
            if (d > 3.85)
                return 0.05 + 0.95 * smooth((d - 3.85) / 0.15);
            return 0.05 + 0.95 * smooth(1 - d / 1.7);
        },
    },
    // Cintilante: bulbs scattered over 8 channels that each flicker on their own.
    'twinkle': {
        channels: 8,
        frameMs: 66,
        channelOf: bulb => Math.floor(bulb.seed * 8),
        level: (c, t) => {
            const n = noise(c, t * (0.55 + hash(c, 7) * 0.6) + c * 3.7);
            return 0.12 + 0.88 * smooth((n - 0.22) / 0.5);
        },
    },

    // Not in the menus: the midnight show, on a clock of real seconds.

    // The last ten seconds: the string fills up, one tenth per second.
    'countdown': {
        channels: 10,
        frameMs: 50,
        channelOf: bulb => Math.min(9, Math.floor(bulb.pos * 10)),
        level: (c, t) => 0.05 + 0.95 * smooth((t - c) / 0.25),
    },
    // Midnight: a beat of darkness, five big blinks of the whole string
    // (slower than three a second), then sparkles everywhere.
    'celebrate': {
        channels: 8,
        frameMs: 50,
        channelOf: bulb => Math.floor(bulb.seed * 8),
        level: (c, t) => {
            if (t < 0.25)
                return 0.04;
            if (t < 4.25)
                return ((t - 0.25) * 1.25) % 1 < 0.55 ? 1 : 0.06;
            const n = noise(c, t * 2.6 + c * 3.7);
            return 0.1 + 0.9 * smooth((n - 0.3) / 0.35);
        },
    },
};

/** The midnight show: [effect, seconds] steps. */
export const MIDNIGHT = [['countdown', 10], ['celebrate', 60]];

/**
 * When the last blink for a notification goes off.
 *
 * @param {number} blinks - how many blinks
 * @returns {number} seconds since the notification
 */
const blinksEnd = blinks => (blinks - 1) * BLINK + BLINK_ON;

/**
 * A notification: a few quick blinks of the whole string ("pisca-pisca"),
 * then back into the effect.
 *
 * @param {number} v - level of the effect
 * @param {number} dt - seconds since the notification
 * @param {number} blinks - how many blinks
 * @returns {number}
 */
function pingLevel(v, dt, blinks) {
    const end = blinksEnd(blinks);
    if (dt < end)
        return dt % BLINK < BLINK_ON ? 1 : 0.05;
    return 1 + (v - 1) * smooth((dt - end) / SETTLE);
}

/**
 * In "combination", every effect fades into "all lit" before the next one
 * starts from "all lit", so switching channels never shows.
 *
 * @param {number} v - level of the current effect
 * @param {number} t - time in seconds
 * @returns {number}
 */
function combinationFade(v, t) {
    const into = t % COMBINATION_STEP;
    if (into < COMBINATION_FADE)
        return 1 + (v - 1) * smooth(into / COMBINATION_FADE);
    if (into > COMBINATION_STEP - COMBINATION_FADE)
        return v + (1 - v) * smooth((into - (COMBINATION_STEP - COMBINATION_FADE)) / COMBINATION_FADE);
    return v;
}

export class Animator {
    constructor() {
        this._garlands = new Set();
        this._mode = 'slow-glow';
        this._layout = null; // channels the garlands are split into now
        this._speed = 1;
        this._brightness = 0.9;
        this._paused = false;
        this._time = 0; // the effect's clock: seconds, sped up
        this._lastTick = 0;
        this._timerId = 0;
        this._frameMs = 0;
        this._show = null; // {steps, start} while a show plays
        this._pingStart = -Infinity; // monotonic µs
        this._pingBlinks = 2;
        this._blendStart = -Infinity; // monotonic µs, when a show ended
    }

    /**
     * @param {object} p - parameters
     * @param {string} p.mode - effect, or 'combination'
     * @param {number} p.speed - speed multiplier
     * @param {number} p.brightness - 0..1
     */
    configure({mode, speed, brightness}) {
        this._mode = mode === 'combination' || mode in EFFECTS ? mode : 'slow-glow';
        this._speed = speed;
        this._brightness = brightness;
        this._sync();
    }

    /** @param {boolean} paused - keep the lights on, but still */
    setPaused(paused) {
        if (this._paused === paused)
            return;
        this._paused = paused;
        this._sync();
    }

    /**
     * Plays a show once over the current effect.
     *
     * @param {Array[]} steps - [effect, seconds] pairs, like MIDNIGHT
     * @param {number} [skip] - seconds already gone (to stay on the clock)
     */
    play(steps, skip = 0) {
        this._show = {steps, start: GLib.get_monotonic_time() - skip * 1e6};
        this._sync();
    }

    /**
     * Quick blinks, for a notification. Not while paused.
     *
     * @param {number} [blinks] - how many
     */
    ping(blinks = 2) {
        if (this._paused)
            return;
        this._pingBlinks = blinks;
        this._pingStart = GLib.get_monotonic_time();
        this._sync();
    }

    /** @returns {number} seconds of the blinks for a notification, settling included */
    get _pingLength() {
        return blinksEnd(this._pingBlinks) + SETTLE;
    }

    /** @param {object} garland - a Garland */
    add(garland) {
        this._garlands.add(garland);
        garland.onVisibilityChanged = () => this._sync();
        if (this._layout)
            garland.setChannels(this._layout.channels, this._layout.channelOf);
        this._sync();
    }

    /** @param {object} garland - a Garland */
    remove(garland) {
        garland.onVisibilityChanged = null;
        this._garlands.delete(garland);
        this._sync();
    }

    destroy() {
        this._stop();
        for (const garland of this._garlands)
            garland.onVisibilityChanged = null;
        this._garlands.clear();
    }

    /** @returns {boolean} whether the clock is ticking */
    get running() {
        return this._timerId !== 0;
    }

    /**
     * What plays right now.
     *
     * @param {number} now - monotonic time, µs
     * @returns {{name: string, t: number, show: boolean}} the effect and its clock
     */
    _moment(now) {
        if (this._show) {
            let t = (now - this._show.start) / 1e6;
            for (const [name, seconds] of this._show.steps) {
                if (t < seconds)
                    return {name, t, show: true};
                t -= seconds;
            }
            this._show = null;
            this._blendStart = now;
        }
        if (this._mode !== 'combination')
            return {name: this._mode, t: this._time, show: false};
        const name = COMBINATION[Math.floor(this._time / COMBINATION_STEP) % COMBINATION.length];
        return {name, t: this._time, show: false};
    }

    /** Whether a blink or a settling blend is still going. */
    _extra(now) {
        return now - this._pingStart < this._pingLength * 1e6 || now - this._blendStart < BLEND * 1e6;
    }

    _shouldRun(now) {
        if (this._paused || ![...this._garlands].some(garland => garland.visible))
            return false;
        const {show} = this._moment(now);
        return show || this._mode !== 'steady' || this._extra(now);
    }

    _frameMsAt(now) {
        // A steady string still needs a clock for a blink or a blend.
        return EFFECTS[this._moment(now).name].frameMs || EXTRA_FRAME_MS;
    }

    _useLayout(layout) {
        if (layout === this._layout)
            return;
        this._layout = layout;
        for (const garland of this._garlands)
            garland.setChannels(layout.channels, layout.channelOf);
    }

    /**
     * @param {number[]} levels - one per channel
     * @param {number} motion - 0..1, how much of the light runs down the
     *   tubes of a meteor shower instead of standing still in them
     */
    _applyLevels(levels, motion) {
        const rain = {time: this._time, motion, brightness: this._brightness};
        for (const garland of this._garlands)
            garland.applyLevels(levels, rain);
    }

    _sync() {
        const now = GLib.get_monotonic_time();
        if (!this._shouldRun(now)) {
            this._stop();
            // Steady, paused or hidden: every bulb on, and no timer at all.
            if (this._mode === 'steady' || !this._layout)
                this._useLayout(EFFECTS.steady);
            this._applyLevels(new Array(this._layout.channels).fill(this._brightness), 0);
            return;
        }

        // Each effect (and each step of a show) keeps its own pace.
        const frameMs = this._frameMsAt(now);
        if (this._timerId && frameMs !== this._frameMs)
            this._stop();
        if (!this._timerId) {
            this._frameMs = frameMs;
            this._lastTick = now;
            this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, frameMs, () => {
                this._tick();
                return GLib.SOURCE_CONTINUE;
            });
        }
        this._render(now);
    }

    _stop() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
    }

    _tick() {
        const now = GLib.get_monotonic_time();
        this._time += (now - this._lastTick) / 1e6 * this._speed;
        this._lastTick = now;
        // Another pace (a new effect, or a show's next step), or nothing
        // left to move: let _sync() sort out the clock.
        if (!this._shouldRun(now) || this._frameMsAt(now) !== this._frameMs)
            this._sync();
        else
            this._render(now);
    }

    _render(now) {
        const moment = this._moment(now);
        const effect = EFFECTS[moment.name];
        const combination = !moment.show && this._mode === 'combination';
        this._useLayout(combination ? SHARED_LAYOUT : effect);
        const ping = (now - this._pingStart) / 1e6;
        const blend = (now - this._blendStart) / 1e6;
        // In a meteor shower the light runs down the tubes, except in a
        // show and in the steady effect, where whole tubes light up so the
        // countdown and the blinks read well. It eases back after them.
        let motion = moment.show || this._mode === 'steady' ? 0 : 1;
        if (blend < BLEND)
            motion *= smooth(blend / BLEND);
        const pinging = ping < this._pingLength;
        if (pinging)
            motion *= smooth((ping - blinksEnd(this._pingBlinks)) / SETTLE);
        const levels = [];
        for (let c = 0; c < this._layout.channels; c++) {
            let v = effect.level(c % effect.channels, moment.t);
            if (combination)
                v = combinationFade(v, moment.t);
            if (blend < BLEND)
                v = 1 + (v - 1) * smooth(blend / BLEND);
            if (pinging)
                v = pingLevel(v, ping, this._pingBlinks);
            levels.push(v * this._brightness);
        }
        this._applyLevels(levels, motion);
    }
}
