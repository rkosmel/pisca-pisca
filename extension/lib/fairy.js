// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Drawing of one LED of a fairy light string: a tiny drop of resin on a thin
// copper wire. The origin is the LED itself, on the wire. Sizes are in pixels
// at size 1 and are multiplied by `s`.

import Cairo from 'cairo';

import {mix, shade} from './palette.js';

const WHITE = [1, 1, 1];
const DROP_R = 1.5;

/** Fairy lights sit closer together than mini bulbs. */
export const SPACING = 0.5;
/** Radius of the glow around a lit LED. */
export const HALO_R = 9;

/**
 * An LED that is off: a small drop of resin, tinted by its color.
 *
 * @param {Cairo.Context} cr - context with the LED at the origin
 * @param {number} s - scale
 * @param {number[]} rgb - LED color
 */
export function drawUnlit(cr, s, rgb) {
    const r = DROP_R * s;
    cr.newPath();
    cr.arc(0, 0, r, 0, 2 * Math.PI);
    cr.setSourceRGBA(...mix(shade(rgb, 0.5), [0.55, 0.5, 0.42], 0.5), 0.9);
    cr.fill();
    cr.newPath();
    cr.arc(-0.45 * r, -0.45 * r, 0.4 * r, 0, 2 * Math.PI);
    cr.setSourceRGBA(1, 1, 1, 0.35);
    cr.fill();
}

/**
 * An LED that is on: a white-hot point in a small halo of its color. Drawn
 * exactly over the unlit drop, so fading its opacity lights the LED.
 *
 * @param {Cairo.Context} cr - context with the LED at the origin
 * @param {number} s - scale
 * @param {number[]} rgb - LED color
 */
export function drawLit(cr, s, rgb) {
    const r = HALO_R * s;
    const halo = new Cairo.RadialGradient(0, 0, 0, 0, 0, r);
    halo.addColorStopRGBA(0.0, ...rgb, 0.55);
    halo.addColorStopRGBA(0.25, ...rgb, 0.26);
    halo.addColorStopRGBA(0.6, ...rgb, 0.07);
    halo.addColorStopRGBA(1.0, ...rgb, 0);
    cr.setSource(halo);
    cr.newPath();
    cr.arc(0, 0, r, 0, 2 * Math.PI);
    cr.fill();

    const c = DROP_R * 1.6 * s;
    const core = new Cairo.RadialGradient(0, 0, 0, 0, 0, c);
    core.addColorStopRGBA(0.0, ...mix(rgb, WHITE, 0.85), 1);
    core.addColorStopRGBA(0.55, ...mix(rgb, WHITE, 0.35), 1);
    core.addColorStopRGBA(1.0, ...rgb, 0);
    cr.setSource(core);
    cr.newPath();
    cr.arc(0, 0, c, 0, 2 * Math.PI);
    cr.fill();
}
