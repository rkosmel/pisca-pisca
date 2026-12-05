// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// A meteor shower string: clear tubes full of tiny LEDs, hanging from the
// wire, where the light runs down like rain.
//
// Tube space: the origin is the top of the tube, on its axis, and the tube
// goes down to y = length. Sizes are in pixels at size 1 and are multiplied
// by `s`.

import Cairo from 'cairo';
import St from 'gi://St';

import {mix, shade} from './palette.js';

const WHITE = [1, 1, 1];
const CLEAR = [0.82, 0.85, 0.88];

const TUBE_W = 3.8;
const CAP = 2.2; // the plastic cap that holds the tube on the wire
const HOOK = 1.4; // from the wire to the cap
const HEAD = 6; // radius of the bright drop at the front of the light
const TAIL = 0.8; // length of the tail, as a part of the tube
const FALL = 1.1; // seconds for the light to run down a tube
const PAUSE = [0.05, 0.45]; // seconds of dark between two drops, at random
// The effects make the rain brighter and dimmer, but never put it out: a
// tube on a dim channel still rains at this part of the brightness.
const FLOOR = 0.45;

/** Length of a tube. */
export const LENGTH = 34;
/** From the wire to the far end of a tube. */
export const REACH = HOOK + CAP + LENGTH;
/** How far the light spills around a tube. */
export const GLOW = 7.5;
/** Tubes hang further apart than bulbs. */
export const SPACING = 1.7;
/** Where the wire runs up and down, the tubes hang this far beside it. */
export const ASIDE = TUBE_W / 2 + 1.8;
/** From the wire to the top of a hanging tube. */
export const LEAD = HOOK + CAP;
/** Half the width of a tube. */
export const HALF_WIDTH = TUBE_W / 2;

/** A capsule: the outline of a tube from y0 to y1. */
function tubePath(cr, w, y0, y1) {
    const r = w / 2;
    cr.newPath();
    cr.arc(0, y0 + r, r, Math.PI, 2 * Math.PI);
    cr.arc(0, y1 - r, r, 0, Math.PI);
    cr.closePath();
}

/** The light spilling around a lit stretch of tube, from y0 to y1. */
function glowAlong(cr, s, rgb, y0, y1) {
    cr.setLineCap(Cairo.LineCap.ROUND);
    for (const [k, alpha] of [[2, 0.08], [1.4, 0.12], [0.85, 0.2]]) {
        cr.setLineWidth(GLOW * k * s);
        cr.setSourceRGBA(...rgb, alpha);
        cr.moveTo(0, y0);
        cr.lineTo(0, y1);
        cr.stroke();
    }
}

/** The tube full of light, from y0 to y1: white-hot in the middle. */
function litGlass(cr, s, rgb, y0, y1) {
    const w = TUBE_W * s;
    tubePath(cr, w, y0, y1);
    const g = new Cairo.LinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStopRGBA(0.0, ...rgb, 0.85);
    g.addColorStopRGBA(0.5, ...mix(rgb, WHITE, 0.7), 1);
    g.addColorStopRGBA(1.0, ...rgb, 0.85);
    cr.setSource(g);
    cr.fill();
}

/**
 * A tube while off: clear plastic with a row of LEDs inside, and the cap
 * and hook that hold it on the wire.
 *
 * @param {Cairo.Context} cr - context in tube space
 * @param {number} s - scale
 * @param {object} tube - rgb, length, up (standing on the wire) and wire (where the wire is)
 */
