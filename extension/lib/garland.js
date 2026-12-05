// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// A string of lights: one wire with bulbs along it.
//
// Drawing is paid once. The wire, the sockets and the unlit glass go into a
// single texture. The lit glass and halos go on top, in one layer per
// "channel" (bulbs that always shine together). Animating only changes the
// layers' opacity, which the compositor blends on the GPU without redrawing
// anything. A meteor shower adds a small sprite per tube, the light running
// down it, that the clock only moves.

import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Bulb from './bulb.js';
import * as Fairy from './fairy.js';
import * as Icicle from './icicle.js';
import * as Meteor from './meteor.js';
import {hexToRgb} from './palette.js';

/**
 * Seeded random numbers (mulberry32), so a garland is hung the same way every time.
 *
 * @param {number} seed - any integer
 * @returns {function(): number} values in [0, 1)
 */
export function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const lerp = (a, b, t) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});

/**
 * A slack wire between two hooks, as a cubic Bézier (an exact parabola).
 *
 * @param {{x: number, y: number}} p0 - first hook
 * @param {{x: number, y: number}} p1 - second hook
 * @param {number} sag - how far the middle of the wire droops
 * @param {{x: number, y: number}} towards - direction of the droop
 * @returns {object[]} [p0, c1, c2, p1]
 */
export function sagSegment(p0, p1, sag, towards = {x: 0, y: 1}) {
    const q = {
        x: (p0.x + p1.x) / 2 + towards.x * 2 * sag,
        y: (p0.y + p1.y) / 2 + towards.y * 2 * sag,
    };
    return [p0, lerp(p0, q, 2 / 3), lerp(p1, q, 2 / 3), p1];
}

/**
 * A wire hung on hooks along a straight line, drooping between them. Hooks
 * and droops vary a little, like lights hung by hand.
 *
 * @param {object} p - parameters
 * @param {{x: number, y: number}} p.from - where the line starts
 * @param {{x: number, y: number}} p.to - where it ends
 * @param {number} p.span - average distance between hooks
 * @param {number} p.sag - average droop between hooks
 * @param {{x: number, y: number}} p.towards - direction of the droop
 * @param {function(): number} p.random - seeded random numbers
 * @returns {object[][]} cubic segments
 */
export function hangWire({from, to, span, sag, towards, random}) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const segments = [];
    let prev = from;
    for (let at = 0; at < length;) {
        const next = Math.min(length, at + span * (0.85 + 0.3 * random()));
        const droop = sag * (0.8 + 0.4 * random());
        const p = lerp(from, to, next / length);
        segments.push(sagSegment(prev, p, droop, towards));
        prev = p;
        at = next;
    }
    return segments;
}

function cubicAt([p0, c1, c2, p1], t) {
    const u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return {
        x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
        y: a * p0.y + b * c1.y + c * c2.y + d * p1.y,
    };
}

/** The wire as a polyline with arc lengths, to space the bulbs evenly. */
function flatten(segments, steps = 32) {
    const pts = [];
    let len = 0;
    let prev = null;
    for (const seg of segments) {
        for (let i = prev ? 1 : 0; i <= steps; i++) {
            const p = cubicAt(seg, i / steps);
            if (prev)
                len += Math.hypot(p.x - prev.x, p.y - prev.y);
            pts.push({x: p.x, y: p.y, len});
            prev = p;
        }
    }
    return {pts, total: len};
}

function sampleAt({pts}, at) {
    let lo = 0;
    let hi = pts.length - 1;
    while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (pts[m].len <= at)
            lo = m;
        else
            hi = m;
    }
    const a = pts[lo];
    const b = pts[hi];
    const t = (at - a.len) / ((b.len - a.len) || 1);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    return {x: a.x + dx * t, y: a.y + dy * t, tx: dx / d, ty: dy / d};
}

/**
 * How far the lights reach from the wire.
 *
 * @param {string} model - 'bulbs', 'fairy', 'icicle' or 'meteor'
 * @returns {number} pixels at size 1
 */
