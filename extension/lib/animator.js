// SPDX-License-Identifier: GPL-2.0-or-later
// The controller box of the Christmas lights: one shared, slow clock that
// drives every garland, with the classic blinking functions.
//
// Each effect splits the bulbs into a few channels (bulbs that always shine
// together) and only animates those: the alternating effect moves 2 layers,
// not one per bulb. The clock ticks 15 to 20 times per second, enough for
// slow fades, and stops completely when nothing needs to move (steady mode,
// paused, or no garland on screen), so the compositor can stay idle.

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
};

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
        this._time = 0;
        this._lastTick = 0;
        this._timerId = 0;
        this._frameMs = 0;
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

    _currentEffect() {
        if (this._mode !== 'combination')
            return this._mode;
        return COMBINATION[Math.floor(this._time / COMBINATION_STEP) % COMBINATION.length];
    }

    _useLayout(layout) {
        if (layout === this._layout)
            return;
        this._layout = layout;
        for (const garland of this._garlands)
            garland.setChannels(layout.channels, layout.channelOf);
    }

    _applyLevels(levels) {
        for (const garland of this._garlands)
            garland.applyLevels(levels);
    }

    _shouldRun() {
        if (this._paused || this._mode === 'steady')
            return false;
        for (const garland of this._garlands) {
            if (garland.visible)
                return true;
        }
        return false;
    }

    _sync() {
        if (!this._shouldRun()) {
            this._stop();
            // Steady, paused or hidden: every bulb on, and no timer at all.
            if (this._mode === 'steady' || !this._layout)
                this._useLayout(EFFECTS.steady);
            this._applyLevels(new Array(this._layout.channels).fill(this._brightness));
            return;
        }

        // In "combination" the clock keeps the pace of the current effect.
        const frameMs = EFFECTS[this._currentEffect()].frameMs;
        if (this._timerId && frameMs !== this._frameMs)
            this._stop();
        if (!this._timerId) {
            this._frameMs = frameMs;
            this._lastTick = GLib.get_monotonic_time();
            this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, frameMs, () => {
                this._tick();
                return GLib.SOURCE_CONTINUE;
            });
        }
        this._render();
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
        if (EFFECTS[this._currentEffect()].frameMs === this._frameMs)
            this._render();
        else
            this._sync(); // a new effect in "combination", with another pace
    }

    _render() {
        const effect = EFFECTS[this._currentEffect()];
        const combination = this._mode === 'combination';
        this._useLayout(combination ? SHARED_LAYOUT : effect);
        const levels = [];
        for (let c = 0; c < this._layout.channels; c++) {
            let v = effect.level(c % effect.channels, this._time);
            if (combination)
                v = combinationFade(v, this._time);
            levels.push(v * this._brightness);
        }
        this._applyLevels(levels);
    }
}
