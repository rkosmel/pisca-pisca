// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Drawing of one mini Christmas bulb with Cairo.
//
// Bulb space: the origin is the top centre of the socket (where it holds the
// wire) and the bulb points to +y. Sizes are in pixels at size 1 and are
// multiplied by `s` (scale factor × bulb size setting).

import Cairo from 'cairo';

import {mix, shade} from './palette.js';

const WHITE = [1, 1, 1];

const SOCKET_TOP_W = 4.0;
const SOCKET_BOTTOM_W = 5.2;
const SOCKET_H = 4.8;
const GLASS_TOP = SOCKET_H - 0.6;
const GLASS_W = 6.4;
const GLASS_H = 11.0;

/** Radius of the soft glow around a lit bulb. */
export const HALO_R = 18;
/** Where the light comes from, along the bulb. */
export const GLASS_CENTER_Y = GLASS_TOP + GLASS_H * 0.45;
/** From the wire to the tip of the glass. */
export const BULB_LENGTH = GLASS_TOP + GLASS_H;

/** The glass: an elongated drop with a rounded tip. */
function glassPath(cr, s) {
    const top = GLASS_TOP * s;
    const w = GLASS_W / 2 * s;
    const h = GLASS_H * s;
    cr.newPath();
    cr.moveTo(-0.70 * w, top);
    cr.curveTo(-1.02 * w, top + 0.10 * h, -1.04 * w, top + 0.42 * h, -0.86 * w, top + 0.62 * h);
    cr.curveTo(-0.68 * w, top + 0.82 * h, -0.30 * w, top + 0.98 * h, 0, top + h);
    cr.curveTo(0.30 * w, top + 0.98 * h, 0.68 * w, top + 0.82 * h, 0.86 * w, top + 0.62 * h);
    cr.curveTo(1.04 * w, top + 0.42 * h, 1.02 * w, top + 0.10 * h, 0.70 * w, top);
    cr.closePath();
}

/** The socket: a small tapered plastic cylinder. */
function socketPath(cr, s) {
    const tw = SOCKET_TOP_W / 2 * s;
    const bw = SOCKET_BOTTOM_W / 2 * s;
    const h = SOCKET_H * s;
    const r = 1.1 * s;
    const q = 0.6 * s;
    cr.newPath();
    cr.moveTo(-tw, r);
    cr.curveTo(-tw, 0, -tw, 0, -tw + r, 0);
    cr.lineTo(tw - r, 0);
    cr.curveTo(tw, 0, tw, 0, tw, r);
    cr.lineTo(bw, h - q);
    cr.curveTo(bw, h, bw, h, bw - q, h);
    cr.lineTo(-bw + q, h);
    cr.curveTo(-bw, h, -bw, h, -bw, h - q);
    cr.closePath();
}

/** A reflection on the glass, so it reads as glass and not as a flat dot. */
function drawSpecular(cr, s, alpha) {
    const top = GLASS_TOP * s;
    const w = GLASS_W / 2 * s;
    const h = GLASS_H * s;

    cr.save();
    cr.translate(-0.40 * w, top + 0.36 * h);
    cr.scale(0.20 * w, 0.27 * h);
    cr.newPath();
    cr.arc(0, 0, 1, 0, 2 * Math.PI);
    cr.restore();
    const g = new Cairo.LinearGradient(0, top + 0.08 * h, 0, top + 0.64 * h);
    g.addColorStopRGBA(0, 1, 1, 1, alpha);
    g.addColorStopRGBA(1, 1, 1, 1, 0);
    cr.setSource(g);
    cr.fill();

    cr.newPath();
    cr.arc(0.38 * w, top + 0.20 * h, 0.45 * s, 0, 2 * Math.PI);
    cr.setSourceRGBA(1, 1, 1, alpha * 0.8);
    cr.fill();
}

/**
 * A faint shadow, so the bulbs still read over light windows.
 *
 * @param {Cairo.Context} cr - context in bulb space
 * @param {number} s - scale
 */
export function drawShadow(cr, s) {
    cr.save();
    cr.translate(0.9 * s, GLASS_CENTER_Y * s + 1.4 * s);
    cr.scale(GLASS_W * 0.62 * s, GLASS_H * 0.62 * s);
    const g = new Cairo.RadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStopRGBA(0, 0, 0, 0, 0.30);
    g.addColorStopRGBA(1, 0, 0, 0, 0);
    cr.setSource(g);
    cr.newPath();
    cr.arc(0, 0, 1, 0, 2 * Math.PI);
    cr.fill();
    cr.restore();
}