export function reachOf(model) {
    switch (model) {
    case 'meteor':
        return Meteor.REACH;
    case 'icicle':
        return Icicle.REACH;
    default:
        return Bulb.BULB_LENGTH;
    }
}

/**
 * Which way lights hang from a point of the wire.
 *
 * @param {object} p - point on the wire, with its direction
 * @param {{x: number, y: number}} outward - side of the wire they hang to
 * @param {number} droop - 0..1, how much they lean towards the floor
 * @returns {{x: number, y: number}} direction (not of length 1)
 */
function hangDirection(p, outward, droop) {
    let x = -p.ty;
    let y = p.tx;
    if (x * outward.x + y * outward.y < 0) {
        x = -x;
        y = -y;
    }
    return {x: x - x * droop, y: y + (1 - y) * droop};
}

/**
 * Where the bulbs go along a piece of wire.
 *
 * @param {number} length - length of the piece
 * @param {number} spacing - distance between bulbs (Infinity: none)
 * @param {number} offset - where the first one goes
 * @param {boolean} centered - centered on the piece instead
 * @returns {number[]} distances along the piece
 */
function bulbStops(length, spacing, offset, centered) {
    const stops = [];
    if (!Number.isFinite(spacing) || spacing <= 0)
        return stops;
    if (centered) {
        const n = Math.floor(length / spacing);
        const first = (length - (n - 1) * spacing) / 2;
        for (let i = 0; i < n; i++)
            stops.push(first + i * spacing);
    } else {
        for (let at = offset; at <= length - spacing * 0.3; at += spacing)
            stops.push(at);
    }
    return stops;
}

export class Garland {
    /**
     * @param {object} p - parameters
     * @param {number} p.width - actor width
     * @param {number} p.height - actor height
     * @param {object[][]} [p.segments] - cubic segments of the wire, in actor coordinates
     * @param {object[][][]} [p.runs] - or several pieces of wire, each a list of segments
     * @param {number} p.scale - pixels per unit
     * @param {number} p.spacing - distance between bulbs along the wire (Infinity: a bare wire)
     * @param {number} [p.offset] - where the first bulb goes along each piece
     * @param {boolean} [p.centered] - center the bulbs on each piece instead
     * @param {string[]} p.colors - bulb colors, used in order
     * @param {{x: number, y: number}} p.outward - side of the wire the bulbs hang to
     * @param {number} [p.droop] - 0..1, how much the bulbs lean towards the floor
     * @param {function(): number} p.random - seeded random numbers
     * @param {string} [p.model] - 'bulbs' (mini bulbs), 'fairy' (fairy lights),
     *   'icicle' (icicle lights) or 'meteor' (meteor shower)
     * @param {boolean} [p.ends] - one light at the end of each piece instead (tubes round a wrapped dock)
     * @param {number} [p.room] - how far from the wire icicles may reach
     */
    constructor({
        width, height, segments, runs = [segments], scale, spacing, offset = 0, centered = false,
        colors, outward, droop = 0, random, model = 'bulbs', ends = false, room = Infinity,
    }) {
        this._scale = scale;
        this._model = model;
        this._rain = null;
        this._strands = []; // icicles
        this._runs = runs.filter(run => run?.length > 0);
        this._polys = this._runs.map(run => flatten(run));
        this._width = width;
        this._height = height;
        this._bulbs = [];
        this._layers = [];
        this.onVisibilityChanged = null;

        this.actor = new Clutter.Actor({width, height, reactive: false});
        this._base = new St.DrawingArea({width, height, reactive: false});
        this._base.connect('repaint', area => this._paintBase(area));
        this.actor.add_child(this._base);

        const look = {rgbs: colors.map(hexToRgb), outward, droop, random, room};
        const total = this._polys.reduce((sum, poly) => sum + poly.total, 0) || 1;
        let pitch = spacing;
        if (model === 'fairy')
            pitch *= Fairy.SPACING;
        if (model === 'icicle')
            pitch *= Icicle.SPACING;
        if (model === 'meteor') {
            pitch *= Meteor.SPACING;
            look.length = this._tubeLength(ends);
        }
        let index = 0;
        let before = 0;
        for (const poly of this._polys) {
            const stops = ends ? [poly.total] : bulbStops(poly.total, pitch, offset, centered);
            for (const at of stops)
                index += this._addLights(sampleAt(poly, at), index, (before + at) / total, look);
            before += poly.total;
        }
        if (model === 'meteor')
            this._rain = new Meteor.Rain(this.actor, this._bulbs, scale);

        this.actor.connect('notify::mapped', () => this.onVisibilityChanged?.());
        // When the shell shuts down it destroys its whole UI, ours included,
        // without disabling extensions first: then there is nothing to light.
        this._destroyed = false;
        this.actor.connect('destroy', () => {
            this._destroyed = true;
            this._layers = [];
            this._rain = null;
        });
    }