export function drawTube(cr, s, {rgb, length, up, wire}) {
    const w = TUBE_W * s;
    const cap = CAP * s;
    const capTop = up ? length : -cap;

    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineWidth(0.9 * s);
    cr.setSourceRGBA(0.05, 0.13, 0.07, 1);
    cr.moveTo(wire.x, wire.y);
    cr.lineTo(0, up ? length + cap : -cap);
    cr.stroke();

    // A faint shadow, so the tube still reads over light windows.
    tubePath(cr, w, 0.9 * s, length + 0.9 * s);
    cr.setSourceRGBA(0, 0, 0, 0.16);
    cr.fill();

    // Clear plastic, brighter at the edges, with a hint of the LEDs' color.
    tubePath(cr, w, 0, length);
    const g = new Cairo.LinearGradient(-w / 2, 0, w / 2, 0);
    const tint = mix(rgb, CLEAR, 0.6);
    g.addColorStopRGBA(0.0, ...CLEAR, 0.34);
    g.addColorStopRGBA(0.3, ...tint, 0.12);
    g.addColorStopRGBA(0.7, ...tint, 0.09);
    g.addColorStopRGBA(1.0, ...CLEAR, 0.27);
    cr.setSource(g);
    cr.fillPreserve();
    cr.setLineWidth(0.5 * s);
    cr.setSourceRGBA(0.08, 0.09, 0.1, 0.35);
    cr.stroke();

    // The LEDs inside, in a row.
    cr.setSourceRGBA(...shade(rgb, 0.8), 0.45);
    for (let y = 2.2 * s; y < length - 1.5 * s; y += 3.2 * s) {
        cr.newPath();
        cr.arc(0, y, 0.55 * s, 0, 2 * Math.PI);
        cr.fill();
    }

    // A reflection along one side.
    cr.setLineWidth(0.6 * s);
    cr.setSourceRGBA(1, 1, 1, 0.35);
    cr.moveTo(-w * 0.22, 1.4 * s);
    cr.lineTo(-w * 0.22, length - 1.4 * s);
    cr.stroke();

    // The cap, dark green like the sockets of the bulbs.
    const r = 0.7 * s;
    const x = -w / 2 - 0.25 * s;
    const cw = w + 0.5 * s;
    cr.newPath();
    cr.arc(x + r, capTop + r, r, Math.PI, 1.5 * Math.PI);
    cr.arc(x + cw - r, capTop + r, r, 1.5 * Math.PI, 2 * Math.PI);
    cr.arc(x + cw - r, capTop + cap - r, r, 0, 0.5 * Math.PI);
    cr.arc(x + r, capTop + cap - r, r, 0.5 * Math.PI, Math.PI);
    cr.closePath();
    cr.setSourceRGBA(0.05, 0.16, 0.08, 1);
    cr.fill();
}

/**
 * A tube lit from end to end, for when the light stands still (steady
 * effect, a pause, the midnight show). Drawn over the tube while off.
 *
 * @param {Cairo.Context} cr - context in tube space
 * @param {number} s - scale
 * @param {number[]} rgb - color of the LEDs
 * @param {number} length - length of the tube
 */
export function drawLit(cr, s, rgb, length) {
    const r = TUBE_W / 2 * s;
    glowAlong(cr, s, rgb, r, length - r);
    litGlass(cr, s, rgb, 0, length);
}

/**
 * The light running down: a bright drop with a tail fading upwards. The
 * drop is at the origin and the tail goes up to y = -tail.
 *
 * @param {Cairo.Context} cr - context with the drop at the origin
 * @param {number} s - scale
 * @param {number[]} rgb - color of the LEDs
 * @param {number} tail - length of the tail
 */
function drawDrop(cr, s, rgb, tail) {
    cr.pushGroup();
    glowAlong(cr, s, rgb, -tail, 0);
    litGlass(cr, s, rgb, -tail, TUBE_W / 2 * s);
    const r = HEAD * s;
    const drop = new Cairo.RadialGradient(0, 0, 0, 0, 0, r);
    drop.addColorStopRGBA(0.0, ...mix(rgb, WHITE, 0.92), 1);
    drop.addColorStopRGBA(0.3, ...mix(rgb, WHITE, 0.45), 0.95);
    drop.addColorStopRGBA(0.65, ...rgb, 0.3);
    drop.addColorStopRGBA(1.0, ...rgb, 0);
    cr.setSource(drop);
    cr.newPath();
    cr.arc(0, 0, r, 0, 2 * Math.PI);
    cr.fill();
    cr.popGroupToSource();

    const fade = new Cairo.LinearGradient(0, -tail, 0, 0);
    fade.addColorStopRGBA(0.0, 0, 0, 0, 0);
    fade.addColorStopRGBA(0.3, 0, 0, 0, 0.16);
    fade.addColorStopRGBA(0.65, 0, 0, 0, 0.52);
    fade.addColorStopRGBA(0.88, 0, 0, 0, 0.88);
    fade.addColorStopRGBA(1.0, 0, 0, 0, 1);
    cr.mask(fade);
}