/**
 * The dark green socket.
 *
 * @param {Cairo.Context} cr - context in bulb space
 * @param {number} s - scale
 */
export function drawSocket(cr, s) {
    const bw = SOCKET_BOTTOM_W / 2 * s;
    socketPath(cr, s);
    const g = new Cairo.LinearGradient(-bw, 0, bw, 0);
    g.addColorStopRGBA(0.0, 0.03, 0.13, 0.06, 1);
    g.addColorStopRGBA(0.32, 0.17, 0.42, 0.22, 1);
    g.addColorStopRGBA(0.55, 0.09, 0.29, 0.13, 1);
    g.addColorStopRGBA(1.0, 0.02, 0.10, 0.04, 1);
    cr.setSource(g);
    cr.fill();

    cr.setLineWidth(0.6 * s);
    cr.setSourceRGBA(0.45, 0.70, 0.48, 0.28);
    for (const f of [0.38, 0.68]) {
        const y = SOCKET_H * f * s;
        const half = (SOCKET_TOP_W + (SOCKET_BOTTOM_W - SOCKET_TOP_W) * f) / 2 * s;
        cr.moveTo(-half * 0.85, y);
        cr.lineTo(half * 0.85, y);
    }
    cr.stroke();
}

/**
 * The glass of a bulb that is off: dark tinted glass with a reflection.
 *
 * @param {Cairo.Context} cr - context in bulb space
 * @param {number} s - scale
 * @param {number[]} rgb - bulb color
 */
export function drawUnlitGlass(cr, s, rgb) {
    const w = GLASS_W / 2 * s;
    glassPath(cr, s);
    const g = new Cairo.LinearGradient(-w, 0, w, 0);
    const edge = shade(rgb, 0.16);
    g.addColorStopRGBA(0.0, ...edge, 0.96);
    g.addColorStopRGBA(0.33, ...shade(rgb, 0.46), 0.96);
    g.addColorStopRGBA(0.68, ...shade(rgb, 0.30), 0.96);
    g.addColorStopRGBA(1.0, ...edge, 0.96);
    cr.setSource(g);
    cr.fillPreserve();
    cr.setLineWidth(0.55 * s);
    cr.setSourceRGBA(...shade(rgb, 0.10), 0.7);
    cr.stroke();
    drawSpecular(cr, s, 0.32);
}

/**
 * A lit bulb: soft halo plus glass glowing white-hot near the filament.
 * Drawn exactly over the unlit glass, so fading its opacity lights the bulb.
 *
 * @param {Cairo.Context} cr - context in bulb space
 * @param {number} s - scale
 * @param {number[]} rgb - bulb color
 */
export function drawLitBulb(cr, s, rgb) {
    const cy = GLASS_CENTER_Y * s;
    const r = HALO_R * s;

    cr.save();
    cr.translate(0, cy);
    cr.scale(1, 1.15);
    // Wide, soft light spilling around.
    const wide = new Cairo.RadialGradient(0, 0, 0, 0, 0, r);
    wide.addColorStopRGBA(0.0, ...rgb, 0.46);
    wide.addColorStopRGBA(0.3, ...rgb, 0.20);
    wide.addColorStopRGBA(0.65, ...rgb, 0.06);
    wide.addColorStopRGBA(1.0, ...rgb, 0);
    cr.setSource(wide);
    cr.newPath();
    cr.arc(0, 0, r, 0, 2 * Math.PI);
    cr.fill();
    // Tight bloom hugging the glass.
    const tight = new Cairo.RadialGradient(0, 0, 0, 0, 0, r * 0.45);
    tight.addColorStopRGBA(0.0, ...mix(rgb, WHITE, 0.3), 0.8);
    tight.addColorStopRGBA(0.5, ...rgb, 0.38);
    tight.addColorStopRGBA(1.0, ...rgb, 0);
    cr.setSource(tight);
    cr.newPath();
    cr.arc(0, 0, r * 0.45, 0, 2 * Math.PI);
    cr.fill();
    cr.restore();

    glassPath(cr, s);
    const g = new Cairo.RadialGradient(0, cy - 1.0 * s, 0, 0, cy, GLASS_H * 0.62 * s);
    g.addColorStopRGBA(0.0, ...mix(rgb, WHITE, 0.82), 1);
    g.addColorStopRGBA(0.3, ...mix(rgb, WHITE, 0.38), 1);
    g.addColorStopRGBA(0.7, ...rgb, 1);
    g.addColorStopRGBA(1.0, ...shade(rgb, 0.78), 1);
    cr.setSource(g);
    cr.fill();
    drawSpecular(cr, s, 0.42);
}