    /**
     * Hangs what goes at point p of the wire: a bulb, a tube, a strand...
     *
     * @param {object} p - point on the wire, with its direction
     * @param {number} index - number of the first light, along the whole string
     * @param {number} pos - 0..1, how far along the whole string
     * @param {object} look - colors, outward, droop, random, room and the tubes' length
     * @returns {number} how many lights went there
     */
    _addLights(p, index, pos, look) {
        switch (this._model) {
        case 'meteor':
            return this._addTube(p, index, pos, look) ? 1 : 0;
        case 'icicle':
            return this._addIcicle(p, index, pos, look);
        default:
            this._addBulb(p, index, pos, look);
            return 1;
        }
    }

    /**
     * A strand of LEDs, its length taken in turn from a pattern. Under a
     * wire it hangs straight down; off a dock at a side of the screen it
     * leans out, like the bulbs.
     *
     * @param {object} p - point on the wire, with its direction
     * @param {number} index - number of its first LED, along the whole string
     * @param {number} pos - 0..1, how far along the whole string
     * @param {object} look - colors, outward, droop, random and room
     * @returns {number} how many LEDs it has
     */
    _addIcicle(p, index, pos, {rgbs, outward, droop, random, room}) {
        const s = this._scale;
        const d = hangDirection(p, outward, outward.y > 0.5 ? 1 : droop);
        const k = Math.hypot(d.x, d.y) || 1;
        const pattern = Icicle.LENGTHS[this._strands.length % Icicle.LENGTHS.length];
        const fits = Math.floor((room / s - Icicle.FIRST) / Icicle.PITCH) + 1;
        const count = Math.min(pattern, fits);
        if (count < 1)
            return 0;
        for (let i = 0; i < count; i++) {
            const along = (Icicle.FIRST + i * Icicle.PITCH) * s;
            this._bulbs.push({
                index: index + i,
                pos,
                x: p.x + d.x / k * along,
                y: p.y + d.y / k * along,
                angle: 0,
                rgb: rgbs[(index + i) % rgbs.length],
                seed: random(),
            });
        }
        const end = this._bulbs[this._bulbs.length - 1];
        this._strands.push({x0: p.x, y0: p.y, x1: end.x, y1: end.y});
        return count;
    }

    /**
     * Tubes are rigid: they hang straight down from the wire (or stand
     * straight up on it, on a dock at the bottom of the screen), beside it
     * where the wire runs up and down.
     *
     * @param {object} p - point on the wire
     * @param {number} index - light number along the whole string
     * @param {number} pos - 0..1, how far along the whole string
     * @param {object} look - colors, outward, random and the tubes' length
     * @returns {boolean} whether the tube fits
     */
    _addTube(p, index, pos, {rgbs, outward, random, length}) {
        const s = this._scale;
        const up = outward.y < -0.5;
        const side = Math.abs(outward.x) > 0.5 ? Math.sign(outward.x) : 0;
        const x = p.x + side * Meteor.ASIDE * s;
        const y = up ? p.y - Meteor.LEAD * s - length : p.y + Meteor.LEAD * s;
        const half = Meteor.HALF_WIDTH * s;
        if (x - half < 0 || x + half > this._width || y < 0 || y + length > this._height)
            return false;
        this._bulbs.push({
            index,
            pos,
            x,
            y,
            angle: 0,
            rgb: rgbs[index % rgbs.length],
            seed: random(),
            length,
            up,
            wire: {x: p.x - x, y: p.y - y},
            drop: random(),
            pause: random(),
        });
        return true;
    }