/**
 * Where a drop is in its tube.
 *
 * @param {number} time - clock, in seconds
 * @param {number} period - seconds from one drop to the next
 * @param {number} phase - 0..1, so the tubes don't all drop together
 * @returns {number} 0..1 while the light runs down, -1 between drops
 */
function dropAt(time, period, phase) {
    const into = (((time / period + phase) % 1) + 1) % 1 * period;
    // Slow at first, then faster, like a falling drop.
    return into < FALL ? (into / FALL) ** 1.3 : -1;
}

/**
 * The light running down the tubes: in each tube, a small sprite (the drop
 * and its tail) slides down. Coming in at the top and running out at the
 * bottom, it shrinks to fit in the tube instead of being cut, which would
 * cost the compositor much more. Like fading a layer, moving or shrinking a
 * sprite doesn't redraw anything.
 */
export class Rain {
    /**
     * @param {Clutter.Actor} parent - where the sprites go
     * @param {object[]} tubes - x, y (top), length, rgb, drop and pause (0..1, at random)
     * @param {number} s - scale
     */
    constructor(parent, tubes, s) {
        const pad = GLOW * s;
        const head = HEAD * s;
        this._drops = tubes.map(tube => {
            const tail = TAIL * tube.length;
            const sprite = new St.DrawingArea({
                x: tube.x - pad,
                y: tube.y,
                width: 2 * pad,
                height: tail + head,
                opacity: 0,
                reactive: false,
            });
            sprite.set_offscreen_redirect(0);
            sprite.set_pivot_point(0.5, 0);
            sprite.connect('repaint', area => {
                const cr = area.get_context();
                cr.translate(pad, tail);
                drawDrop(cr, s, tube.rgb, tail);
                cr.$dispose();
            });
            parent.add_child(sprite);
            return {
                tube,
                sprite,
                tail,
                period: FALL + PAUSE[0] + (PAUSE[1] - PAUSE[0]) * tube.pause,
                phase: tube.drop,
                opacity: 0,
                shrink: 1,
            };
        });
    }

    /**
     * @param {number[]} levels - how lit each channel is
     * @param {number} time - clock of the drops, in seconds
     * @param {number} motion - 0..1, how much of the light runs down
     * @param {number} brightness - the brightness setting
     */
    update(levels, time, motion, brightness) {
        for (const drop of this._drops) {
            const lit = FLOOR * brightness + (1 - FLOOR) * (levels[drop.tube.channel] ?? 0);
            const level = lit * motion;
            const k = level > 0.004 ? dropAt(time, drop.period, drop.phase) : -1;
            let opacity = 0;
            if (k >= 0) {
                // The front of the light runs from the top of the tube to a
                // tail past its bottom. The light shows from the end of its
                // tail to its front, inside the tube, and fades running out.
                const {length} = drop.tube;
                const front = k * (length + drop.tail);
                const top = Math.max(0, front - drop.tail);
                const shrink = (Math.min(front, length) - top) / drop.tail;
                const out = front > length ? (front - length) / drop.tail : 0;
                opacity = Math.round(255 * Math.min(1, level) * (1 - out));
                if (opacity > 0) {
                    drop.sprite.translation_y = top;
                    if (shrink !== drop.shrink) {
                        drop.shrink = shrink;
                        drop.sprite.set_scale(shrink, shrink);
                    }
                }
            }
            if (opacity !== drop.opacity) {
                drop.opacity = opacity;
                drop.sprite.opacity = opacity;
            }
        }
    }
}