    /**
     * Tubes one under the other (round a dock at a side of the screen) get
     * shorter when they hang close together.
     *
     * @param {boolean} ends - whether the tubes go at the ends of the pieces
     * @returns {number} length of the tubes
     */
    _tubeLength(ends) {
        const s = this._scale;
        let length = Meteor.LENGTH * s;
        if (ends) {
            const tips = this._polys.map(({pts}) => pts[pts.length - 1]);
            for (let i = 1; i < tips.length; i++)
                length = Math.min(length, Math.hypot(tips[i].x - tips[i - 1].x, tips[i].y - tips[i - 1].y) * 0.6);
        }
        return Math.max(length, 10 * s);
    }

    /**
     * @param {object} p - point on the wire, with its direction
     * @param {number} index - bulb number along the whole string
     * @param {number} pos - 0..1, how far along the whole string
     * @param {object} look - colors, outward, droop, random
     */
    _addBulb(p, index, pos, {rgbs, outward, droop, random}) {
        const d = hangDirection(p, outward, droop);
        this._bulbs.push({
            index,
            pos,
            x: p.x,
            y: p.y,
            // Rotation that turns "pointing down" into d, plus the few
            // degrees of mess of lights hung by hand.
            angle: Math.atan2(-d.x, d.y) + (random() - 0.5) * 0.34,
            rgb: rgbs[index % rgbs.length],
            seed: random(),
        });
    }

    /** @returns {boolean} whether the garland is on screen */
    get visible() {
        return !this._destroyed && this.actor.mapped;
    }

    /**
     * Puts the bulbs that always shine together on one layer each, so an
     * effect moves a handful of textures instead of one per bulb (2 layers
     * for the alternating effect, instead of 70-odd).
     *
     * @param {number} count - number of channels
     * @param {function(object): number} channelOf - channel of a bulb (index, seed)
     */
    setChannels(count, channelOf) {
        if (this._destroyed)
            return;
        for (const layer of this._layers)
            layer.actor.destroy();
        this._layers = [];

        const groups = Array.from({length: count}, () => []);
        for (const bulb of this._bulbs) {
            bulb.channel = channelOf(bulb) % count;
            groups[bulb.channel].push(bulb);
        }
        for (const bulbs of groups) {
            const actor = new St.DrawingArea({
                width: this._width,
                height: this._height,
                opacity: 0,
                reactive: false,
            });
            // A single texture has nothing overlapping to blend, so it can
            // fade without being copied offscreen first.
            actor.set_offscreen_redirect(0);
            actor.connect('repaint', area => this._paintGlows(area, bulbs));
            this.actor.add_child(actor);
            this._layers.push({actor, opacity: -1});
        }
    }

    /**
     * Sets how lit each channel is.
     *
     * @param {number[]} levels - 0 (off) to 1 (fully lit), one per channel
     * @param {object} [rain] - for a meteor shower
     * @param {number} rain.time - clock of the light running down, in seconds
     * @param {number} rain.motion - 0..1: how much of the light runs down,
     *   instead of standing still in the whole tube
     * @param {number} rain.brightness - the brightness setting
     */
    applyLevels(levels, {time = 0, motion = 0, brightness = 1} = {}) {
        const still = this._rain ? 1 - motion : 1;
        this._layers.forEach((layer, c) => {
            let o = Math.round(255 * (levels[c] ?? 0) * still);
            o = o < 0 ? 0 : o > 255 ? 255 : o;
            if (o !== layer.opacity) {
                layer.opacity = o;
                layer.actor.opacity = o;
            }
        });
        this._rain?.update(levels, time, motion, brightness);
    }

    destroy() {
        this.onVisibilityChanged = null;
        if (!this._destroyed)
            this.actor.destroy();
        this._layers = [];
        this._bulbs = [];
        this._rain = null;
    }

    _paintGlows(area, bulbs) {
        const cr = area.get_context();
        const s = this._scale;
        for (const bulb of bulbs) {
            cr.save();
            cr.translate(bulb.x, bulb.y);
            if (this._model === 'fairy' || this._model === 'icicle') {
                Fairy.drawLit(cr, s, bulb.rgb);
            } else if (this._model === 'meteor') {
                Meteor.drawLit(cr, s, bulb.rgb, bulb.length);
            } else {
                cr.rotate(bulb.angle);
                Bulb.drawLitBulb(cr, s, bulb.rgb);
            }
            cr.restore();
        }
        cr.$dispose();
    }

    _tracePath(cr, dx, dy) {
        cr.newPath();
        for (const run of this._runs) {
            cr.moveTo(run[0][0].x + dx, run[0][0].y + dy);
            for (const [, c1, c2, p1] of run)
                cr.curveTo(c1.x + dx, c1.y + dy, c2.x + dx, c2.y + dy, p1.x + dx, p1.y + dy);
        }
    }

    _paintBase(area) {
        const cr = area.get_context();
        const s = this._scale;
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineJoin(Cairo.LineJoin.ROUND);
        if (this._model === 'fairy')
            this._paintCopperWire(cr, s);
        else
            this._paintTwistedWire(cr, s);
        if (this._strands.length > 0)
            Icicle.drawStrands(cr, s, this._strands);

        // The lights while off. The lit sprites go on top of these.
        for (const bulb of this._bulbs) {
            cr.save();
            cr.translate(bulb.x, bulb.y);
            if (this._model === 'fairy' || this._model === 'icicle') {
                Fairy.drawUnlit(cr, s, bulb.rgb);
            } else if (this._model === 'meteor') {
                Meteor.drawTube(cr, s, bulb);
            } else {
                cr.rotate(bulb.angle);
                Bulb.drawShadow(cr, s);
                Bulb.drawSocket(cr, s);
                Bulb.drawUnlitGlass(cr, s, bulb.rgb);
            }
            cr.restore();
        }
        cr.$dispose();
    }

    /** Thin copper wire, with a highlight along its top. */
    _paintCopperWire(cr, s) {
        this._tracePath(cr, 0, 1.0 * s);
        cr.setSourceRGBA(0, 0, 0, 0.25);
        cr.setLineWidth(1.6 * s);
        cr.stroke();
        this._tracePath(cr, 0, 0);
        cr.setSourceRGBA(0.62, 0.36, 0.17, 1);
        cr.setLineWidth(0.9 * s);
        cr.stroke();
        this._tracePath(cr, 0, -0.25 * s);
        cr.setSourceRGBA(0.98, 0.74, 0.5, 0.45);
        cr.setLineWidth(0.4 * s);
        cr.stroke();
    }

    /** Dark green wire, with marks of two strands twisted together. */
    _paintTwistedWire(cr, s) {
        // Soft shadow under the wire.
        this._tracePath(cr, 0, 1.3 * s);
        cr.setSourceRGBA(0, 0, 0, 0.32);
        cr.setLineWidth(2.8 * s);
        cr.stroke();

        this._tracePath(cr, 0, 0);
        cr.setSourceRGBA(0.07, 0.19, 0.09, 1);
        cr.setLineWidth(1.9 * s);
        cr.stroke();
        cr.setLineWidth(0.7 * s);
        cr.setSourceRGBA(0.34, 0.60, 0.38, 0.5);
        for (const poly of this._polys) {
            for (let at = 0; at < poly.total; at += 3.4 * s) {
                const p = sampleAt(poly, at);
                const ox = (p.tx - p.ty) * 0.8 * s;
                const oy = (p.ty + p.tx) * 0.8 * s;
                cr.moveTo(p.x - ox, p.y - oy);
                cr.lineTo(p.x + ox, p.y + oy);
            }
        }
        cr.stroke();
    }
}
